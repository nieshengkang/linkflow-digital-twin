import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { duration, motionAt, stageMs } from './motion';

export interface Playhead {
  time: number;
  speed: number;
  playing: boolean;
  active: boolean;
  wide: boolean;
}
interface PlaybackFrame extends Playhead {
  blocked: boolean;
}
export type LivePlayhead = { current: PlaybackFrame };

export function usePlayback(initial: boolean, blocked: boolean) {
  const buffering = useRef(initial);
  const head = useRef<PlaybackFrame>({ active: initial, playing: initial, speed: 1, time: 0, wide: false, blocked });
  const [view, setView] = useState(head.current);
  const publish = (patch: Partial<Playhead>) => {
    const next = { ...head.current, ...patch, blocked };
    head.current = next;
    setView(next);
  };
  useLayoutEffect(() => {
    head.current = { ...head.current, blocked };
  }, [blocked]);

  // The renderer reads the playhead on every frame. Dashboard labels and data
  // projections only refresh ten times a second, also when the 3D view unmounts.
  useEffect(() => {
    if (!view.active || !view.playing || blocked) return;
    let id = 0;
    let last = performance.now();
    let lastPaint = 0;
    function tick(now: number) {
      const state = head.current;
      if (!state.playing || !state.active || state.blocked) return;
      const elapsed = buffering.current ? 0 : Math.max(0, Math.min(now - last, 175));
      last = now;
      const time = Math.min(duration, state.time + elapsed * state.speed);
      head.current = { ...state, time, playing: time < duration };
      if (now - lastPaint >= 95 || time === duration || Math.floor(time / stageMs) !== Math.floor(state.time / stageMs)) {
        setView(head.current);
        lastPaint = now;
      }
      if (time < duration) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [view.active, view.playing, blocked]);

  return {
    ...view, blocked, head, buffering,
    frame: motionAt(view.time),
    start: () => {
      buffering.current = true;
      publish({ active: true, time: 0, playing: true, speed: 1, wide: false });
    },
    exit: () => publish({ active: false, time: 0, playing: false }),
    toggle: () => publish(head.current.time >= duration ? { time: 0, playing: true } : { playing: !head.current.playing }),
    seek: (ms: number, play = false) => publish({ time: Math.min(duration, Math.max(ms, 0)), playing: play && ms < duration }),
    rate: (speed: number) => publish({ speed }),
    camera: () => publish({ wide: !head.current.wide }),
  };
}

export type Playback = ReturnType<typeof usePlayback>;
