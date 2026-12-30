import { DEFAULT_FILTER, DEFAULT_SHAPE, DEFAULT_TEXT, isPremiumFilter, shapeById } from "./presets";
import { clamp, uid } from "./time";
import type {
  AspectRatio,
  BlendMode,
  Clip,
  ClipKind,
  EffectKind,
  FilterSettings,
  Project,
  ShapeKind,
  ShapeSettings,
  Template,
  TextSettings,
  Track,
  TrackKind,
  Transform,
  TransitionKind,
} from "./types";

export const MIN_CLIP = 0.12;

export function createTrack(kind: TrackKind, name: string): Track {
  return {
    id: uid("trk"),
    kind,
    name,
    muted: false,
    hidden: false,
    locked: false,
    clips: [],
  };
}

export interface ClipInit {
  kind: ClipKind;
  start: number;
  duration: number;
  label: string;
  mediaId?: string;
  color?: string;
  text?: TextSettings | null;
  shape?: ShapeSettings | null;
  blend?: BlendMode;
  inPoint?: number;
  premium?: boolean;
}

export function createClip(init: ClipInit): Clip {
  return {
    id: uid("clp"),
    kind: init.kind,
    start: Math.max(0, init.start),
    duration: Math.max(MIN_CLIP, init.duration),
    inPoint: init.inPoint ?? 0,
    speed: 1,
    reversed: false,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    opacity: 1,
    transform: { x: 0, y: 0, scale: 1, rotate: 0, mirror: false },
    filter: { ...DEFAULT_FILTER },
    transition: "none",
    transitionDuration: 0.6,
    effect: "none",
    rounded: 0,
    mediaId: init.mediaId ?? "",
    text: init.text ?? null,
    shape: init.shape ?? null,
    blend: init.blend ?? "normal",
    color: init.color ?? "#1c1815",
    premium: init.premium ?? false,
    label: init.label,
    locked: false,
    hidden: false,
    muted: false,
  };
}

export function createProject(name = "Novo projeto", aspect: AspectRatio = "9:16"): Project {
  const now = Date.now();
  return {
    id: uid("prj"),
    name,
    aspect,
    background: "#0d0b0a",
    createdAt: now,
    updatedAt: now,
    tracks: [
      createTrack("video", "Principal"),
      createTrack("text", "Texto"),
      createTrack("audio", "Áudio"),
    ],
    previewQuality: "auto",
    plan: "free",
  };
}

export function projectDuration(project: Project): number {
  let end = 0;
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      end = Math.max(end, clip.start + clip.duration);
    }
  }
  return end;
}

export function allClips(project: Project): Clip[] {
  return project.tracks.flatMap((track) => track.clips);
}

export function findClip(project: Project, clipId: string): { track: Track; clip: Clip } | null {
  for (const track of project.tracks) {
    const clip = track.clips.find((item) => item.id === clipId);
    if (clip) return { track, clip };
  }
  return null;
}

export function clipActiveAt(clip: Clip, time: number): boolean {
  return time >= clip.start && time < clip.start + clip.duration;
}

function touch(project: Project): Project {
  return { ...project, updatedAt: Date.now() };
}

function sortClips(clips: Clip[]): Clip[] {
  return [...clips].sort((a, b) => a.start - b.start);
}

export function addClip(project: Project, trackId: string, clip: Clip): Project {
  return touch({
    ...project,
    tracks: project.tracks.map((track) =>
      track.id === trackId ? { ...track, clips: sortClips([...track.clips, clip]) } : track,
    ),
  });
}

export function addClips(project: Project, additions: { trackId: string; clip: Clip }[]): Project {
  const next = additions.reduce((acc, item) => addClip(acc, item.trackId, item.clip), project);
  return touch(next);
}

export function updateClip(project: Project, clipId: string, patch: Partial<Clip>): Project {
  return touch({
    ...project,
    tracks: project.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip)),
    })),
  });
}

export function updateClipFilter(
  project: Project,
  clipId: string,
  patch: Partial<Clip["filter"]>,
): Project {
  const found = findClip(project, clipId);
  if (!found) return project;
  return updateClip(project, clipId, { filter: { ...found.clip.filter, ...patch } });
}

