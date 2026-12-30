import {
  ClipboardPaste,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Lock,
  Music2,
  Plus,
  Repeat,
  Scissors,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { VOLUME_CURVES, clipGainAt } from "@/lib/editor/audio";
import { TIER_LABEL, qualityLabel, type DeviceProfile } from "@/lib/editor/device";
import {
  detachAudio,
  loopClip,
  removeVolumeKey,
  setClipSpeed,
  setVolumeKey,
  updateClip,
  updateClipFilter,
} from "@/lib/editor/project";
import {
  ASPECT_RATIOS,
  BLEND_MODES,
  CAPTION_STYLES,
  EFFECTS,
  FILTER_PRESETS,
  FONTS,
  SHAPES,
  TRANSITIONS,
  shapeById,
} from "@/lib/editor/presets";
import { clamp, formatDuration } from "@/lib/editor/time";
import type { Clip, FilterSettings, Project, ShapeKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";

type TabId = "clip" | "cor" | "efeitos" | "forma" | "texto" | "audio" | "projeto";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
          {label}
        </Label>
        {hint ? (
          <span className="font-mono text-[0.65rem] text-muted-foreground">{hint}</span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <Field label={label} hint={format ? format(value) : value.toFixed(2)}>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          const first = next[0];
          if (typeof first === "number") onChange(first);
        }}
      />
    </Field>
  );
}

