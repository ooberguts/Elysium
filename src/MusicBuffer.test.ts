import { describe, expect, it, vi } from 'vitest';
import { native } from './bridge';
import { MusicBuffer, canBuffer } from './MusicBuffer';
import type { MediaItem } from './types';

vi.mock('./bridge', () => ({ native: vi.fn(async () => new ArrayBuffer(8)) }));
const song = { id: 'a', kind: 'music', format: 'MP3', path: '/music/a.mp3' } as MediaItem;

function audio() {
  const clock = { currentTime: 1 };
  const gain = () => ({
    context: clock,
    gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  });
  const context = Object.assign(clock, {
    sampleRate: 48000,
    createGain: vi.fn(gain),
    createBufferSource: vi.fn(() => ({
      context: clock,
      start: vi.fn(),
      stop: vi.fn(),
      connect: (n: unknown) => n,
      onended: () => {},
    })),
    decodeAudioData: vi.fn(async () => ({ duration: 90, length: 4320000, numberOfChannels: 2 })),
  });
  const output = { context } as unknown as AudioNode;
  return { context, output };
}

describe('music seeking', () => {
  it('limits the fast path to short, supported library songs within the decoded memory budget', () => {
    expect(canBuffer(song, 360, 48000)).toBe(true);
    for (const duration of [NaN, 0, Infinity, 361])
      expect(canBuffer(song, duration, 48000)).toBe(false);
    expect(canBuffer(song, 300, 96000)).toBe(false);
    for (const overrides of [
      { serverId: 'remote' },
      { kind: 'audiobook' as const },
      { kind: 'movie' as const },
      { format: 'WMA' },
      { path: '//nas/song.mp3' },
    ])
      expect(canBuffer({ ...song, ...overrides }, 60, 48000)).toBe(false);
  });

  it('seeks on the audio clock and ignores late endings of replaced or paused sources', async () => {
    const music = new MusicBuffer();
    const { context, output } = audio();
    const ended = vi.fn();
    music.addEventListener('ended', ended);
    music.warm(song, 90, output);
    await vi.waitFor(() => expect(music.readyState).toBe(4));
    music.setVolume(0.42, true);
    const master = context.createGain.mock.results[0].value;
    expect(master.gain.value).toBe(0);
    music.setVolume(0.42, false);
    expect(master.gain.value).toBe(0.42);
    music.currentTime = 25;
    await music.play();
    const voices = context.createBufferSource.mock.results;
    expect(voices[0].value.start).toHaveBeenCalledWith(1, 25);
    context.currentTime += 0.125;
    expect(music.currentTime).toBe(25.125);
    music.currentTime = 72;
    expect(voices[0].value.stop).toHaveBeenCalled();
    expect(voices[1].value.start).toHaveBeenCalledWith(1.125, 72);
    voices[0].value.onended();
    expect(music.paused).toBe(false);
    music.pause();
    voices[1].value.onended();
    context.currentTime += 2;
    expect(music.currentTime).toBe(72);
    expect(ended).not.toHaveBeenCalled();
    await music.play();
    voices[2].value.onended();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(music.currentTime).toBe(90);
    await music.play();
    expect(music.currentTime).toBe(0);
    music.clear();
    voices[3].value.onended();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(master.disconnect).toHaveBeenCalledOnce();
    expect(music.readyState).toBe(0);
  });

  it('discards an in-flight read on a track change and leaves incompatible durations streaming', async () => {
    const music = new MusicBuffer();
    const { context, output } = audio();
    let finish!: (data: ArrayBuffer) => void;
    const read = new Promise<ArrayBuffer>((resolve) => {
      finish = resolve;
    });
    vi.mocked(native).mockReturnValueOnce(read);
    music.warm(song, 90, output);
    await Promise.resolve();
    music.clear();
    music.warm({ ...song, id: 'b' }, 140, output);
    finish(new ArrayBuffer(8));
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledOnce());
    expect(music.readyState).toBe(0);
    expect(context.createGain).not.toHaveBeenCalled();
  });
});