export function removeClip(project: Project, clipId: string, ripple: boolean): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const removedEnd = found.clip.start + found.clip.duration;
  const gap = found.clip.duration;
  return touch({
    ...project,
    tracks: project.tracks.map((track) => {
      const without = track.clips.filter((clip) => clip.id !== clipId);
      if (!ripple || track.id !== found.track.id) {
        return { ...track, clips: without };
      }
      return {
        ...track,
        clips: without.map((clip) =>
          clip.start >= removedEnd - 1e-3
            ? { ...clip, start: Math.max(0, clip.start - gap) }
            : clip,
        ),
      };
    }),
  });
}

function resolveCollision(clips: Clip[], moving: Clip, desiredStart: number): number {
  const others = clips.filter((clip) => clip.id !== moving.id).sort((a, b) => a.start - b.start);
  let start = Math.max(0, desiredStart);
  let shifted = true;
  let guard = 0;
  while (shifted && guard < 200) {
    shifted = false;
    guard += 1;
    for (const other of others) {
      const overlapStart = start < other.start + other.duration - 1e-3;
      const overlapEnd = start + moving.duration > other.start + 1e-3;
      if (overlapStart && overlapEnd) {
        start = other.start + other.duration;
        shifted = true;
      }
    }
  }
  return start;
}

export function moveClip(
  project: Project,
  clipId: string,
  desiredStart: number,
  targetTrackId?: string,
): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const targetTrack = targetTrackId
    ? project.tracks.find((track) => track.id === targetTrackId)
    : found.track;
  if (!targetTrack || targetTrack.locked) return project;
  if (
    targetTrack.kind !== found.track.kind &&
    !(targetTrack.kind === "video" && found.clip.kind === "text")
  ) {
    return project;
  }
  const moving: Clip = { ...found.clip };
  const start = resolveCollision(targetTrack.clips, moving, desiredStart);
  moving.start = start;
  return touch({
    ...project,
    tracks: project.tracks.map((track) => {
      const without = track.clips.filter((clip) => clip.id !== clipId);
      if (track.id === targetTrack.id) {
        return { ...track, clips: sortClips([...without, moving]) };
      }
      return { ...track, clips: without };
    }),
  });
}

export function trimClip(
  project: Project,
  clipId: string,
  edge: "start" | "end",
  time: number,
): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const clip = found.clip;
  const end = clip.start + clip.duration;
  if (edge === "start") {
    const earliest = clip.start - clip.inPoint / Math.max(0.1, clip.speed);
    const nextStart = clamp(time, Math.max(0, earliest), end - MIN_CLIP);
    const delta = nextStart - clip.start;
    return updateClip(project, clipId, {
      start: nextStart,
      duration: clip.duration - delta,
      inPoint: Math.max(0, clip.inPoint + delta * clip.speed),
    });
  }
  const nextEnd = Math.max(clip.start + MIN_CLIP, time);
  return updateClip(project, clipId, { duration: nextEnd - clip.start });
}

export function splitClip(project: Project, clipId: string, at: number): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const clip = found.clip;
  const end = clip.start + clip.duration;
  if (at <= clip.start + MIN_CLIP || at >= end - MIN_CLIP) return project;
  const leftDuration = at - clip.start;
  const left: Clip = { ...clip, duration: leftDuration };
  const right: Clip = {
    ...clip,
    id: uid("clp"),
    start: at,
    duration: end - at,
    inPoint: clip.inPoint + leftDuration * clip.speed,
  };
  return touch({
    ...project,
    tracks: project.tracks.map((track) =>
      track.id === found.track.id
        ? {
            ...track,
            clips: sortClips([...track.clips.filter((item) => item.id !== clipId), left, right]),
          }
        : track,
    ),
  });
}

export function duplicateClip(project: Project, clipId: string): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const copy: Clip = {
    ...found.clip,
    id: uid("clp"),
    start: found.clip.start + found.clip.duration,
    filter: { ...found.clip.filter },
    transform: { ...found.clip.transform },
    text: found.clip.text ? { ...found.clip.text } : null,
    shape: found.clip.shape ? { ...found.clip.shape } : null,
  };
  copy.start = resolveCollision(found.track.clips, copy, copy.start);
  return addClip(project, found.track.id, copy);
}

export function setTrack(project: Project, trackId: string, patch: Partial<Track>): Project {
  return touch({
    ...project,
    tracks: project.tracks.map((track) => (track.id === trackId ? { ...track, ...patch } : track)),
  });
}

export function addTrack(project: Project, kind: TrackKind): Project {
  const label = kind === "video" ? "Sobreposição" : kind === "text" ? "Legendas" : "Música";
  const count = project.tracks.filter((track) => track.kind === kind).length + 1;
  return touch({
    ...project,
    tracks: [...project.tracks, createTrack(kind, `${label} ${count}`)],
  });
}

