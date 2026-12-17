import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { seconds } from './domain';
import { MusicBuffer } from './MusicBuffer';
import type { Player } from './player';
import './PlaybackSeek.css';

const thumbWidth = 12;

export function PlaybackSeek({
  player,
  label,
  mini = false,
}: {
  player: Player;
  label: string;
  mini?: boolean;
}) {
  const { element, finishScrub, seek, state } = player;
  const { currentId, duration, playing, position } = state;
  const [shown, setShown] = useState(position);
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef<{
    pointerId: number;
    position: number | null;
    requested: number | null;
    requestedAt: number;
  } | null>(null);
  const previewFrame = useRef<number | null>(null);

  const preview = (now: number) => {
    previewFrame.current = null;
    const active = drag.current;
    const target = active?.position;
    if (!active || target == null || target === active.requested) return;
    const media = element();
    if (!media?.readyState) return;
    // Let release at the end of the track trigger the normal queue advance.
    if (target >= media.duration - 0.1) return;
    // Warm PCM needs no decoder round trip. Coalesce faster pointer events
    // while giving streaming media time to complete its pending seek.
    const interval = media instanceof MusicBuffer ? 10 : media.seeking ? 100 : 32;
    if (now - active.requestedAt < interval) {
      previewFrame.current = requestAnimationFrame(preview);
      return;
    }
    active.requested = target;
    active.requestedAt = now;
    seek(target, { preview: true });
  };

  useEffect(() => {
    if (!playing && !drag.current) setShown(position);
  }, [playing, position]);

  useEffect(() => {
    if (!playing) return;
    let frame: number;
    const track = () => {
      if (!drag.current) {
        const media = element();
        if (media?.readyState) setShown(media.currentTime);
      }
      frame = requestAnimationFrame(track);
    };
    frame = requestAnimationFrame(track);
    return () => cancelAnimationFrame(frame);
  }, [element, playing]);

  useEffect(() => {
    const clearPreview = () => {
      if (previewFrame.current !== null) cancelAnimationFrame(previewFrame.current);
      previewFrame.current = null;
      drag.current = null;
      setHover(null);
    };
    const cancel = () => {
      const active = drag.current;
      if (!active) return;
      clearPreview();
      if (active.requested !== null) finishScrub();
      setShown(element()?.currentTime ?? 0);
    };
    const finish = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || active.pointerId !== event.pointerId) return;
      if (event.type === 'pointercancel') {
        cancel();
        return;
      }
      clearPreview();
      if (active.position !== null && active.position !== active.requested) seek(active.position);
      else if (active.requested !== null) finishScrub();
    };
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', cancel);
    return () => {
      clearPreview();
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      window.removeEventListener('blur', cancel);
    };
  }, [element, finishScrub, seek]);

  const value = Math.max(0, Math.min(shown, duration || 1));
  const progress = duration ? value / duration : 0;
  const location = (ratio: number) => `calc(${ratio * 100}% + ${(0.5 - ratio) * thumbWidth}px)`;
  return (
    <>
      <span className={mini && hover !== null ? 'preview-time' : undefined}>
        {seconds(mini && hover !== null ? hover : shown)}
      </span>
      <div
        className="playback-scrubber"
        style={{ '--played': location(progress), '--thumb': `${thumbWidth}px` } as CSSProperties}
      >
        <input
          type="range"
          aria-label={label}
          min="0"
          max={duration || 1}
          step="0.1"
          value={value}
          aria-valuetext={`${seconds(value)} of ${seconds(duration)}`}
          disabled={!currentId || !duration}
          onPointerMove={(event) => {
            if (!duration || event.pointerType === 'touch' || drag.current) return;
            const box = event.currentTarget.getBoundingClientRect();
            const fraction =
              (event.clientX - box.left - thumbWidth / 2) / Math.max(1, box.width - thumbWidth);
            setHover(Math.max(0, Math.min(1, fraction)) * duration);
          }}
          onPointerLeave={() => {
            if (!drag.current) setHover(null);
          }}
          onPointerDown={(event) => {
            if (event.isPrimary && event.button === 0)
              drag.current = {
                pointerId: event.pointerId,
                position: null,
                requested: null,
                requestedAt: -Infinity,
              };
          }}
          onChange={(event) => {
            const value = event.currentTarget.valueAsNumber;
            setShown(value);
            if (drag.current) {
              setHover(value);
              drag.current.position = value;
              if (previewFrame.current === null) preview(performance.now());
            } else seek(value);
          }}
        />
        {!mini && hover !== null && duration > 0 && (
          <span
            aria-hidden="true"
            className="seek-preview"
            style={{ left: location(hover / duration) }}
          >
            {seconds(hover)}
          </span>
        )}
      </div>
      <span>{seconds(duration)}</span>
    </>
  );
}
