import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Ear,
  Pause,
  Play,
  Redo2,
  Repeat,
  Repeat1,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Snowflake,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ExportDialog } from "@/components/editor/export-dialog";
import { Inspector } from "@/components/editor/inspector";
import { Preview } from "@/components/editor/preview";
import { Timeline } from "@/components/editor/timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateMusicLoop } from "@/lib/editor/audio-gen";
import { detectDeviceProfile, type DeviceProfile } from "@/lib/editor/device";
import { downloadBlob, exportFrameBlob } from "@/lib/editor/export";
import { ensureMediaUrl, hasUrl, importMediaFile, registerMediaBlob } from "@/lib/editor/media";
import { ASPECT_RATIOS, DEFAULT_TEXT } from "@/lib/editor/presets";
import { useTimelinePrefs } from "@/lib/editor/prefs";
import {
  MIN_CLIP,
  addClip,
  addMarker,
  addShapeClip,
  applyClipStyle,
  applySilenceCuts,
  clipStyle,
  createClip,
  createShapeClip,
  createTrack,
  detachAudio,
  duplicateClip,
  findClip,
  nextCutTime,
  nudgeTrim,
  pasteClip,
  projectDuration,
  removeClip,
  removeMarker,
  replaceCaptionTrack,
  splitClip,
  type ClipStyle,
} from "@/lib/editor/project";
import { SAFE_ZONES, safeZoneForAspect, type SafeZoneId } from "@/lib/editor/safe-zones";
import { detectSilencesFromBlob } from "@/lib/editor/silence";
import { getMedia, putMedia } from "@/lib/editor/storage";
import { cuesFromProject, parseSubtitleFile, toSrt, toTxt, toVtt } from "@/lib/editor/subtitles";
import { formatDuration, uid } from "@/lib/editor/time";
import type { Clip, MediaAsset, Project, ShapeKind, TrackKind } from "@/lib/editor/types";
import { useEditor } from "@/lib/editor/use-editor";
import { usePlayback } from "@/lib/editor/use-playback";

