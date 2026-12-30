import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Flag,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  Plus,
  Scissors,
  Snowflake,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { clipGainAt } from "@/lib/editor/audio";
import { clipPeaks, clipStrip, useMediaVisuals } from "@/lib/editor/media-visuals";
import { mediaUrl } from "@/lib/editor/media";
import type { TimelinePrefs } from "@/lib/editor/prefs";
import {
  MIN_CLIP,
  addMarker,
  addTrack,
  duplicateClip,
  moveClip,
  moveClipToTrack,
  moveTrack,
  nudgeTrim,
  removeClip,
  removeMarker,
  setTrack,
  splitAtPoints,
  splitClip,
  trimClip,
  trimToPlayhead,
} from "@/lib/editor/project";
import { clamp, formatDuration } from "@/lib/editor/time";
import type { Clip, Project, TrackKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";

const ROW_HEIGHT: Record<TrackKind, number> = { video: 64, text: 48, audio: 52 };
const MIN_PX = 8;
const MAX_PX = 240;

interface DragState {
  clip: Clip;
  mode: "move" | "start" | "end";
  startX: number;
  start: number;
  duration: number;
  originTrackId: string;
  targetTrackId: string;
}

interface PreviewState {
  id: string;
  start: number;
  duration: number;
}

export function Timeline({
  project,
  time,
  onSeek,
  selectedClipId,
  onSelectClip,
  onApply,
  onFreeze,
  onCopy,
  onPaste,
  hasClipboard,
  prefs,
  onPrefs,
}: {
  project: Project;
  time: number;
  onSeek: (value: number) => void;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  onApply: (updater: (project: Project) => Project, label?: string) => void;
  onFreeze: () => void;
  onCopy: () => void;
  onPaste: () => void;
  hasClipboard: boolean;
  prefs: TimelinePrefs;
  onPrefs: (patch: Partial<TimelinePrefs>) => void;
}) {
  const { pxPerSecond, snap, splitMode, ripple } = prefs;
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [snapGuide, setSnapGuide] = useState<number | null>(null);
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ left: 0, width: 0 });
  const dragRef = useRef<DragState | null>(null);
  const previewRef = useRef<PreviewState | null>(null);
  const scrubRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef(new Map<string, HTMLDivElement>());
  const pointersRef = useRef(new Map<number, { x: number; y: number; distance: number }>());

  useMediaVisuals(project);

  const duration = useMemo(
    () =>
      project.tracks.reduce(
        (end, track) => Math.max(end, ...track.clips.map((clip) => clip.start + clip.duration), 0),
        0,
      ),
    [project],
  );
  const totalSeconds = Math.max(duration + 6, 12);
  const totalWidth = totalSeconds * pxPerSecond;
  const showMinimap = totalSeconds > 30;

  const snapTargets = useMemo(() => {
    const values: { value: number; clipId: string }[] = [
      { value: 0, clipId: "" },
      { value: time, clipId: "" },
    ];
    for (const marker of project.markers) values.push({ value: marker, clipId: "" });
    for (const track of project.tracks) {
      for (const clip of track.clips) {
        values.push({ value: clip.start, clipId: clip.id });
        values.push({ value: clip.start + clip.duration, clipId: clip.id });
      }
    }
    return values;
  }, [project, time]);

  const snapResult = useCallback(
    (value: number, excludeId: string): { value: number; snapped: boolean } => {
      if (!snap) return { value, snapped: false };
      const threshold = 8 / pxPerSecond;
      let best = value;
      let bestDistance = threshold;
      for (const target of snapTargets) {
        if (target.clipId === excludeId) continue;
        const distance = Math.abs(target.value - value);
        if (distance < bestDistance) {
          best = target.value;
          bestDistance = distance;
        }
      }
      return { value: best, snapped: Math.abs(best - value) > 1e-4 };
    },
    [snap, pxPerSecond, snapTargets],
  );

  const updatePreview = (next: PreviewState | null) => {
    previewRef.current = next;
    setPreview(next);
  };

  const measureViewport = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    setViewport({ left: element.scrollLeft, width: element.clientWidth });
  }, []);

  useEffect(() => {
    measureViewport();
    const element = scrollRef.current;
    if (!element) return;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measureViewport);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [measureViewport]);

  const zoomAt = useCallback(
    (nextPx: number, clientX?: number) => {
      const element = scrollRef.current;
      const clamped = clamp(nextPx, MIN_PX, MAX_PX);
      if (!element) {
        onPrefs({ pxPerSecond: clamped });
        return;
      }
      const rect = element.getBoundingClientRect();
      const anchorX = (clientX ?? rect.left + rect.width / 2) - rect.left;
      const timeAtAnchor = (anchorX + element.scrollLeft) / pxPerSecond;
      onPrefs({ pxPerSecond: clamped });
      window.requestAnimationFrame(() => {
        element.scrollLeft = Math.max(0, timeAtAnchor * clamped - anchorX);
        measureViewport();
      });
    },
    [measureViewport, onPrefs, pxPerSecond],
  );

  const fitAll = useCallback(() => {
    const element = scrollRef.current;
    const width = element ? element.clientWidth - 16 : 0;
    const nextPx = width > 0 ? width / Math.max(4, totalSeconds) : 32;
    onPrefs({ pxPerSecond: clamp(nextPx, MIN_PX, MAX_PX) });
    if (element) element.scrollLeft = 0;
    measureViewport();
  }, [measureViewport, onPrefs, totalSeconds]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const handleWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      zoomAt(pxPerSecond * (event.deltaY < 0 ? 1.14 : 1 / 1.14), event.clientX);
    };
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [pxPerSecond, zoomAt]);

  const trackAtPointer = (clientY: number): string | null => {
    for (const [trackId, element] of rowsRef.current) {
      const rect = element.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) return trackId;
    }
    return null;
  };

  const beginDrag = (
    event: React.PointerEvent,
    clip: Clip,
    trackId: string,
    mode: "move" | "start" | "end",
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    onSelectClip(clip.id);
    if (clip.locked) return;
    dragRef.current = {
      clip,
      mode,
      startX: event.clientX,
      start: clip.start,
      duration: clip.duration,
      originTrackId: trackId,
      targetTrackId: trackId,
    };
    updatePreview({ id: clip.id, start: clip.start, duration: clip.duration });
  };

  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const delta = (event.clientX - drag.startX) / pxPerSecond;
      if (drag.mode === "move") {
        const rawStart = Math.max(0, drag.start + delta);
        const snapped = snapResult(rawStart, drag.clip.id);
        setSnapGuide(snapped.snapped ? snapped.value : null);
        const hovered = trackAtPointer(event.clientY);
        const targetTrack = hovered
          ? (project.tracks.find((track) => track.id === hovered) ?? null)
          : null;
        const originTrack = project.tracks.find((track) => track.id === drag.originTrackId);
        const canDrop =
          targetTrack &&
          originTrack &&
          !targetTrack.locked &&
          (targetTrack.kind === originTrack.kind ||
            (targetTrack.kind === "video" && drag.clip.kind === "text"));
        const nextTrackId = canDrop ? targetTrack.id : drag.targetTrackId;
        if (nextTrackId !== drag.targetTrackId) {
          drag.targetTrackId = nextTrackId;
          setDragTrackId(nextTrackId);
        }
        updatePreview({ id: drag.clip.id, start: snapped.value, duration: drag.duration });
        return;
      }
      setSnapGuide(null);
      if (drag.mode === "start") {
        const earliest = Math.max(
          0,
          drag.start - drag.clip.inPoint / Math.max(0.1, drag.clip.speed),
        );
        const maxStart = drag.start + drag.duration - MIN_CLIP;
        const snapped = snapResult(drag.start + delta, drag.clip.id);
        const nextStart = clamp(snapped.value, earliest, maxStart);
        updatePreview({
          id: drag.clip.id,
          start: nextStart,
          duration: drag.start + drag.duration - nextStart,
        });
        return;
      }
      const rawEnd = drag.start + drag.duration + delta;
      const snapped = snapResult(rawEnd, drag.clip.id);
      const nextEnd = Math.max(drag.start + MIN_CLIP, snapped.value);
      updatePreview({ id: drag.clip.id, start: drag.start, duration: nextEnd - drag.start });
    };

    const handleUp = () => {
      const drag = dragRef.current;
      const current = previewRef.current;
      dragRef.current = null;
      updatePreview(null);
      setSnapGuide(null);
      setDragTrackId(null);
      if (!drag || !current) return;
      if (drag.mode === "move") {
        if (drag.targetTrackId !== drag.originTrackId) {
          onApply(
            (state) =>
              moveClipToTrack(
                state,
                drag.clip.id,
                drag.targetTrackId,
                current.start,
                prefs.dragMode,
              ),
            prefs.dragMode === "insert" ? "Inserir clipe em outra trilha" : "Mover clipe de trilha",
          );
          return;
        }
        if (Math.abs(current.start - drag.start) > 0.001) {
          onApply((state) => moveClip(state, drag.clip.id, current.start), "Mover clipe");
        }
        return;
      }
      if (drag.mode === "start") {
        if (Math.abs(current.start - drag.start) > 0.001) {
          onApply(
            (state) => trimClip(state, drag.clip.id, "start", current.start),
            "Aparar início do clipe",
          );
        }
        return;
      }
      const nextEnd = current.start + current.duration;
      const originalEnd = drag.start + drag.duration;
      if (Math.abs(nextEnd - originalEnd) > 0.001) {
        onApply((state) => trimClip(state, drag.clip.id, "end", nextEnd), "Aparar fim do clipe");
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [pxPerSecond, snapResult, onApply, prefs.dragMode, project.tracks]);

  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      if (!scrubRef.current) return;
      const element = document.getElementById("timeline-scroll");
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const x = event.clientX - rect.left + element.scrollLeft;
      onSeek(x / pxPerSecond);
    };
    const handleUp = () => {
      scrubRef.current = false;
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [pxPerSecond, onSeek]);

  const selected = project.tracks
    .flatMap((track) => track.clips)
    .find((clip) => clip.id === selectedClipId);

  const splitAtPlayhead = () => {
    if (splitMode === "markers") {
      if (project.markers.length === 0) return;
      onApply((state) => splitAtPoints(state, state.markers), "Dividir nos marcadores");
      return;
    }
    if (
      splitMode === "clip" &&
      selected &&
      time > selected.start + MIN_CLIP &&
      time < selected.start + selected.duration - MIN_CLIP
    ) {
      onApply((state) => splitClip(state, selected.id, time), "Dividir clipe");
      return;
    }
    onApply((state) => {
      let next = state;
      for (const track of state.tracks) {
        for (const clip of track.clips) {
          if (time > clip.start + MIN_CLIP && time < clip.start + clip.duration - MIN_CLIP) {
            next = splitClip(next, clip.id, time);
          }
        }
      }
      return next;
    }, "Dividir todas as trilhas");
  };

  const toggleMarker = () => {
    const near = project.markers.some((marker) => Math.abs(marker - time) < 0.05);
    onApply(
      (state) => (near ? removeMarker(state, time) : addMarker(state, time)),
      near ? "Remover marcador" : "Adicionar marcador",
    );
  };

  const removeSelected = () => {
    if (!selected) return;
    onApply(
      (state) => removeClip(state, selected.id, ripple),
      ripple ? "Excluir clipe fechando o buraco" : "Excluir clipe mantendo o espaço",
    );
    onSelectClip(null);
  };

  const trimEdge = (edge: "start" | "end") => {
    if (!selected) return;
    onApply(
      (state) => trimToPlayhead(state, selected.id, edge, time),
      edge === "start" ? "Aparar início até a cabeça" : "Aparar fim até a cabeça",
    );
  };

  const nudgeEdge = (frames: number) => {
    if (!selected) return;
    const end = selected.start + selected.duration;
    const edge = Math.abs(time - selected.start) <= Math.abs(time - end) ? "start" : "end";
    onApply(
      (state) => nudgeTrim(state, selected.id, edge, frames),
      frames < 0 ? "Recuar um quadro" : "Avançar um quadro",
    );
  };

  const rulerStep = pxPerSecond > 90 ? 1 : pxPerSecond > 40 ? 2 : pxPerSecond > 20 ? 5 : 10;
  const ticks = Math.ceil(totalSeconds / rulerStep) + 1;

  const pointerHandlers = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType !== "touch") return;
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        distance: 0,
      });
    },
    onPointerMove: (event: React.PointerEvent) => {
      const pointers = pointersRef.current;
      const tracked = pointers.get(event.pointerId);
      if (!tracked) return;
      tracked.x = event.clientX;
      tracked.y = event.clientY;
      if (pointers.size !== 2) return;
      const [first, second] = [...pointers.values()];
      if (!first || !second) return;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (tracked.distance > 0) {
        const ratio = distance / tracked.distance;
        if (Math.abs(ratio - 1) > 0.01) {
          zoomAt(pxPerSecond * ratio, (first.x + second.x) / 2);
        }
      }
      tracked.distance = distance;
    },
    onPointerUp: (event: React.PointerEvent) => {
      pointersRef.current.delete(event.pointerId);
    },
    onPointerCancel: (event: React.PointerEvent) => {
      pointersRef.current.delete(event.pointerId);
    },
  };

  return (
    <section className="border-t border-border bg-surface" aria-label="Linha do tempo">
      <div className="flex flex-wrap items-center gap-1 border-b border-border/70 px-2 py-1.5">
        <Button
          size="sm"
          variant={snap ? "secondary" : "ghost"}
          className="gap-1.5"
          aria-pressed={snap}
          title="Ímã: encaixa em cortes, bordas e marcadores"
          onClick={() => onPrefs({ snap: !snap })}
        >
          <Magnet className="size-3.5" />
          <span className="hidden sm:inline">Ímã</span>
        </Button>
        <Button
          size="sm"
          variant={
            project.markers.some((marker) => Math.abs(marker - time) < 0.05) ? "secondary" : "ghost"
          }
          className="gap-1.5"
          aria-pressed={project.markers.some((marker) => Math.abs(marker - time) < 0.05)}
          title="Marcador na cabeça de reprodução"
          onClick={toggleMarker}
        >
          <Flag className="size-3.5" />
          <span className="hidden sm:inline">Marcador</span>
        </Button>
        <Button size="sm" variant="ghost" className="gap-1.5" onClick={splitAtPlayhead}>
          <Scissors className="size-3.5" />
          <span className="hidden sm:inline">Dividir</span>
        </Button>
        <Select
          value={splitMode}
          onValueChange={(value) => onPrefs({ splitMode: value as TimelinePrefs["splitMode"] })}
        >
          <SelectTrigger
            className="h-8 w-[124px] font-mono text-[0.6rem]"
            aria-label="Modo de divisão"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="clip">Clipe</SelectItem>
            <SelectItem value="all">Todas as trilhas</SelectItem>
            <SelectItem value="markers">Pontos marcados</SelectItem>
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5"
          disabled={!selected}
          title="Aparar início até a cabeça de reprodução"
          onClick={() => trimEdge("start")}
        >
          <ArrowDownToLine className="size-3.5" />
          <span className="hidden sm:inline">Aparar ⇤</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5"
          disabled={!selected}
          title="Aparar fim até a cabeça de reprodução"
          onClick={() => trimEdge("end")}
        >
          <ArrowUpToLine className="size-3.5" />
          <span className="hidden sm:inline">Aparar ⇥</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1"
          disabled={!selected}
          title="Recuar a borda mais próxima em um quadro"
          onClick={() => nudgeEdge(-1)}
        >
          <span className="font-mono text-[0.62rem]">−1q</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1"
          disabled={!selected}
          title="Avançar a borda mais próxima em um quadro"
          onClick={() => nudgeEdge(1)}
        >
          <span className="font-mono text-[0.62rem]">+1q</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5"
          disabled={!selected}
          onClick={() =>
            selected && onApply((state) => duplicateClip(state, selected.id), "Duplicar clipe")
          }
        >
          <CopyPlus className="size-3.5" />
          <span className="hidden sm:inline">Duplicar</span>
        </Button>
        <Button size="sm" variant="ghost" className="gap-1.5" disabled={!selected} onClick={onCopy}>
          <Copy className="size-3.5" />
          <span className="hidden sm:inline">Copiar</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5"
          disabled={!hasClipboard}
          onClick={onPaste}
        >
          <ClipboardPaste className="size-3.5" />
          <span className="hidden sm:inline">Colar</span>
        </Button>
        <Button
          size="sm"
          variant={ripple ? "secondary" : "ghost"}
          className="gap-1"
          aria-pressed={ripple}
          title="Excluir fechando o buraco (ripple) ou mantendo o espaço"
          onClick={() => onPrefs({ ripple: !ripple })}
        >
          <span className="font-mono text-[0.6rem]">{ripple ? "ripple" : "espaço"}</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5"
          disabled={!selected}
          onClick={removeSelected}
        >
          <Trash2 className="size-3.5" />
          <span className="hidden sm:inline">Excluir</span>
        </Button>
        <Button size="sm" variant="ghost" className="gap-1.5" onClick={onFreeze}>
          <Snowflake className="size-3.5" />
          <span className="hidden sm:inline">Congelar</span>
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Select
            value={prefs.dragMode}
            onValueChange={(value) =>
              onPrefs({ dragMode: value === "insert" ? "insert" : "overwrite" })
            }
          >
            <SelectTrigger
              className="h-8 w-[112px] font-mono text-[0.6rem]"
              aria-label="Modo de arrastar entre trilhas"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="overwrite">Sobrepor</SelectItem>
              <SelectItem value="insert">Inserir</SelectItem>
            </SelectContent>
          </Select>
          <Button size="icon" variant="ghost" aria-label="Ver o projeto inteiro" onClick={fitAll}>
            <Maximize2 className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Diminuir zoom"
            onClick={() => zoomAt(pxPerSecond - 8)}
          >
            <Minus className="size-4" />
          </Button>
          <span className="w-12 text-center font-mono text-[0.65rem] text-muted-foreground">
            {Math.round(pxPerSecond)}px/s
          </span>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Aumentar zoom"
            onClick={() => zoomAt(pxPerSecond + 8)}
          >
            <Plus className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex max-h-[34vh] min-h-[150px]">
        <div className="w-20 shrink-0 border-r border-border/70 sm:w-28">
          <div className="h-6 border-b border-border/70" />
          {project.tracks.map((track, index) => (
            <div
              key={track.id}
              className="flex flex-col justify-center gap-0.5 border-b border-border/60 px-1.5"
              style={{ height: ROW_HEIGHT[track.kind] }}
            >
              <div className="flex items-center gap-1">
                <span className="truncate text-[0.62rem] font-medium uppercase tracking-wider text-muted-foreground">
                  {track.name}
                </span>
                <span className="ml-auto flex items-center">
                  <button
                    type="button"
                    aria-label={`Mover ${track.name} para cima`}
                    disabled={index === 0}
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                    onClick={() =>
                      onApply(
                        (state) => moveTrack(state, track.id, -1),
                        `Mover ${track.name} para cima`,
                      )
                    }
                  >
                    <ChevronUp className="size-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Mover ${track.name} para baixo`}
                    disabled={index === project.tracks.length - 1}
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                    onClick={() =>
                      onApply(
                        (state) => moveTrack(state, track.id, 1),
                        `Mover ${track.name} para baixo`,
                      )
                    }
                  >
                    <ChevronDown className="size-3" />
                  </button>
                </span>
              </div>
              <div className="flex items-center gap-0.5">
                {track.kind !== "text" ? (
                  <button
                    type="button"
                    aria-label={
                      track.muted ? `Ativar som de ${track.name}` : `Silenciar ${track.name}`
                    }
                    aria-pressed={track.muted}
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      onApply(
                        (state) => setTrack(state, track.id, { muted: !track.muted }),
                        track.muted ? `Ativar som de ${track.name}` : `Silenciar ${track.name}`,
                      )
                    }
                  >
                    {track.muted ? <VolumeX className="size-3" /> : <Volume2 className="size-3" />}
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={track.hidden ? `Mostrar ${track.name}` : `Ocultar ${track.name}`}
                  aria-pressed={track.hidden}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    onApply(
                      (state) => setTrack(state, track.id, { hidden: !track.hidden }),
                      track.hidden ? `Mostrar ${track.name}` : `Ocultar ${track.name}`,
                    )
                  }
                >
                  {track.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                </button>
                <button
                  type="button"
                  aria-label={track.locked ? `Desbloquear ${track.name}` : `Bloquear ${track.name}`}
                  aria-pressed={track.locked}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    onApply(
                      (state) => setTrack(state, track.id, { locked: !track.locked }),
                      track.locked ? `Desbloquear ${track.name}` : `Bloquear ${track.name}`,
                    )
                  }
                >
                  {track.locked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div
          id="timeline-scroll"
          ref={scrollRef}
          className="relative flex-1 overflow-x-auto overflow-y-hidden"
          onScroll={measureViewport}
          {...pointerHandlers}
        >
          <div style={{ width: totalWidth }} className="relative">
            <div
              className="sticky top-0 z-20 h-6 cursor-pointer border-b border-border/70 bg-surface"
              onPointerDown={(event) => {
                scrubRef.current = true;
                const rect = event.currentTarget.getBoundingClientRect();
                onSeek((event.clientX - rect.left) / pxPerSecond);
              }}
              onDoubleClick={() => toggleMarker()}
            >
              {Array.from({ length: ticks }, (_, index) => index * rulerStep).map((second) => (
                <span
                  key={second}
                  className="absolute top-0 h-full border-l border-border/50 pl-1 font-mono text-[0.55rem] leading-6 text-muted-foreground"
                  style={{ left: second * pxPerSecond }}
                >
                  {formatDuration(second)}
                </span>
              ))}
              {project.markers.map((marker) => (
                <span
                  key={marker}
                  role="presentation"
                  className="absolute top-0 z-10 h-full"
                  style={{ left: marker * pxPerSecond }}
                >
                  <span className="block size-2 rotate-45 border border-primary bg-primary" />
                </span>
              ))}
            </div>

            <div className="relative">
              {project.markers.map((marker) => (
                <span
                  key={marker}
                  className="pointer-events-none absolute bottom-0 top-0 z-10 w-px border-l border-dashed border-primary/60"
                  style={{ left: marker * pxPerSecond }}
                />
              ))}
              {snapGuide !== null ? (
                <span
                  className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-primary"
                  style={{ left: snapGuide * pxPerSecond }}
                />
              ) : null}
              {project.tracks.map((track) => (
                <div
                  key={track.id}
                  ref={(element) => {
                    if (element) rowsRef.current.set(track.id, element);
                    else rowsRef.current.delete(track.id);
                  }}
                  className={cn(
                    "relative border-b border-border/60 bg-track/60",
                    dragTrackId === track.id && track.id !== dragRef.current?.originTrackId
                      ? "bg-primary/10 ring-1 ring-inset ring-primary/50"
                      : "",
                  )}
                  style={{ height: ROW_HEIGHT[track.kind] }}
                  onPointerDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    onSelectClip(null);
                    const rect = event.currentTarget.getBoundingClientRect();
                    onSeek((event.clientX - rect.left) / pxPerSecond);
                  }}
                >
                  {track.clips.map((clip) => {
                    const override = preview && preview.id === clip.id ? preview : null;
                    const start = override ? override.start : clip.start;
                    const clipDuration = override ? override.duration : clip.duration;
                    const isSelected = clip.id === selectedClipId;
                    const strip =
                      clip.kind === "video" && clip.mediaId ? clipStrip(clip.mediaId) : undefined;
                    const peaks =
                      clip.kind === "audio" && clip.mediaId ? clipPeaks(clip.mediaId) : undefined;
                    const thumb =
                      clip.kind === "image" && clip.mediaId ? mediaUrl(clip.mediaId) : undefined;
                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${clip.label}, ${formatDuration(clipDuration)}`}
                        onPointerDown={(event) => beginDrag(event, clip, track.id, "move")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectClip(clip.id);
                          }
                        }}
                        className={cn(
                          "group absolute top-1 flex items-end overflow-hidden rounded-md border text-left transition-shadow",
                          isSelected ? "border-primary ring-2 ring-primary/40" : "border-border/80",
                          track.locked || clip.locked ? "opacity-60" : "",
                          clip.hidden ? "opacity-40" : "",
                        )}
                        style={{
                          left: start * pxPerSecond,
                          width: Math.max(16, clipDuration * pxPerSecond),
                          height: ROW_HEIGHT[track.kind] - 8,
                          backgroundColor:
                            clip.kind === "color"
                              ? clip.color
                              : clip.kind === "shape" && clip.shape
                                ? clip.shape.color
                                : isSelected
                                  ? "var(--color-clip-active)"
                                  : "var(--color-clip)",
                          backgroundImage: strip
                            ? `url(${strip})`
                            : thumb
                              ? `url(${thumb})`
                              : undefined,
                          backgroundRepeat: strip ? "repeat-x" : undefined,
                          backgroundSize: strip ? "auto 100%" : thumb ? "cover" : undefined,
                          backgroundPosition: thumb ? "center" : undefined,
                        }}
                      >
                        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                        {peaks ? (
                          <svg
                            aria-hidden
                            className="pointer-events-none absolute inset-0 h-full w-full text-white/60"
                            viewBox={`0 0 ${peaks.length} 1`}
                            preserveAspectRatio="none"
                          >
                            <polygon
                              fill="currentColor"
                              opacity={0.55}
                              points={[
                                ...peaks.map((peak, index) => `${index},${0.5 - peak / 2}`),
                                ...peaks
                                  .map((peak, index) => `${index},${0.5 + peak / 2}`)
                                  .reverse(),
                              ].join(" ")}
                            />
                          </svg>
                        ) : null}
                        {clip.volumeKeys.length > 0 ? (
                          <svg
                            aria-hidden
                            className="pointer-events-none absolute inset-0 h-full w-full"
                            viewBox={`0 0 ${Math.max(1, clipDuration)} 1`}
                            preserveAspectRatio="none"
                          >
                            <polyline
                              fill="none"
                              stroke="rgb(250 204 21)"
                              strokeWidth={1}
                              vectorEffect="non-scaling-stroke"
                              points={[
                                `0,${1 - clipGainAt(clip, clip.start)}`,
                                ...clip.volumeKeys.map((key) => `${key.time},${1 - key.value}`),
                                `${clipDuration},${1 - clipGainAt(clip, clip.start + clipDuration - 0.001)}`,
                              ].join(" ")}
                            />
                          </svg>
                        ) : null}
                        {clip.locked || clip.hidden || clip.muted ? (
                          <span className="absolute right-1 top-1 z-20 flex items-center gap-0.5 rounded bg-black/65 px-1 py-0.5 text-white/85">
                            {clip.locked ? <Lock className="size-2.5" /> : null}
                            {clip.hidden ? <EyeOff className="size-2.5" /> : null}
                            {clip.muted ? <VolumeX className="size-2.5" /> : null}
                          </span>
                        ) : null}
                        <span className="relative z-10 flex w-full items-center justify-between gap-1 px-1.5 pb-1">
                          <span className="truncate text-[0.6rem] font-medium text-white/90">
                            {clip.kind === "text" ? (clip.text?.content ?? clip.label) : clip.label}
                          </span>
                          <span className="shrink-0 font-mono text-[0.55rem] text-white/70">
                            {clipDuration.toFixed(1)}s
                          </span>
                        </span>
                        <span
                          role="presentation"
                          aria-label="Aparar início"
                          onPointerDown={(event) => beginDrag(event, clip, track.id, "start")}
                          className="absolute inset-y-0 left-0 z-20 w-2 cursor-ew-resize bg-white/0 hover:bg-white/30"
                        />
                        <span
                          role="presentation"
                          aria-label="Aparar fim"
                          onPointerDown={(event) => beginDrag(event, clip, track.id, "end")}
                          className="absolute inset-y-0 right-0 z-20 w-2 cursor-ew-resize bg-white/0 hover:bg-white/30"
                        />
                      </div>
                    );
                  })}
                </div>
              ))}

              <div
                className="pointer-events-none absolute bottom-0 top-0 z-30 w-px bg-primary"
                style={{ left: time * pxPerSecond }}
              >
                <span className="absolute -left-1.5 top-0 size-3 rounded-full bg-primary shadow" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {showMinimap ? (
        <div
          className="relative mx-2 my-1 h-7 cursor-pointer overflow-hidden rounded-md border border-border/70 bg-track/50"
          aria-label="Mapa do projeto"
          role="presentation"
          onPointerDown={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
            onSeek(ratio * totalSeconds);
            const element = scrollRef.current;
            if (element)
              element.scrollLeft = Math.max(0, ratio * totalWidth - element.clientWidth / 2);
          }}
        >
          {project.tracks.map((track, trackIndex) =>
            track.clips.map((clip) => (
              <span
                key={clip.id}
                className="absolute h-1 rounded-sm bg-foreground/35"
                style={{
                  left: `${(clip.start / totalSeconds) * 100}%`,
                  width: `${Math.max(0.4, (clip.duration / totalSeconds) * 100)}%`,
                  top: 4 + trackIndex * 4,
                }}
              />
            )),
          )}
          {viewport.width > 0 ? (
            <span
              className="absolute inset-y-0 rounded-sm border border-primary/60 bg-primary/10"
              style={{
                left: `${(viewport.left / Math.max(1, totalWidth)) * 100}%`,
                width: `${(viewport.width / Math.max(1, totalWidth)) * 100}%`,
              }}
            />
          ) : null}
          <span
            className="absolute inset-y-0 w-px bg-primary"
            style={{ left: `${(time / totalSeconds) * 100}%` }}
          />
        </div>
      ) : null}

      <div className="flex items-center gap-1 border-t border-border/70 px-2 py-1.5">
        <span className="eyebrow mr-1">Trilhas</span>
        {(["video", "text", "audio"] as TrackKind[]).map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant="ghost"
            className="gap-1"
            onClick={() =>
              onApply(
                (state) => addTrack(state, kind),
                `Adicionar trilha de ${kind === "video" ? "vídeo" : kind === "text" ? "texto" : "áudio"}`,
              )
            }
          >
            <Plus className="size-3" />
            {kind === "video" ? "vídeo" : kind === "text" ? "texto" : "áudio"}
          </Button>
        ))}
        <span className="ml-auto font-mono text-[0.62rem] text-muted-foreground">
          {formatDuration(duration)} ·{" "}
          {project.tracks.reduce((sum, track) => sum + track.clips.length, 0)} clipes ·{" "}
          {project.markers.length} marcadores
        </span>
      </div>
    </section>
  );
}