export function removeTrack(project: Project, trackId: string): Project {
  const remaining = project.tracks.filter((track) => track.id !== trackId);
  if (!remaining.some((track) => track.kind === "video")) {
    remaining.unshift(createTrack("video", "Principal"));
  }
  return touch({ ...project, tracks: remaining });
}

export function setAspect(project: Project, aspect: AspectRatio): Project {
  return touch({ ...project, aspect });
}

export function applyTemplate(project: Project, template: Template): Project {
  const videoTrack = createTrack("video", "Principal");
  const textTrack = createTrack("text", "Texto");
  const audioTrack = createTrack("audio", "Áudio");
  let cursor = 0;
  template.scenes.forEach((scene, index) => {
    videoTrack.clips.push(
      createClip({
        kind: "color",
        start: cursor,
        duration: scene.duration,
        label: `Cena ${index + 1}`,
        color: scene.color,
        premium: template.premium,
      }),
    );
    textTrack.clips.push(
      createClip({
        kind: "text",
        start: cursor,
        duration: scene.duration,
        label: scene.text.slice(0, 22),
        premium: template.premium,
        text: {
          ...DEFAULT_TEXT,
          content: scene.text,
          size: scene.text.length > 22 ? 5 : 7,
        },
      }),
    );
    cursor += scene.duration;
  });
  return touch({
    ...project,
    name: project.name,
    aspect: template.aspect,
    background: template.palette[1],
    tracks: [videoTrack, textTrack, audioTrack],
  });
}

/** Estilo das legendas do projeto: importar SRT/VTT/TXT preserva o visual já escolhido. */
export function captionStyleBase(project: Project): TextSettings {
  const existing = project.tracks
    .filter((item) => item.kind === "text" && item.name.toLowerCase().includes("legenda"))
    .flatMap((item) => item.clips)
    .find((clip) => clip.text)?.text;
  if (existing) return { ...existing, content: "" };
  return { ...DEFAULT_TEXT, content: "", size: 5.5, background: "#100d0a", animation: "pop" };
}

export function replaceCaptionTrack(
  project: Project,
  cues: { start: number; duration: number; text: string }[],
): Project {
  const track =
    project.tracks.find(
      (item) => item.kind === "text" && item.name.toLowerCase().includes("legenda"),
    ) ?? createTrack("text", "Legendas");
  const base = captionStyleBase(project);
  const clips = cues.map((cue) =>
    createClip({
      kind: "text",
      start: cue.start,
      duration: Math.max(MIN_CLIP, cue.duration),
      label: cue.text.slice(0, 22),
      text: { ...base, content: cue.text },
    }),
  );
  const exists = project.tracks.some((item) => item.id === track.id);
  return touch({
    ...project,
    tracks: exists
      ? project.tracks.map((item) => (item.id === track.id ? { ...item, clips } : item))
      : [...project.tracks, { ...track, clips }],
  });
}

export function applySilenceCuts(
  project: Project,
  clipId: string,
  ranges: { start: number; end: number }[],
): Project {
  const found = findClip(project, clipId);
  if (!found) return project;
  const clip = found.clip;
  const mediaStart = clip.inPoint;
  const mediaEnd = clip.inPoint + clip.duration * clip.speed;
  const cuts = ranges
    .map((range) => ({
      start: Math.max(mediaStart, range.start),
      end: Math.min(mediaEnd, range.end),
    }))
    .filter((range) => range.end - range.start > 0.05)
    .sort((a, b) => a.start - b.start);
  if (cuts.length === 0) return project;

  const segments: { start: number; end: number }[] = [];
  let cursor = mediaStart;
  for (const cut of cuts) {
    if (cut.start > cursor) segments.push({ start: cursor, end: cut.start });
    cursor = Math.max(cursor, cut.end);
  }
  if (cursor < mediaEnd) segments.push({ start: cursor, end: mediaEnd });
  if (segments.length === 0) return project;

  let timelineCursor = clip.start;
  const clips: Clip[] = segments.map((segment) => {
    const duration = (segment.end - segment.start) / Math.max(0.1, clip.speed);
    const next: Clip = {
      ...clip,
      id: uid("clp"),
      start: timelineCursor,
      duration,
      inPoint: segment.start,
    };
    timelineCursor += duration;
    return next;
  });

  return touch({
    ...project,
    tracks: project.tracks.map((track) =>
      track.id === found.track.id
        ? {
            ...track,
            clips: sortClips([...track.clips.filter((item) => item.id !== clipId), ...clips]),
          }
        : track,
    ),
  });
}

