import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { duration, motionAt, stageMs } from './motion';
import type { OrbitView, Selection } from './inspection';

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
  const [expanded, setExpanded] = useState(false);
  const [showRoute, setShowRoute] = useState(true);
  const [manual, setManual] = useState(false);
  const [selection, select] = useState<Selection | null>(null);
  const orbit = useRef<OrbitView | null>(null);
  const pendingFocus = useRef(false);
  // The camera can move at display refresh rate without re-rendering every business view.
  const interaction = useMemo(() => ({
    orbit, select, pendingFocus,
    save(pose: OrbitView | null) {
      if (!!pose !== !!orbit.current) setManual(!!pose);
      orbit.current = pose;
    },
  }), []);
  const resetScene = () => {
    interaction.save(null);
    pendingFocus.current = false;
    select(null);
    setExpanded(false);
    setShowRoute(true);
  };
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
    ...view, blocked, head, buffering, expanded, setExpanded, selection, manual, interaction, showRoute, setShowRoute,
    frame: motionAt(view.time),
    showModel: (item: Selection) => {
      pendingFocus.current = true;
      select(item);
    },
    start: () => {
      resetScene();
      buffering.current = true;
      publish({ active: true, time: 0, playing: true, speed: 1, wide: false });
    },
    exit: () => {
      resetScene();
      publish({ active: false, time: 0, playing: false });
    },
    toggle: () => publish(head.current.time >= duration ? { time: 0, playing: true } : { playing: !head.current.playing }),
    seek: (ms: number, play = false) => publish({ time: Math.min(duration, Math.max(ms, 0)), playing: play && ms < duration }),
    rate: (speed: number) => publish({ speed }),
    camera: (wide: boolean) => {
      interaction.save(null);
      publish({ wide });
    },
  };
}

export type Playback = ReturnType<typeof usePlayback>;
