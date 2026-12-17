import { native } from './bridge';
import type { MediaItem } from './types';

const maxBytes = 144 * 1024 * 1024;
const fade = 0.004;

export function canBuffer(item: MediaItem, duration: number, sampleRate: number) {
  return (
    item.kind === 'music' &&
    !item.serverId &&
    !item.path.startsWith('\\\\') &&
    !item.path.startsWith('//') &&
    ['MP3', 'FLAC', 'WAV', 'WAVE', 'M4A', 'AAC'].includes(item.format) &&
    duration > 0 &&
    duration <= 360 &&
    duration * sampleRate * 2 * Float32Array.BYTES_PER_ELEMENT <= maxBytes
  );
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode };

// Playback starts on the media element. After the first warm seek, this clock
// owns the rest of the track, including pause, repeat and queue advancement.
export class MusicBuffer extends EventTarget {
  private buffer?: AudioBuffer;
  private output?: GainNode;
  private voice?: Voice;
  private offset = 0;
  private started = 0;
  private timer?: ReturnType<typeof setInterval>;
  private pending = Promise.resolve();
  private ticket = 0;
  private requested = false;
  ended = false;
  readonly seeking = false;

  warm(item: MediaItem, duration: number, destination: AudioNode) {
    const context = destination.context;
    if (this.requested || !canBuffer(item, duration, context.sampleRate)) return;
    this.requested = true;
    const ticket = this.ticket;
    // One decode at a time, even if Next is pressed several times in a row.
    this.pending = this.pending
      .then(async () => {
        if (ticket !== this.ticket) return;
        const bytes = await native<ArrayBuffer>('music_bytes', { id: item.id });
        if (ticket !== this.ticket) return;
        const buffer = await context.decodeAudioData(bytes);
        if (
          ticket !== this.ticket ||
          buffer.numberOfChannels > 2 ||
          buffer.length * buffer.numberOfChannels * 4 > maxBytes ||
          Math.abs(buffer.duration - duration) > 0.15
        )
          return;
        this.output = context.createGain();
        this.output.connect(destination);
        this.buffer = buffer;
      })
      .catch(() => {
        // Unsupported decoder, offline file, or over the file limit. Keep streaming.
      });
  }

  get readyState() {
    return this.buffer ? 4 : 0;
  }
  get paused() {
    return !this.voice;
  }
  get duration() {
    return this.buffer?.duration ?? 0;
  }
  get currentTime() {
    const elapsed = this.voice ? this.voice.source.context.currentTime - this.started : 0;
    return Math.min(this.duration, this.offset + elapsed);
  }
  set currentTime(time: number) {
    this.offset = Math.min(this.duration, Math.max(0, time));
    this.ended = false;
    if (this.voice) this.start();
  }

  setVolume(volume: number, muted: boolean) {
    if (this.output) this.output.gain.value = muted ? 0 : volume;
  }

  private start() {
    const output = this.output!;
    const ctx = output.context;
    const source = ctx.createBufferSource();
    source.buffer = this.buffer!;
    const gain = ctx.createGain();
    source.connect(gain).connect(output);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + fade);
    source.onended = () => {
      gain.disconnect();
      if (this.voice?.source !== source) return;
      this.voice = undefined;
      this.offset = this.duration;
      this.ended = true;
      clearInterval(this.timer);
      this.dispatchEvent(new Event('timeupdate'));
      this.dispatchEvent(new Event('ended'));
    };
    source.start(now, this.offset);
    if (this.voice) {
      const old = this.voice;
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      old.source.stop(now + fade);
    }
    this.started = now;
    this.voice = { source, gain };
  }

  async play() {
    if (this.voice) return;
    if (this.ended || this.offset >= this.duration) this.currentTime = 0;
    this.start();
    this.timer = setInterval(() => this.dispatchEvent(new Event('timeupdate')), 250);
    this.dispatchEvent(new Event('play'));
  }

  pause() {
    if (!this.voice) return;
    this.offset = this.currentTime;
    this.voice.source.stop();
    this.voice = undefined;
    clearInterval(this.timer);
    this.dispatchEvent(new Event('pause'));
  }

  clear() {
    this.ticket++;
    this.requested = false;
    this.pause();
    this.output?.disconnect();
    this.output = undefined;
    this.buffer = undefined;
    this.currentTime = 0;
  }
}