export function createShapeClip(kind: ShapeKind, start: number, duration = 3): Clip {
  const option = shapeById(kind);
  return createClip({
    kind: "shape",
    start: Math.max(0, start),
    duration,
    label: `Forma · ${option.name}`,
    shape: { ...DEFAULT_SHAPE, kind },
    premium: option.premium,
  });
}

/** Sobreposições procedurais vivem na própria trilha "Formas", sem empurrar o vídeo principal. */
export function addShapeClip(project: Project, clip: Clip): Project {
  const existing = project.tracks.find(
    (track) => track.kind === "video" && track.name.startsWith("Formas"),
  );
  const track = existing ?? createTrack("video", "Formas");
  const base = existing ? project : touch({ ...project, tracks: [...project.tracks, track] });
  const placed: Clip = { ...clip, start: resolveCollision(track.clips, clip, clip.start) };
  return addClip(base, track.id, placed);
}

export function premiumItems(project: Project): string[] {
  const labels = new Set<string>();
  for (const clip of allClips(project)) {
    if (clip.premium) labels.add(clip.label);
    if (isPremiumFilter(clip.filter.preset)) labels.add(`Filtro ${clip.filter.preset}`);
    if (clip.transition === "spin" || clip.transition === "glitch") {
      labels.add(`Transição ${clip.transition}`);
    }
    if (clip.shape && shapeById(clip.shape.kind).premium) {
      labels.add(`Forma ${shapeById(clip.shape.kind).name}`);
    }
  }
  return [...labels];
}

/** Normaliza projetos salvos antes da existência de travas/ocultação/silêncio por clipe. */
export function ensureClipFlags(project: Project): Project {
  let changed = false;
  const tracks = project.tracks.map((track) => {
    let trackChanged = false;
    const clips = track.clips.map((clip) => {
      if (clip.locked !== undefined && clip.hidden !== undefined && clip.muted !== undefined) {
        return clip;
      }
      changed = true;
      trackChanged = true;
      return {
        ...clip,
        locked: clip.locked ?? false,
        hidden: clip.hidden ?? false,
        muted: clip.muted ?? false,
      };
    });
    return trackChanged ? { ...track, clips } : track;
  });
  return changed ? { ...project, tracks } : project;
}

export function ensureTracks(project: Project): Project {
  const base = ensureClipFlags(project);
  if (base.tracks.some((track) => track.kind === "video")) return base;
  return { ...base, tracks: [createTrack("video", "Principal"), ...base.tracks] };
}

export const SPEED_MIN = 0.1;
export const SPEED_MAX = 10;

function cloneClip(clip: Clip, start: number): Clip {
  return {
    ...clip,
    id: uid("clp"),
    start,
    filter: { ...clip.filter },
    transform: { ...clip.transform },
    text: clip.text ? { ...clip.text } : null,
    shape: clip.shape ? { ...clip.shape } : null,
  };
}

function overlaps(clips: Clip[], start: number, duration: number, ignoreId = ""): boolean {
  return clips.some(
    (clip) =>
      clip.id !== ignoreId &&
      start < clip.start + clip.duration - 1e-3 &&
      start + duration > clip.start + 1e-3,
  );
}

/** Copiar/colar atributos: guarda só o estilo, sem a mídia nem a posição. */
export interface ClipStyle {
  filter: FilterSettings;
  transform: Transform;
  text: TextSettings | null;
  shape: ShapeSettings | null;
  effect: EffectKind;
  transition: TransitionKind;
  transitionDuration: number;
  blend: BlendMode;
  rounded: number;
  opacity: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  speed: number;
}

export function clipStyle(clip: Clip): ClipStyle {
  return {
    filter: { ...clip.filter },
    transform: { ...clip.transform },
    text: clip.text ? { ...clip.text } : null,
    shape: clip.shape ? { ...clip.shape } : null,
    effect: clip.effect,
    transition: clip.transition,
    transitionDuration: clip.transitionDuration,
    blend: clip.blend,
    rounded: clip.rounded,
    opacity: clip.opacity,
    volume: clip.volume,
    fadeIn: clip.fadeIn,
    fadeOut: clip.fadeOut,
    speed: clip.speed,
  };
}

