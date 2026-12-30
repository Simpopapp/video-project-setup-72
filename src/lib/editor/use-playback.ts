import { clamp } from "./time";
import type { Project } from "./types";
import { useCallback, useEffect, useRef, useState } from "react";

export interface PlayRegion {
  start: number;
  end: number;
}

export function usePlayback(project: Project | null, duration: number) {
  const [time, setTimeState] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  const [region, setRegionState] = useState<PlayRegion | null>(null);
  const timeRef = useRef(0);

  const seek = useCallback(
    (value: number) => {
      const next = clamp(value, 0, Math.max(0.001, duration));
      timeRef.current = next;
      setTimeState(next);
    },
    [duration],
  );

  useEffect(() => {
    if (timeRef.current > duration) {
      seek(duration);
    }
  }, [duration, seek]);

  useEffect(() => {
    if (!playing || !project) return;
    const stopAt = region ? Math.min(duration, region.end) : duration;
    const restartAt = region ? Math.max(0, region.start) : 0;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      const next = timeRef.current + delta * rate;
      if (next >= stopAt) {
        if (loop) {
          timeRef.current = restartAt;
          setTimeState(restartAt);
        } else {
          timeRef.current = stopAt;
          setTimeState(stopAt);
          setPlaying(false);
          return;
        }
      } else {
        timeRef.current = next;
        setTimeState(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, loop, project, rate, region]);

  const toggle = useCallback(() => {
    setPlaying((current) => {
      if (!current) {
        const start = region ? region.start : 0;
        const end = region ? region.end : duration;
        if (timeRef.current >= end - 0.02 || timeRef.current < start - 1e-3) {
          timeRef.current = start;
          setTimeState(start);
        }
      }
      return !current;
    });
  }, [duration, region]);

  const setRegion = useCallback((value: PlayRegion | null) => {
    setRegionState(value);
  }, []);

  const playRange = useCallback(
    (start: number, end: number) => {
      const from = clamp(start, 0, Math.max(0.001, duration));
      const to = clamp(end, 0, Math.max(0.001, duration));
      setRegionState({ start: from, end: Math.max(from + 0.05, to) });
      seek(from);
      setPlaying(true);
    },
    [duration, seek],
  );

  return {
    time,
    seek,
    playing,
    setPlaying,
    toggle,
    loop,
    setLoop,
    rate,
    setRate,
    region,
    setRegion,
    playRange,
  };
}