export const Route = createFileRoute("/editor/$projectId")({
  head: () => ({
    meta: [
      { title: "Editor — Fotograma" },
      {
        name: "description",
        content:
          "Timeline multitrilha com texto, cor, áudio e exportação no navegador. Salvamento automático e edição não destrutiva.",
      },
      { property: "og:title", content: "Editor — Fotograma" },
      {
        property: "og:description",
        content:
          "Corte, anime e exporte vídeos direto no navegador, com preview igual ao arquivo final.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EditorPage,
});

function EditorPage() {
  const { projectId } = Route.useParams();
  const editor = useEditor(projectId);
  const project = editor.project;
  const duration = project ? Math.max(projectDuration(project), 0.2) : 0.2;
  const {
    time,
    seek,
    playing,
    toggle,
    loop,
    setLoop,
    rate,
    setRate,
    region,
    setRegion,
    playRange,
  } = usePlayback(project, duration);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [device, setDevice] = useState<DeviceProfile | null>(null);
  const [clipboard, setClipboard] = useState<{ clip: Clip; trackId: string } | null>(null);
  const [styleClipboard, setStyleClipboard] = useState<ClipStyle | null>(null);
  const [safeZone, setSafeZone] = useState<SafeZoneId | null>(null);
  const [audioOnly, setAudioOnly] = useState(false);
  const [prefs, updatePrefs] = useTimelinePrefs();

  useEffect(() => {
    setDevice(detectDeviceProfile());
  }, []);

  const selected =
    project && selectedClipId ? (findClip(project, selectedClipId)?.clip ?? null) : null;
  const apply = editor.apply;

  const undo = () => {
    const label = editor.undo();
    if (label) toast(`Desfeito: ${label}`);
  };

  const redo = () => {
    const label = editor.redo();
    if (label) toast(`Refeito: ${label}`);
  };

  const copySelected = () => {
    if (!project || !selected) return;
    const track = project.tracks.find((item) => item.clips.some((clip) => clip.id === selected.id));
    if (!track) return;
    setClipboard({ clip: { ...selected }, trackId: track.id });
    toast.success("Clipe copiado");
  };

  const pasteAtPlayhead = () => {
    if (!project || !clipboard) return;
    const pasted = pasteClip(project, clipboard.clip, clipboard.trackId, time);
    if (!pasted.clipId) {
      toast.error("Não foi possível colar nesta trilha");
      return;
    }
    apply(() => pasted.project, "Colar clipe");
    setSelectedClipId(pasted.clipId);
    toast.success("Clipe colado");
  };

  const copySelectedStyle = () => {
    if (!selected) return;
    setStyleClipboard(clipStyle(selected));
    toast.success("Estilo copiado");
  };

  const pasteSelectedStyle = () => {
    if (!selected || !styleClipboard) return;
    apply((state) => applyClipStyle(state, selected.id, styleClipboard), "Colar estilo");
    toast.success("Estilo colado no clipe");
  };

  const detachSelectedAudio = () => {
    if (!selected) return;
    apply((state) => detachAudio(state, selected.id), "Separar áudio");
    toast.success("Áudio separado em trilha própria");
  };

  const goToCut = (direction: 1 | -1) => {
    if (!project) return;
    seek(nextCutTime(project, time, direction));
  };

  const playSelected = () => {
    if (!selected) return;
    playRange(selected.start, selected.start + selected.duration);
  };

  const toggleRegion = () => {
    if (region) {
      setRegion(null);
      return;
    }
    if (selected) setRegion({ start: selected.start, end: selected.start + selected.duration });
  };

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    const ids = new Set(
      project.tracks
        .flatMap((track) => track.clips.map((clip) => clip.mediaId))
        .filter((id) => id.length > 0),
    );
    const missing = [...ids].filter((id) => !hasUrl(id));
    if (missing.length === 0) return;
    void Promise.all(missing.map((id) => ensureMediaUrl(id))).then(() => {
      if (!cancelled) setMediaVersion((value) => value + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const appendClip = (
    state: Project,
    kind: TrackKind,
    build: (start: number) => ReturnType<typeof createClip>,
  ): Project => {
    let track = state.tracks.find((item) => item.kind === kind);
    let next = state;
    if (!track) {
      track = createTrack(
        kind,
        kind === "video" ? "Principal" : kind === "text" ? "Texto" : "Áudio",
      );
      next = { ...next, tracks: [...next.tracks, track] };
    }
    const end = track.clips.reduce((max, clip) => Math.max(max, clip.start + clip.duration), 0);
    return addClip(next, track.id, build(end));
  };

  const importFiles = async (files: FileList) => {
    const assets: MediaAsset[] = [];
    for (const file of Array.from(files)) {
      const asset = await importMediaFile(file);
      if (asset) assets.push(asset);
    }
    if (assets.length === 0) {
      toast.error("Formato não suportado", { description: "Use vídeo, imagem ou áudio." });
      return;
    }
    apply((state) => {
      let next = state;
      for (const asset of assets) {
        const kind: TrackKind = asset.kind === "audio" ? "audio" : "video";
        next = appendClip(next, kind, (start) =>
          createClip({
            kind: asset.kind === "audio" ? "audio" : asset.kind === "image" ? "image" : "video",
            start,
            duration: asset.kind === "image" ? 4 : Math.max(0.6, asset.duration),
            mediaId: asset.id,
            label: asset.name,
            mediaDuration: asset.duration,
          }),
        );
      }
      return next;
    }, "Importar mídia");
    setMediaVersion((value) => value + 1);
    toast.success(`${assets.length} arquivo${assets.length === 1 ? "" : "s"} na timeline`);
  };

  const addText = () => {
    apply(
      (state) =>
        appendClip(state, "text", (start) =>
          createClip({
            kind: "text",
            start: Math.max(start, 0),
            duration: 3,
            label: "Novo texto",
            text: { ...DEFAULT_TEXT },
          }),
        ),
      "Adicionar texto",
    );
  };

  const addCaption = () => {
    apply(
      (state) =>
        appendClip(state, "text", (start) =>
          createClip({
            kind: "text",
            start,
            duration: 2.5,
            label: "Nova legenda",
            text: {
              ...DEFAULT_TEXT,
              content: "Nova legenda",
              size: 5.5,
              background: "#100d0a",
              animation: "pop",
            },
          }),
        ),
      "Adicionar legenda",
    );
  };

  const addShape = (kind: ShapeKind) => {
    const clip = createShapeClip(kind, time);
    apply((state) => addShapeClip(state, clip), "Adicionar forma");
    setSelectedClipId(clip.id);
  };

  const splitAtPlayhead = () => {
    apply((state) => {
      if (
        selected &&
        time > selected.start + MIN_CLIP &&
        time < selected.start + selected.duration - MIN_CLIP
      ) {
        return splitClip(state, selected.id, time);
      }
      let next = state;
      for (const track of state.tracks) {
        for (const clip of track.clips) {
          if (time > clip.start + MIN_CLIP && time < clip.start + clip.duration - MIN_CLIP) {
            next = splitClip(next, clip.id, time);
          }
        }
      }
      return next;
    }, "Dividir clipe");
  };

  const toggleMarker = () => {
    if (!project) return;
    const near = project.markers.some((marker) => Math.abs(marker - time) < 0.05);
    apply(
      (state) => (near ? removeMarker(state, time) : addMarker(state, time)),
      near ? "Remover marcador" : "Adicionar marcador",
    );
  };

  const nudgeSelectedEdge = (frames: number) => {
    if (!selected) return;
    const end = selected.start + selected.duration;
    const edge = Math.abs(time - selected.start) <= Math.abs(time - end) ? "start" : "end";
    apply(
      (state) => nudgeTrim(state, selected.id, edge, frames),
      frames < 0 ? "Recuar um quadro" : "Avançar um quadro",
    );
  };

  const exportSubtitles = (format: "srt" | "vtt" | "txt") => {
    if (!project) return;
    const cues = cuesFromProject(project);
    if (cues.length === 0) {
      toast.error("Nenhuma legenda na trilha de texto");
      return;
    }
    const body = format === "srt" ? toSrt(cues) : format === "vtt" ? toVtt(cues) : toTxt(cues);
    downloadBlob(
      new Blob([body], { type: "text/plain;charset=utf-8" }),
      `${project.name.toLowerCase().replace(/\s+/g, "-")}.${format}`,
    );
    toast.success(`${cues.length} blocos exportados em ${format.toUpperCase()}`);
  };

  const importSubtitles = async (file: File) => {
    const text = await file.text();
    const cues = parseSubtitleFile(file.name, text);
    if (cues.length === 0) {
      toast.error("Não encontrei blocos de legenda no arquivo");
      return;
    }
    apply((state) => replaceCaptionTrack(state, cues), "Importar legendas");
    toast.success(`${cues.length} legendas importadas`);
  };

  const detectSilence = async () => {
    if (!selected || !selected.mediaId) {
      toast.error("Selecione um clipe de vídeo ou áudio com mídia");
      return;
    }
    const blob = await getMedia(selected.mediaId);
    if (!blob) {
      toast.error("Mídia não encontrada no dispositivo");
      return;
    }
    const ranges = await detectSilencesFromBlob(blob);
    if (ranges.length === 0) {
      toast("Nenhum silêncio detectado acima do limiar");
      return;
    }
    apply((state) => applySilenceCuts(state, selected.id, ranges), "Cortar silêncios");
    toast.success(`${ranges.length} trechos silenciosos cortados`);
  };

  const addMusic = async () => {
    const blob = generateMusicLoop();
    const id = uid("med");
    await putMedia(id, blob);
    registerMediaBlob(id, blob);
    apply(
      (state) =>
        appendClip(state, "audio", (start) =>
          createClip({
            kind: "audio",
            start,
            duration: 8,
            mediaId: id,
            label: "Trilha sintetizada",
            mediaDuration: 8,
          }),
        ),
      "Adicionar trilha",
    );
    setMediaVersion((value) => value + 1);
    toast.success("Trilha gerada no navegador");
  };

  const freezeFrame = async () => {
    if (!project) return;
    const blob = await exportFrameBlob(project, time, 1080);
    if (!blob) {
      toast.error("Não foi possível congelar o quadro");
      return;
    }
    const id = uid("med");
    await putMedia(id, blob);
    registerMediaBlob(id, blob);
    apply(
      (state) =>
        appendClip(state, "video", () =>
          createClip({
            kind: "image",
            start: time,
            duration: 2,
            mediaId: id,
            label: "Quadro congelado",
            mediaDuration: 2,
          }),
        ),
      "Congelar quadro",
    );
    setMediaVersion((value) => value + 1);
    toast.success("Quadro congelado por 2 s");
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        toggle();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "c") {
        event.preventDefault();
        copySelected();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "v") {
        event.preventDefault();
        if (event.shiftKey) pasteSelectedStyle();
        else pasteAtPlayhead();
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        seek(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        seek(duration);
        return;
      }
      if (event.key === ",") {
        event.preventDefault();
        goToCut(-1);
        return;
      }
      if (event.key === ".") {
        event.preventDefault();
        goToCut(1);
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selected) {
          event.preventDefault();
          const closeGap = event.shiftKey ? !prefs.ripple : prefs.ripple;
          apply(
            (state) => removeClip(state, selected.id, closeGap),
            closeGap ? "Excluir clipe fechando o buraco" : "Excluir clipe mantendo o espaço",
          );
          setSelectedClipId(null);
        }
        return;
      }
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        splitAtPlayhead();
        return;
      }
      if (event.key.toLowerCase() === "d") {
        if (selected) {
          event.preventDefault();
          apply((state) => duplicateClip(state, selected.id), "Duplicar clipe");
        }
        return;
      }
      if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleMarker();
        return;
      }
      if (event.key === "[") {
        event.preventDefault();
        nudgeSelectedEdge(-1);
        return;
      }
      if (event.key === "]") {
        event.preventDefault();
        nudgeSelectedEdge(1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        seek(time + 1 / 30);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        seek(time - 1 / 30);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  if (editor.loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Carregando projeto…
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <p className="font-display text-2xl text-foreground">Projeto não encontrado</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Ele pode ter sido excluído ou este navegador não tem mais os dados salvos.
        </p>
        <Button asChild>
          <Link to="/">Voltar ao início</Link>
        </Button>
      </div>
    );
  }

  const clipCount = project.tracks.reduce((sum, track) => sum + track.clips.length, 0);

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:h-dvh lg:overflow-hidden">
      <header className="flex items-center gap-2 border-b border-border bg-background/95 px-2 py-2 backdrop-blur">
        <Button size="icon" variant="ghost" aria-label="Voltar ao início" asChild>
          <Link to="/">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <Input
          value={project.name}
          aria-label="Nome do projeto"
          onChange={(event) => editor.replace({ ...project, name: event.target.value })}
          className="h-8 max-w-[190px] border-transparent bg-transparent px-2 font-medium shadow-none focus-visible:border-input"
        />
        <Badge variant="secondary" className="hidden font-mono text-[0.6rem] sm:inline-flex">
          {project.aspect}
        </Badge>
        <span className="hidden font-mono text-[0.65rem] text-muted-foreground sm:inline">
          {formatDuration(duration)} · {clipCount} {clipCount === 1 ? "clipe" : "clipes"}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            aria-label={editor.undoLabel ? `Desfazer ${editor.undoLabel}` : "Desfazer"}
            title={editor.undoLabel ? `Desfazer: ${editor.undoLabel}` : "Desfazer"}
            disabled={!editor.canUndo}
            onClick={undo}
          >
            <Undo2 className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={editor.redoLabel ? `Refazer ${editor.redoLabel}` : "Refazer"}
            title={editor.redoLabel ? `Refazer: ${editor.redoLabel}` : "Refazer"}
            disabled={!editor.canRedo}
            onClick={redo}
          >
            <Redo2 className="size-4" />
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setExportOpen(true)}>
            <Download className="size-4" />
            <span className="hidden sm:inline">Exportar</span>
          </Button>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-h-0 flex-col">
          <div className="flex h-[38vh] min-h-[220px] flex-col lg:h-auto lg:flex-1">
            <Preview
              project={project}
              time={time}
              playing={playing}
              mediaVersion={mediaVersion}
              device={device}
              previewRate={rate}
              onlyAudio={audioOnly}
              safeZone={safeZone}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-surface px-2 py-2">
            <Button
              size="icon"
              variant="secondary"
              aria-label={playing ? "Pausar" : "Reproduzir"}
              onClick={toggle}
            >
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Voltar ao início"
              onClick={() => seek(0)}
            >
              <SkipBack className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Corte anterior"
              onClick={() => goToCut(-1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Próximo corte"
              onClick={() => goToCut(1)}
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Ir para o fim"
              onClick={() => seek(duration)}
            >
              <SkipForward className="size-4" />
            </Button>
            <span className="font-mono text-[0.7rem] tabular-nums text-muted-foreground">
              {formatDuration(time)} / {formatDuration(duration)}
            </span>
            <Button
              size="icon"
              variant={loop ? "secondary" : "ghost"}
              aria-label="Repetir"
              aria-pressed={loop}
              onClick={() => setLoop(!loop)}
            >
              <Repeat className="size-4" />
            </Button>
            <Button
              size="icon"
              variant={region ? "secondary" : "ghost"}
              aria-label="Repetir só o trecho selecionado"
              aria-pressed={Boolean(region)}
              disabled={!selected && !region}
              onClick={toggleRegion}
            >
              <Repeat1 className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="gap-1"
              aria-label="Tocar só a seleção"
              disabled={!selected}
              onClick={playSelected}
            >
              <Play className="size-3.5" />
              <span className="hidden text-[0.65rem] sm:inline">Seleção</span>
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Select value={String(rate)} onValueChange={(value) => setRate(Number(value))}>
                <SelectTrigger
                  className="h-8 w-[78px] font-mono text-[0.65rem]"
                  aria-label="Velocidade da prévia"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[0.25, 0.5, 1, 1.5, 2].map((value) => (
                    <SelectItem key={value} value={String(value)}>
                      {value}x
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="icon"
                variant={audioOnly ? "secondary" : "ghost"}
                aria-label="Ouvir só o áudio"
                aria-pressed={audioOnly}
                onClick={() => setAudioOnly((value) => !value)}
              >
                <Ear className="size-4" />
              </Button>
              <Select
                value={safeZone ?? "off"}
                onValueChange={(value) =>
                  setSafeZone(value === "off" ? null : (value as SafeZoneId))
                }
              >
                <SelectTrigger
                  className="h-8 w-[112px] font-mono text-[0.6rem]"
                  aria-label="Guia de zona segura"
                >
                  <ShieldCheck className="size-3.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Zona segura</SelectItem>
                  {(safeZoneForAspect(project.aspect).length > 0
                    ? safeZoneForAspect(project.aspect)
                    : SAFE_ZONES
                  ).map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={project.aspect}
                onValueChange={(value) =>
                  apply(
                    (state) => ({ ...state, aspect: value as Project["aspect"] }),
                    "Mudar proporção",
                  )
                }
              >
                <SelectTrigger
                  className="h-8 w-[92px] font-mono text-[0.65rem]"
                  aria-label="Proporção"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASPECT_RATIOS.map((ratio) => (
                    <SelectItem key={ratio} value={ratio}>
                      {ratio}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="ghost" className="gap-1" onClick={freezeFrame}>
                <Snowflake className="size-3.5" />
                <span className="hidden sm:inline">Congelar</span>
              </Button>
            </div>
          </div>

          {clipCount === 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-2.5">
              <Sparkles className="size-4 text-primary" />
              <p className="text-xs text-muted-foreground">
                Projeto vazio: importe um vídeo ou adicione texto para começar.
              </p>
              <label className="ml-auto">
                <span className="sr-only">Importar mídia</span>
                <input
                  type="file"
                  accept="video/*,image/*,audio/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files && event.target.files.length > 0) {
                      void importFiles(event.target.files);
                      event.target.value = "";
                    }
                  }}
                />
                <Button size="sm" variant="secondary" className="gap-1" asChild>
                  <span>
                    <Upload className="size-3.5" /> Importar
                  </span>
                </Button>
              </label>
            </div>
          ) : null}

          <Timeline
            project={project}
            time={time}
            onSeek={seek}
            selectedClipId={selectedClipId}
            onSelectClip={setSelectedClipId}
            onApply={apply}
            onFreeze={freezeFrame}
            onCopy={copySelected}
            onPaste={pasteAtPlayhead}
            hasClipboard={Boolean(clipboard)}
            prefs={prefs}
            onPrefs={updatePrefs}
          />
        </div>

        <aside className="min-h-0 border-t border-border bg-card lg:overflow-hidden lg:border-l lg:border-t-0">
          <Inspector
            project={project}
            clip={selected}
            device={device}
            time={time}
            onApply={apply}
            onAddText={addText}
            onAddCaption={addCaption}
            onAddShape={addShape}
            onExportSubtitles={exportSubtitles}
            onImportSubtitles={importSubtitles}
            onDetectSilence={detectSilence}
            onAddMusic={addMusic}
            onImportMedia={importFiles}
            onOpenExport={() => setExportOpen(true)}
            onPasteStyle={pasteSelectedStyle}
            hasStyleClipboard={Boolean(styleClipboard)}
            onCopyStyle={copySelectedStyle}
          />
        </aside>
      </div>

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        project={project}
        time={time}
        onApply={apply}
      />
    </div>
  );
}