/** Cola o estilo copiado; texto e forma só entram quando o destino é do mesmo tipo. */
export function applyClipStyle(project: Project, clipId: string, style: ClipStyle): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const target = found.clip;
  const patch: Partial<Clip> = {
    filter: { ...style.filter },
    transform: { ...style.transform },
    effect: style.effect,
    transition: style.transition,
    transitionDuration: style.transitionDuration,
    blend: style.blend,
    rounded: style.rounded,
    opacity: style.opacity,
    fadeIn: style.fadeIn,
    fadeOut: style.fadeOut,
  };
  if (target.kind === "video" || target.kind === "audio") {
    patch.volume = style.volume;
    patch.speed = style.speed;
  }
  if (target.kind === "text" && style.text) patch.text = { ...style.text };
  if (target.kind === "shape" && style.shape) patch.shape = { ...style.shape };
  return updateClip(project, clipId, patch);
}

/** Cola um clipe copiado na trilha de origem, no instante pedido. */
export function pasteClip(
  project: Project,
  clip: Clip,
  trackId: string,
  at: number,
): { project: Project; clipId: string | null } {
  const track =
    project.tracks.find((item) => item.id === trackId) ??
    project.tracks.find((item) => item.kind === (clip.kind === "audio" ? "audio" : "video"));
  if (!track || track.locked) return { project, clipId: null };
  const copy = cloneClip(clip, Math.max(0, at));
  copy.locked = false;
  copy.start = resolveCollision(track.clips, copy, copy.start);
  return { project: addClip(project, track.id, copy), clipId: copy.id };
}

/** Separa o áudio de um clipe de vídeo numa trilha de áudio sincronizada. */
export function detachAudio(project: Project, clipId: string): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const clip = found.clip;
  if (clip.kind !== "video" || !clip.mediaId) return project;

  const audioClip: Clip = {
    ...cloneClip(clip, clip.start),
    kind: "audio",
    label: `${clip.label} · áudio`,
    text: null,
    shape: null,
    transform: { ...clip.transform },
    opacity: 1,
    hidden: false,
    muted: false,
    locked: false,
  };

  const existing = project.tracks.filter((track) => track.kind === "audio");
  const free = existing.find((track) => !overlaps(track.clips, clip.start, clip.duration));
  const extra = free ? null : createTrack("audio", `Áudio ${existing.length + 1}`);
  const target = free ?? extra!;
  const base = extra ? { ...project, tracks: [...project.tracks, extra] } : project;
  const mutedOriginal = updateClip(base, clipId, { muted: true, volume: 0 });
  return addClip(mutedOriginal, target.id, audioClip);
}

/** Velocidade constante 0,1x–10x mantendo o mesmo trecho de mídia. */
export function setClipSpeed(project: Project, clipId: string, speed: number): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const nextSpeed = clamp(speed, SPEED_MIN, SPEED_MAX);
  const mediaSpan = found.clip.duration * found.clip.speed;
  return updateClip(project, clipId, {
    speed: nextSpeed,
    duration: Math.max(MIN_CLIP, mediaSpan / nextSpeed),
  });
}

/** Repete o clipe N vezes como clipes editáveis, logo depois do original. */
export function loopClip(project: Project, clipId: string, times: number): Project {
  const found = findClip(project, clipId);
  if (!found || found.clip.locked) return project;
  const count = clamp(Math.round(times), 1, 20);
  if (count < 2) return project;
  const clips = [...found.track.clips];
  let cursor = found.clip.start + found.clip.duration;
  for (let index = 1; index < count; index += 1) {
    const copy = cloneClip(found.clip, cursor);
    copy.locked = false;
    copy.start = resolveCollision(clips, copy, cursor);
    clips.push(copy);
    cursor = copy.start + copy.duration;
  }
  return touch({
    ...project,
    tracks: project.tracks.map((track) =>
      track.id === found.track.id ? { ...track, clips: sortClips(clips) } : track,
    ),
  });
}

export function cutPoints(project: Project): number[] {
  const points = new Set<number>([0]);
  for (const clip of allClips(project)) {
    points.add(clip.start);
    points.add(clip.start + clip.duration);
  }
  return [...points].sort((a, b) => a - b);
}

/** Corte anterior (-1) ou seguinte (1) a partir do instante atual. */
export function nextCutTime(project: Project, time: number, direction: 1 | -1): number {
  const points = cutPoints(project);
  const epsilon = 1e-3;
  if (direction === 1) {
    return points.find((point) => point > time + epsilon) ?? points[points.length - 1] ?? time;
  }
  const before = points.filter((point) => point < time - epsilon);
  return before[before.length - 1] ?? 0;
}