export function Inspector({
  project,
  clip,
  device,
  time,
  onApply,
  onAddText,
  onAddCaption,
  onAddShape,
  onExportSubtitles,
  onImportSubtitles,
  onDetectSilence,
  onAddMusic,
  onImportMedia,
  onOpenExport,
  onPasteStyle,
  onCopyStyle,
  hasStyleClipboard,
}: {
  project: Project;
  clip: Clip | null;
  device: DeviceProfile | null;
  time: number;
  onApply: (updater: (project: Project) => Project, label?: string) => void;
  onAddText: () => void;
  onAddCaption: () => void;
  onAddShape: (kind: ShapeKind) => void;
  onExportSubtitles: (format: "srt" | "vtt" | "txt") => void;
  onImportSubtitles: (file: File) => void;
  onDetectSilence: () => void;
  onAddMusic: () => void;
  onImportMedia: (files: FileList) => void;
  onOpenExport: () => void;
  onPasteStyle: () => void;
  onCopyStyle: () => void;
  hasStyleClipboard: boolean;
}) {
  const [tab, setTab] = useState<TabId>("clip");
  const [copiedFilter, setCopiedFilter] = useState<FilterSettings | null>(null);
  const [subtitleFormat, setSubtitleFormat] = useState<"srt" | "vtt" | "txt">("srt");
  const [repeatTimes, setRepeatTimes] = useState(2);
  const fileInput = useRef<HTMLInputElement>(null);
  const subtitleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (clip?.kind === "text") setTab("texto");
  }, [clip?.id, clip?.kind]);

  const patch = (values: Partial<Clip>) => {
    if (!clip) return;
    onApply((state) => updateClip(state, clip.id, values));
  };

  return (
    <div className="flex h-full flex-col">
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as TabId)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="mx-3 mt-3 grid shrink-0 grid-cols-7">
          <TabsTrigger value="clip" className="text-[0.58rem]">
            Clipe
          </TabsTrigger>
          <TabsTrigger value="cor" className="text-[0.58rem]">
            Cor
          </TabsTrigger>
          <TabsTrigger value="efeitos" className="text-[0.58rem]">
            Efeito
          </TabsTrigger>
          <TabsTrigger value="forma" className="text-[0.58rem]">
            Forma
          </TabsTrigger>
          <TabsTrigger value="texto" className="text-[0.58rem]">
            Texto
          </TabsTrigger>
          <TabsTrigger value="audio" className="text-[0.58rem]">
            Áudio
          </TabsTrigger>
          <TabsTrigger value="projeto" className="text-[0.58rem]">
            Proj.
          </TabsTrigger>
        </TabsList>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-3 py-3">
          <TabsContent value="clip" className="mt-0 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                className="gap-1"
                onClick={() => fileInput.current?.click()}
              >
                <Upload className="size-3.5" />
                Importar mídia
              </Button>
              <Button size="sm" variant="ghost" className="gap-1" onClick={onAddText}>
                <Plus className="size-3.5" />
                Texto
              </Button>
              <Button size="sm" variant="ghost" className="gap-1" onClick={onAddCaption}>
                <Sparkles className="size-3.5" />
                Legenda
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept="video/*,image/*,audio/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  if (event.target.files && event.target.files.length > 0) {
                    onImportMedia(event.target.files);
                    event.target.value = "";
                  }
                }}
              />
            </div>

            {clip ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{clip.label}</p>
                    <p className="font-mono text-[0.65rem] text-muted-foreground">
                      {formatDuration(clip.start)} → {formatDuration(clip.start + clip.duration)} ·{" "}
                      {clip.duration.toFixed(2)}s
                    </p>
                  </div>
                  {clip.premium ? (
                    <Badge variant="outline" className="gap-1 border-premium/60 text-premium">
                      <Crown className="size-3" /> premium
                    </Badge>
                  ) : null}
                </div>

                <SliderField
                  label="Velocidade"
                  value={clip.speed}
                  min={0.1}
                  max={10}
                  step={0.05}
                  onChange={(value) => onApply((state) => setClipSpeed(state, clip.id, value))}
                  format={(value) => `${value.toFixed(2)}x`}
                />
                <div className="flex items-center justify-between">
                  <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                    Reverter clipe
                  </Label>
                  <Switch
                    checked={clip.reversed}
                    onCheckedChange={(value) => patch({ reversed: value })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                    Espelhar
                  </Label>
                  <Switch
                    checked={clip.transform.mirror}
                    onCheckedChange={(value) =>
                      patch({ transform: { ...clip.transform, mirror: value } })
                    }
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    size="sm"
                    variant={clip.locked ? "secondary" : "ghost"}
                    className="gap-1"
                    aria-pressed={clip.locked}
                    onClick={() => patch({ locked: !clip.locked })}
                  >
                    {clip.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                    {clip.locked ? "Travado" : "Travar"}
                  </Button>
                  <Button
                    size="sm"
                    variant={clip.hidden ? "secondary" : "ghost"}
                    className="gap-1"
                    aria-pressed={clip.hidden}
                    onClick={() => patch({ hidden: !clip.hidden })}
                  >
                    {clip.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    Ocultar
                  </Button>
                  <Button
                    size="sm"
                    variant={clip.muted ? "secondary" : "ghost"}
                    className="gap-1"
                    aria-pressed={clip.muted}
                    onClick={() => patch({ muted: !clip.muted })}
                  >
                    {clip.muted ? (
                      <VolumeX className="size-3.5" />
                    ) : (
                      <Volume2 className="size-3.5" />
                    )}
                    Silenciar
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Button size="sm" variant="ghost" className="gap-1" onClick={onCopyStyle}>
                    <Copy className="size-3.5" /> Copiar estilo
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1"
                    disabled={!hasStyleClipboard}
                    onClick={onPasteStyle}
                  >
                    <ClipboardPaste className="size-3.5" /> Colar estilo
                  </Button>
                </div>

                {clip.kind === "video" && clip.mediaId ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="w-full gap-1"
                    onClick={() => onApply((state) => detachAudio(state, clip.id))}
                  >
                    <Scissors className="size-3.5" /> Separar áudio do vídeo
                  </Button>
                ) : null}

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Field label="Repetir clipe" hint={`${repeatTimes}×`}>
                      <Input
                        type="number"
                        min={2}
                        max={20}
                        value={repeatTimes}
                        aria-label="Quantas vezes repetir o clipe"
                        onChange={(event) =>
                          setRepeatTimes(clamp(Number(event.target.value) || 2, 2, 20))
                        }
                        className="h-9"
                      />
                    </Field>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="gap-1"
                    onClick={() => onApply((state) => loopClip(state, clip.id, repeatTimes))}
                  >
                    <Repeat className="size-3.5" /> Repetir
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <SliderField
                    label="Escala"
                    value={clip.transform.scale}
                    min={0.2}
                    max={3}
                    step={0.02}
                    onChange={(value) => patch({ transform: { ...clip.transform, scale: value } })}
                    format={(value) => `${Math.round(value * 100)}%`}
                  />
                  <SliderField
                    label="Rotação"
                    value={clip.transform.rotate}
                    min={-180}
                    max={180}
                    step={1}
                    onChange={(value) => patch({ transform: { ...clip.transform, rotate: value } })}
                    format={(value) => `${Math.round(value)}°`}
                  />
                  <SliderField
                    label="Posição X"
                    value={clip.transform.x}
                    min={-60}
                    max={60}
                    step={1}
                    onChange={(value) => patch({ transform: { ...clip.transform, x: value } })}
                    format={(value) => `${Math.round(value)}%`}
                  />
                  <SliderField
                    label="Posição Y"
                    value={clip.transform.y}
                    min={-60}
                    max={60}
                    step={1}
                    onChange={(value) => patch({ transform: { ...clip.transform, y: value } })}
                    format={(value) => `${Math.round(value)}%`}
                  />
                  <SliderField
                    label="Opacidade"
                    value={clip.opacity}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(value) => patch({ opacity: value })}
                    format={(value) => `${Math.round(value * 100)}%`}
                  />
                  <SliderField
                    label="Cantos"
                    value={clip.rounded}
                    min={0}
                    max={60}
                    step={1}
                    onChange={(value) => patch({ rounded: value })}
                    format={(value) => `${Math.round(value)}%`}
                  />
                </div>

                {clip.kind === "video" || clip.kind === "audio" ? (
                  <div className="space-y-3 rounded-xl border border-border/70 bg-surface/60 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Volume2 className="size-3.5" /> Áudio do clipe
                    </div>
                    <SliderField
                      label="Volume"
                      value={clip.volume}
                      min={0}
                      max={1}
                      step={0.01}
                      onChange={(value) => patch({ volume: value })}
                      format={(value) => `${Math.round(value * 100)}%`}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <SliderField
                        label="Fade in"
                        value={clip.fadeIn}
                        min={0}
                        max={3}
                        step={0.1}
                        onChange={(value) => patch({ fadeIn: value })}
                        format={(value) => `${value.toFixed(1)}s`}
                      />
                      <SliderField
                        label="Fade out"
                        value={clip.fadeOut}
                        min={0}
                        max={3}
                        step={0.1}
                        onChange={(value) => patch({ fadeOut: value })}
                        format={(value) => `${value.toFixed(1)}s`}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-surface/50 p-4 text-sm text-muted-foreground">
                Selecione um clipe na timeline para ajustar posição, escala, velocidade e áudio. Sem
                seleção, use os botões acima para importar mídia ou criar texto.
              </p>
            )}
          </TabsContent>

          <TabsContent value="cor" className="mt-0 space-y-4">
            {clip ? (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  {FILTER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onApply((state) =>
                          updateClipFilter(state, clip.id, {
                            preset: preset.id,
                            intensity: clip.filter.intensity || 0.6,
                          }),
                        )
                      }
                      aria-pressed={clip.filter.preset === preset.id}
                      className={cn(
                        "relative overflow-hidden rounded-lg border p-0",
                        clip.filter.preset === preset.id
                          ? "border-primary ring-2 ring-primary/40"
                          : "border-border/80",
                      )}
                    >
                      <span
                        className="block h-10 w-full"
                        style={{
                          background: `linear-gradient(140deg, ${preset.swatch[0]}, ${preset.swatch[1]})`,
                        }}
                      />
                      <span className="block truncate px-1 py-1 text-[0.55rem] text-muted-foreground">
                        {preset.name}
                      </span>
                      {preset.premium ? (
                        <Lock className="absolute right-1 top-1 size-2.5 text-premium" />
                      ) : null}
                    </button>
                  ))}
                </div>
                <SliderField
                  label="Intensidade do filtro"
                  value={clip.filter.intensity}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={(value) =>
                    onApply((state) => updateClipFilter(state, clip.id, { intensity: value }))
                  }
                  format={(value) => `${Math.round(value * 100)}%`}
                />
                <div className="grid grid-cols-2 gap-3">
                  <SliderField
                    label="Brilho"
                    value={clip.filter.brightness}
                    min={0.5}
                    max={1.6}
                    step={0.01}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { brightness: value }))
                    }
                  />
                  <SliderField
                    label="Contraste"
                    value={clip.filter.contrast}
                    min={0.5}
                    max={1.8}
                    step={0.01}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { contrast: value }))
                    }
                  />
                  <SliderField
                    label="Saturação"
                    value={clip.filter.saturation}
                    min={0}
                    max={2}
                    step={0.01}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { saturation: value }))
                    }
                  />
                  <SliderField
                    label="Temperatura"
                    value={clip.filter.temperature}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { temperature: value }))
                    }
                  />
                  <SliderField
                    label="Grão"
                    value={clip.filter.grain}
                    min={0}
                    max={100}
                    step={1}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { grain: value }))
                    }
                  />
                  <SliderField
                    label="Vinheta"
                    value={clip.filter.vignette}
                    min={0}
                    max={100}
                    step={1}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { vignette: value }))
                    }
                  />
                  <SliderField
                    label="Desfoque"
                    value={clip.filter.blur}
                    min={0}
                    max={12}
                    step={0.5}
                    onChange={(value) =>
                      onApply((state) => updateClipFilter(state, clip.id, { blur: value }))
                    }
                    format={(value) => `${value.toFixed(1)}px`}
                  />
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setCopiedFilter(clip.filter)}>
                    Copiar cor
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!copiedFilter}
                    onClick={() =>
                      copiedFilter &&
                      onApply((state) => updateClipFilter(state, clip.id, copiedFilter))
                    }
                  >
                    Colar cor
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Selecione um clipe para aplicar cor.</p>
            )}
          </TabsContent>

          <TabsContent value="efeitos" className="mt-0 space-y-4">
            {clip ? (
              <>
                <Field label="Transição de entrada">
                  <Select
                    value={clip.transition}
                    onValueChange={(value) => patch({ transition: value as Clip["transition"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TRANSITIONS.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                          {item.premium ? " · premium" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <SliderField
                  label="Duração da transição"
                  value={clip.transitionDuration}
                  min={0.2}
                  max={2}
                  step={0.1}
                  onChange={(value) => patch({ transitionDuration: value })}
                  format={(value) => `${value.toFixed(1)}s`}
                />
                <Field label="Efeito">
                  <Select
                    value={clip.effect}
                    onValueChange={(value) => patch({ effect: value as Clip["effect"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EFFECTS.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Modo de mesclagem">
                  <Select
                    value={clip.blend}
                    onValueChange={(value) => patch({ blend: value as Clip["blend"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BLEND_MODES.map((mode) => (
                        <SelectItem key={mode.id} value={mode.id}>
                          {mode.name} · {mode.hint}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  A transição aparece no início do clipe e o efeito vale para toda a duração. O modo
                  de mesclagem mistura o clipe com o que está embaixo. Tudo é desenhado no mesmo
                  render da exportação.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Selecione um clipe para aplicar efeitos.
              </p>
            )}
          </TabsContent>

          <TabsContent value="forma" className="mt-0 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                Adicionar sobreposição
              </Label>
              <div className="grid grid-cols-3 gap-1.5">
                {SHAPES.map((shape) => (
                  <Button
                    key={shape.id}
                    size="sm"
                    variant="outline"
                    className="gap-1 text-[0.68rem]"
                    onClick={() => onAddShape(shape.id)}
                  >
                    {shape.name}
                    {shape.premium ? <Crown className="size-3 text-premium" /> : null}
                  </Button>
                ))}
              </div>
            </div>

            {clip?.kind === "shape" && clip.shape ? (
              <>
                <Field label="Forma">
                  <Select
                    value={clip.shape.kind}
                    onValueChange={(value) =>
                      patch({
                        shape: { ...clip.shape!, kind: value as ShapeKind },
                        label: `Forma · ${shapeById(value as ShapeKind).name}`,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SHAPES.map((shape) => (
                        <SelectItem key={shape.id} value={shape.id}>
                          {shape.name}
                          {shape.premium ? " · premium" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Cor">
                    <input
                      type="color"
                      aria-label="Cor da forma"
                      value={clip.shape.color}
                      onChange={(event) =>
                        patch({ shape: { ...clip.shape!, color: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                  <Field label="Segunda cor">
                    <input
                      type="color"
                      aria-label="Segunda cor da forma"
                      value={clip.shape.color2}
                      onChange={(event) =>
                        patch({ shape: { ...clip.shape!, color2: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                    Degradê entre as cores
                  </Label>
                  <Switch
                    checked={clip.shape.gradient}
                    onCheckedChange={(value) =>
                      patch({ shape: { ...clip.shape!, gradient: value } })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Contorno">
                    <input
                      type="color"
                      aria-label="Cor do contorno da forma"
                      value={clip.shape.stroke}
                      onChange={(event) =>
                        patch({ shape: { ...clip.shape!, stroke: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                  <SliderField
                    label="Espessura"
                    value={clip.shape.strokeWidth}
                    min={0}
                    max={24}
                    step={1}
                    onChange={(value) => patch({ shape: { ...clip.shape!, strokeWidth: value } })}
                    format={(value) => `${Math.round(value)}`}
                  />
                </div>
                <p className="rounded-lg border border-border/70 bg-surface/60 p-2 text-[0.7rem] leading-relaxed text-muted-foreground">
                  A forma fica numa trilha própria (“Formas”), acima do vídeo. Escala, rotação,
                  opacidade e cantos vêm da aba Clipe; o modo de mesclagem, da aba Efeito.
                </p>
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-surface/50 p-4 text-sm text-muted-foreground">
                Adicione uma forma para criar faixas, degradês e molduras sobre o vídeo. Selecione
                um clipe de forma na timeline para trocar cor, contorno e degradê.
              </p>
            )}
          </TabsContent>

          <TabsContent value="texto" className="mt-0 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" className="gap-1" onClick={onAddText}>
                <Plus className="size-3.5" /> Texto
              </Button>
              <Button size="sm" variant="ghost" className="gap-1" onClick={onAddCaption}>
                <Sparkles className="size-3.5" /> Legenda
              </Button>
              <Select
                value={subtitleFormat}
                onValueChange={(value) => setSubtitleFormat(value as "srt" | "vtt" | "txt")}
              >
                <SelectTrigger
                  className="h-8 w-[74px] font-mono text-[0.65rem]"
                  aria-label="Formato das legendas"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="srt">SRT</SelectItem>
                  <SelectItem value="vtt">VTT</SelectItem>
                  <SelectItem value="txt">TXT</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1"
                onClick={() => onExportSubtitles(subtitleFormat)}
              >
                <FileDown className="size-3.5" /> Exportar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1"
                onClick={() => subtitleInput.current?.click()}
              >
                <FileUp className="size-3.5" /> Importar
              </Button>
              <input
                ref={subtitleInput}
                type="file"
                accept=".srt,.vtt,.txt,text/plain"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onImportSubtitles(file);
                  event.target.value = "";
                }}
              />
            </div>

            {clip?.kind === "text" && clip.text ? (
              <>
                <Field label="Conteúdo">
                  <Textarea
                    value={clip.text.content}
                    rows={3}
                    onChange={(event) =>
                      patch({
                        text: { ...clip.text!, content: event.target.value },
                        label: event.target.value.slice(0, 22),
                      })
                    }
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Fonte">
                    <Select
                      value={clip.text.font}
                      onValueChange={(value) => patch({ text: { ...clip.text!, font: value } })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FONTS.map((font) => (
                          <SelectItem key={font.id} value={font.id}>
                            {font.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Animação">
                    <Select
                      value={clip.text.animation}
                      onValueChange={(value) =>
                        patch({
                          text: {
                            ...clip.text!,
                            animation: value as NonNullable<Clip["text"]>["animation"],
                          },
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhuma</SelectItem>
                        <SelectItem value="typewriter">Máquina de escrever</SelectItem>
                        <SelectItem value="pop">Pop</SelectItem>
                        <SelectItem value="karaoke">Karaokê</SelectItem>
                        <SelectItem value="neon">Neon</SelectItem>
                        <SelectItem value="glitch">Glitch</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <SliderField
                  label="Tamanho"
                  value={clip.text.size}
                  min={2}
                  max={16}
                  step={0.1}
                  onChange={(value) => patch({ text: { ...clip.text!, size: value } })}
                  format={(value) => `${value.toFixed(1)}%`}
                />
                <SliderField
                  label="Contorno"
                  value={clip.text.strokeWidth}
                  min={0}
                  max={10}
                  step={0.5}
                  onChange={(value) => patch({ text: { ...clip.text!, strokeWidth: value } })}
                  format={(value) => `${value.toFixed(1)}`}
                />
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Cor">
                    <input
                      type="color"
                      aria-label="Cor do texto"
                      value={clip.text.color}
                      onChange={(event) =>
                        patch({ text: { ...clip.text!, color: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                  <Field label="Contorno">
                    <input
                      type="color"
                      aria-label="Cor do contorno"
                      value={clip.text.stroke}
                      onChange={(event) =>
                        patch({ text: { ...clip.text!, stroke: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                  <Field label="Fundo">
                    <input
                      type="color"
                      aria-label="Cor do fundo do texto"
                      value={clip.text.background || "#100d0a"}
                      onChange={(event) =>
                        patch({ text: { ...clip.text!, background: event.target.value } })
                      }
                      className="h-9 w-full rounded-md border border-input bg-transparent"
                    />
                  </Field>
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                    Fundo atrás do texto
                  </Label>
                  <Switch
                    checked={clip.text.background.length > 0}
                    onCheckedChange={(value) =>
                      patch({ text: { ...clip.text!, background: value ? "#100d0a" : "" } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                    Estilos prontos
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {CAPTION_STYLES.map((style) => (
                      <Button
                        key={style.id}
                        size="sm"
                        variant="outline"
                        className="gap-1 text-[0.7rem]"
                        onClick={() =>
                          patch({
                            text: style.apply(clip.text!),
                            premium: clip.premium || style.premium,
                          })
                        }
                      >
                        {style.name}
                        {style.premium ? <Crown className="size-3 text-premium" /> : null}
                      </Button>
                    ))}
                  </div>
                </div>
                <p className="rounded-lg border border-border/70 bg-surface/60 p-2 text-[0.7rem] leading-relaxed text-muted-foreground">
                  Zona segura: mantenha textos entre 12% do topo e 18% da base para não ficarem sob
                  os botões das redes.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Selecione um clipe de texto na timeline (ou crie um) para editar conteúdo, fonte e
                animação.
              </p>
            )}
          </TabsContent>

          <TabsContent value="audio" className="mt-0 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" className="gap-1" onClick={onAddMusic}>
                <Music2 className="size-3.5" /> Trilha sintetizada
              </Button>
              <Button size="sm" variant="ghost" className="gap-1" onClick={onDetectSilence}>
                <Wand2 className="size-3.5" /> Detectar silêncio
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              A trilha sintetizada é gerada no navegador (sem download) e entra na trilha de áudio.
              A detecção de silêncio analisa a forma de onda do clipe selecionado e propõe cortes
              reversíveis.
            </p>
            <div className="space-y-2">
              {project.tracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface/50 px-3 py-2"
                >
                  <span className="truncate text-xs text-foreground">{track.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[0.6rem] text-muted-foreground">
                      {track.clips.length} clipes
                    </span>
                    <Switch
                      checked={!track.muted}
                      aria-label={`Som da trilha ${track.name}`}
                      onCheckedChange={(value) =>
                        onApply((state) => ({
                          ...state,
                          tracks: state.tracks.map((item) =>
                            item.id === track.id ? { ...item, muted: !value } : item,
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>

            {clip && (clip.kind === "video" || clip.kind === "audio") ? (
              <div className="space-y-2 rounded-xl border border-border/70 bg-surface/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Curva de volume (keyframes)</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="gap-1"
                    title="Adicionar um ponto de volume na cabeça de reprodução"
                    onClick={() =>
                      onApply(
                        (state) =>
                          setVolumeKey(
                            state,
                            clip.id,
                            clamp(time - clip.start, 0, clip.duration),
                            clipGainAt(clip, time),
                          ),
                        "Adicionar ponto de volume",
                      )
                    }
                  >
                    <Plus className="size-3" /> Na cabeça
                  </Button>
                </div>
                {clip.volumeKeys.length === 0 ? (
                  <p className="text-[0.7rem] leading-relaxed text-muted-foreground">
                    Sem pontos, o volume do clipe vale do início ao fim. Cada ponto tem um valor e
                    uma curva até o próximo.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {clip.volumeKeys.map((key) => (
                      <li key={key.id} className="flex items-center gap-1.5">
                        <span className="w-9 shrink-0 font-mono text-[0.6rem] text-muted-foreground">
                          {key.time.toFixed(1)}s
                        </span>
                        <div className="min-w-0 flex-1">
                          <Slider
                            value={[key.value]}
                            min={0}
                            max={1}
                            step={0.01}
                            aria-label={`Volume do ponto em ${key.time.toFixed(1)}s`}
                            onValueChange={(next) => {
                              const first = next[0];
                              if (typeof first !== "number") return;
                              onApply(
                                (state) => setVolumeKey(state, clip.id, key.time, first, key.curve),
                                "Ajustar ponto de volume",
                              );
                            }}
                          />
                        </div>
                        <Select
                          value={key.curve}
                          onValueChange={(value) =>
                            onApply(
                              (state) =>
                                setVolumeKey(
                                  state,
                                  clip.id,
                                  key.time,
                                  key.value,
                                  value as typeof key.curve,
                                ),
                              "Mudar curva de volume",
                            )
                          }
                        >
                          <SelectTrigger
                            className="h-7 w-[92px] font-mono text-[0.6rem]"
                            aria-label={`Curva do ponto em ${key.time.toFixed(1)}s`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {VOLUME_CURVES.map((curve) => (
                              <SelectItem key={curve.id} value={curve.id}>
                                {curve.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          aria-label={`Remover ponto de volume em ${key.time.toFixed(1)}s`}
                          onClick={() =>
                            onApply(
                              (state) => removeVolumeKey(state, clip.id, key.id),
                              "Remover ponto de volume",
                            )
                          }
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="projeto" className="mt-0 space-y-4">
            <Field label="Nome do projeto">
              <Input
                value={project.name}
                onChange={(event) => onApply((state) => ({ ...state, name: event.target.value }))}
              />
            </Field>
            <Field label="Proporção">
              <div className="grid grid-cols-5 gap-1">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    aria-pressed={project.aspect === ratio}
                    onClick={() => onApply((state) => ({ ...state, aspect: ratio }))}
                    className={cn(
                      "rounded-md border px-1 py-1.5 font-mono text-[0.6rem]",
                      project.aspect === ratio
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Qualidade da prévia">
              <Select
                value={project.previewQuality}
                onValueChange={(value) =>
                  onApply((state) => ({
                    ...state,
                    previewQuality: value as Project["previewQuality"],
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Automática</SelectItem>
                  <SelectItem value="alta">Alta (1080p)</SelectItem>
                  <SelectItem value="baixa">Baixa (540p)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cor de fundo">
              <input
                type="color"
                aria-label="Cor de fundo do projeto"
                value={project.background}
                onChange={(event) =>
                  onApply((state) => ({ ...state, background: event.target.value }))
                }
                className="h-9 w-full rounded-md border border-input bg-transparent"
              />
            </Field>
            <Field label="Perfil do aparelho">
              <div className="space-y-1 rounded-xl border border-border/70 bg-surface/60 p-3 text-xs leading-relaxed text-muted-foreground">
                <p className="text-foreground">
                  {device
                    ? `${TIER_LABEL[device.tier]} · ${device.reason}`
                    : "Detectando aparelho…"}
                </p>
                <p>
                  {device
                    ? `Conexão ${device.connection}${device.touch ? " · toque" : ""}${
                        device.reducedMotion ? " · reduzir movimento" : ""
                      }`
                    : "A prévia usa 720p até a detecção terminar."}
                </p>
                <p>
                  Qualidade efetiva:{" "}
                  {qualityLabel(project.previewQuality, device?.tier ?? "padrao")}
                </p>
              </div>
            </Field>
            <div className="space-y-2 rounded-xl border border-border/70 bg-surface/60 p-3 text-xs text-muted-foreground">
              <p>
                Salvamento automático ativo: cada comando é gravado no navegador. Mídia fica no
                IndexedDB do dispositivo.
              </p>
              <p>Nada é enviado para servidores — o processamento é todo local.</p>
            </div>
            <Button className="w-full" onClick={onOpenExport}>
              Exportar vídeo
            </Button>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
