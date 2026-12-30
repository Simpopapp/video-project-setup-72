import { useCallback, useEffect, useState } from "react";

import { clamp } from "./time";
import type { MoveMode } from "./project";

export type SplitMode = "clip" | "all" | "markers";

export interface TimelinePrefs {
  /** Ímã ligado: encaixa em cortes, bordas e marcadores. */
  snap: boolean;
  /** Excluir fechando o buraco (ripple) ou deixando o espaço. */
  ripple: boolean;
  splitMode: SplitMode;
  dragMode: MoveMode;
  pxPerSecond: number;
}

const KEY = "fotograma.timeline.v1";

export const DEFAULT_TIMELINE_PREFS: TimelinePrefs = {
  snap: true,
  ripple: true,
  splitMode: "clip",
  dragMode: "overwrite",
  pxPerSecond: 44,
};

function normalize(value: Partial<TimelinePrefs>): TimelinePrefs {
  return {
    snap: typeof value.snap === "boolean" ? value.snap : DEFAULT_TIMELINE_PREFS.snap,
    ripple: typeof value.ripple === "boolean" ? value.ripple : DEFAULT_TIMELINE_PREFS.ripple,
    splitMode:
      value.splitMode === "all" || value.splitMode === "markers" || value.splitMode === "clip"
        ? value.splitMode
        : DEFAULT_TIMELINE_PREFS.splitMode,
    dragMode: value.dragMode === "insert" ? "insert" : "overwrite",
    pxPerSecond:
      typeof value.pxPerSecond === "number" && Number.isFinite(value.pxPerSecond)
        ? clamp(value.pxPerSecond, 8, 240)
        : DEFAULT_TIMELINE_PREFS.pxPerSecond,
  };
}

export function loadTimelinePrefs(): TimelinePrefs {
  if (typeof window === "undefined" || !window.localStorage) return DEFAULT_TIMELINE_PREFS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_TIMELINE_PREFS;
    return normalize(JSON.parse(raw) as Partial<TimelinePrefs>);
  } catch {
    return DEFAULT_TIMELINE_PREFS;
  }
}

export function saveTimelinePrefs(prefs: TimelinePrefs): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // preferência é conveniência: sem espaço, segue com o padrão em memória
  }
}

/** Estado das preferências da timeline, lembrado entre sessões (A04, A09, A10). */
export function useTimelinePrefs(): [TimelinePrefs, (patch: Partial<TimelinePrefs>) => void] {
  const [prefs, setPrefs] = useState<TimelinePrefs>(DEFAULT_TIMELINE_PREFS);

  useEffect(() => {
    setPrefs(loadTimelinePrefs());
  }, []);

  const update = useCallback((patch: Partial<TimelinePrefs>) => {
    setPrefs((current) => {
      const next = normalize({ ...current, ...patch });
      saveTimelinePrefs(next);
      return next;
    });
  }, []);

  return [prefs, update];
}
