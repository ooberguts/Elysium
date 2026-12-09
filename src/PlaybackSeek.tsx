import { useEffect, useRef, useState } from 'react';
import { seconds } from './domain';
import type { Player } from './player';

const previewInterval = 40;
const busyPreviewInterval = 150;

export function PlaybackSeek({ player, label }: { player: Player; label: string }) {
  const { element, persistProgress, seek, state } = player;
  const { currentId, duration, playing, position } = state;
  const [shown, setShown] = useState(position);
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
    const interval = media.seeking ? busyPreviewInterval : previewInterval;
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
    };
    const cancel = () => {
      const active = drag.current;
      if (!active) return;
      clearPreview();
      if (active.requested !== null) void persistProgress();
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
      else if (active.requested !== null) void persistProgress();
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
  }, [element, persistProgress, seek]);

  return (
    <>
      <span>{seconds(shown)}</span>
      <input
        type="range"
        aria-label={label}
        min="0"
        max={duration || 1}
        step="0.1"
        value={Math.min(shown, duration || 1)}
        disabled={!currentId || !duration}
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
            drag.current.position = value;
            if (previewFrame.current === null) preview(performance.now());
          } else seek(value);
        }}
      />
      <span>{seconds(duration)}</span>
    </>
  );
}
