import { useEffect, useRef, useState } from 'react';
import { seconds } from './domain';
import type { Player } from './player';

export function PlaybackSeek({ player, label }: { player: Player; label: string }) {
  const { element, seek, state } = player;
  const { currentId, duration, playing, position } = state;
  const [shown, setShown] = useState(position);
  const drag = useRef<{ pointerId: number; position: number | null } | null>(null);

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
    const cancel = () => {
      if (!drag.current) return;
      drag.current = null;
      setShown(element()?.currentTime ?? 0);
    };
    const finish = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || active.pointerId !== event.pointerId) return;
      if (event.type === 'pointercancel') {
        cancel();
        return;
      }
      drag.current = null;
      if (active.position !== null) seek(active.position);
    };
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      window.removeEventListener('blur', cancel);
    };
  }, [element, seek]);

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
            drag.current = { pointerId: event.pointerId, position: null };
        }}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          setShown(value);
          if (drag.current) drag.current.position = value;
          else seek(value);
        }}
      />
      <span>{seconds(duration)}</span>
    </>
  );
}
