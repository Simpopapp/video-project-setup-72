import { Crown, Download, Film, ImageDown, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { SafeZoneGuides } from "@/components/editor/safe-zone-guides";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  downloadBlob,
  estimateBytes,
  exportFrameBlob,
  exportVideo,
  pickMimeType,
  type FrameFormat,
} from "@/lib/editor/export";
import { premiumItems, projectDuration } from "@/lib/editor/project";
import { EXPORT_PRESETS, exportSize } from "@/lib/editor/presets";
import { safeZoneById, safeZoneForAspect, type SafeZoneId } from "@/lib/editor/safe-zones";
import { bytesLabel, formatDuration } from "@/lib/editor/time";
import type { Project } from "@/lib/editor/types";

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "fotograma"
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  project,
  time,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  time: number;
  onApply: (updater: (project: Project) => Project) => void;
}) {
  const [presetId, setPresetId] = useState("reels");
  const [fps, setFps] = useState(30);
  const [fromPlayhead, setFromPlayhead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [frameFormat, setFrameFormat] = useState<FrameFormat>("png");
  const [zoneId, setZoneId] = useState<SafeZoneId | null>(null);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);
  const cancelRef = useRef(false);

  const preset = EXPORT_PRESETS.find((item) => item.id === presetId) ?? EXPORT_PRESETS[0]!;
  const duration = projectDuration(project);
  const from = fromPlayhead ? Math.min(time, Math.max(0, duration - 0.2)) : 0;
  const segment = Math.max(0.2, duration - from);
  const premium = premiumItems(project);
  const codec = pickMimeType();
  const size = exportSize(project.aspect, preset.height);
  const estimate = estimateBytes(size.width, size.height, fps, segment);

  useEffect(() => {
    return () => {
      if (result) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    void exportFrameBlob(project, time, 720).then((blob) => {
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      setFrameUrl(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, time, project]);

  useEffect(() => {
    if (!open) {
      setFrameUrl(null);
      setZoneId(null);
    }
  }, [open]);

  useEffect(() => {
    if (preset.premium && preset.id !== "reels") {
      setFps(preset.fps);
    }
  }, [preset.id, preset.premium, preset.fps]);

  const start = async () => {
    if (busy) return;
    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      try {
        const { quota = 0, usage = 0 } = await navigator.storage.estimate();
        if (quota > 0 && quota - usage < estimate * 1.2) {
          toast.warning("O espaço livre pode não bastar", {
            description: `A exportação deve ocupar ~${bytesLabel(estimate)}. Libere espaço se o download falhar.`,
          });
        }
      } catch {
        // estimativa de armazenamento indisponível neste navegador
      }
    }
    cancelRef.current = false;
    setBusy(true);
    setProgress(0);
    try {
      const output = await exportVideo({
        project,
        height: preset.height,
        fps,
        from,
        to: from + segment,
        onProgress: (value) => setProgress(value),
        shouldCancel: () => cancelRef.current,
      });
      if (cancelRef.current) {
        toast("Exportação cancelada");
        return;
      }
      const name = `${slugify(project.name)}.${output.extension}`;
      downloadBlob(output.blob, name);
      setResult({ url: URL.createObjectURL(output.blob), name, size: output.blob.size });
      toast.success("Exportação concluída", {
        description: `${name} · ${bytesLabel(output.blob.size)}`,
      });
    } catch (error) {
      console.error(error);
      toast.error("Não foi possível exportar", {
        description: "Tente uma resolução menor ou outro navegador.",
      });
    } finally {
      setBusy(false);
    }
  };

  const exportFrame = async () => {
    const blob = await exportFrameBlob(project, time, preset.height, frameFormat);
    if (!blob) {
      toast.error("Não foi possível capturar o quadro");
      return;
    }
    downloadBlob(blob, `${slugify(project.name)}-quadro.${frameFormat === "jpeg" ? "jpg" : "png"}`);
    toast.success(`Quadro exportado em ${frameFormat === "jpeg" ? "JPG" : "PNG"}`);
  };

  const exportCover = async () => {
    const coverTime = project.coverTime ?? 0;
    const blob = await exportFrameBlob(project, coverTime, preset.height, frameFormat);
    if (!blob) {
      toast.error("Não foi possível capturar a capa");
      return;
    }
    downloadBlob(blob, `${slugify(project.name)}-capa.${frameFormat === "jpeg" ? "jpg" : "png"}`);
    toast.success(`Capa exportada (${formatDuration(coverTime)})`);
  };

  const zones = safeZoneForAspect(project.aspect);
  const activeZone = safeZoneById(zoneId);
  const remaining = busy ? Math.max(0, segment * (1 - progress)) : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busy) return;
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Exportar</DialogTitle>
          <DialogDescription>
            A gravação acontece em tempo real, desenhando a mesma prévia que você vê. Nada é enviado
            para servidores.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
              Preset
            </Label>
            <Select value={presetId} onValueChange={setPresetId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPORT_PRESETS.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name} · {item.height}p{item.premium ? " · premium" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                Quadros por segundo
              </Label>
              <Select value={String(fps)} onValueChange={(value) => setFps(Number(value))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="24">24 fps</SelectItem>
                  <SelectItem value="30">30 fps</SelectItem>
                  <SelectItem value="60">60 fps · premium</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                Arquivo
              </Label>
              <div className="flex h-9 items-center rounded-md border border-input px-3 font-mono text-xs text-muted-foreground">
                {codec.extension.toUpperCase()} · {codec.mimeType.split(";")[0] ?? "auto"}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/70 bg-surface/60 px-3 py-2">
            <div>
              <p className="text-xs text-foreground">Começar no playhead</p>
              <p className="font-mono text-[0.65rem] text-muted-foreground">
                {formatDuration(from)} → {formatDuration(from + segment)}
              </p>
            </div>
            <Switch
              checked={fromPlayhead}
              onCheckedChange={setFromPlayhead}
              aria-label="Começar no playhead"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-surface/60 p-3 text-center">
            <div>
              <p className="eyebrow">Duração</p>
              <p className="mt-1 text-sm text-foreground">{formatDuration(segment)}</p>
            </div>
            <div>
              <p className="eyebrow">Tamanho</p>
              <p className="mt-1 text-sm text-foreground">~{bytesLabel(estimate)}</p>
            </div>
            <div>
              <p className="eyebrow">Saída</p>
              <p className="mt-1 text-sm text-foreground">
                {size.width}×{size.height} · {fps}
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border/70 bg-surface/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs text-foreground">
                <ShieldCheck className="size-3.5" /> Zona segura
              </p>
              <Select
                value={zoneId ?? "off"}
                onValueChange={(value) => setZoneId(value === "off" ? null : (value as SafeZoneId))}
              >
                <SelectTrigger
                  className="h-8 w-[150px] font-mono text-[0.65rem]"
                  aria-label="Guia de zona segura"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Desligado</SelectItem>
                  {zones.map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {frameUrl ? (
              <div className="relative overflow-hidden rounded-md border border-border/70">
                <img src={frameUrl} alt="Quadro atual do projeto" className="w-full" />
                <SafeZoneGuides zoneId={zoneId} />
              </div>
            ) : (
              <p className="text-[0.7rem] text-muted-foreground">Prévia do quadro…</p>
            )}
            <p className="text-[0.7rem] text-muted-foreground">
              {activeZone
                ? `${activeZone.hint}. As guias nunca entram no arquivo.`
                : "Escolha a rede para ver onde botões e legendas cobrem a tela."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={frameFormat}
              onValueChange={(value) => setFrameFormat(value as FrameFormat)}
            >
              <SelectTrigger
                className="h-8 w-[110px] font-mono text-[0.65rem]"
                aria-label="Formato do quadro"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="png">PNG</SelectItem>
                <SelectItem value="jpeg">JPG</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="ghost"
              className="gap-1"
              onClick={exportCover}
              disabled={busy}
            >
              <ImageDown className="size-3.5" /> Exportar capa
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onApply((state) => ({ ...state, coverTime: time }))}
              disabled={busy}
            >
              Capa no playhead
            </Button>
            <span className="ml-auto font-mono text-[0.65rem] text-muted-foreground">
              capa: {formatDuration(project.coverTime ?? 0)}
            </span>
          </div>

          {premium.length > 0 ? (
            <div className="rounded-lg border border-premium/40 bg-premium/10 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-premium">
                <Crown className="size-3.5" /> Itens com selo neste projeto
              </p>
              <ul className="mt-1.5 space-y-1">
                {premium.map((item) => (
                  <li key={item} className="text-[0.7rem] text-muted-foreground">
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[0.7rem] text-muted-foreground">
                Neste remix não há cobrança: o selo é informativo e nada bloqueia a exportação.
              </p>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-surface/60 p-3 text-[0.7rem] text-muted-foreground">
              <Film className="size-3.5" /> Nenhum item com selo. A exportação sai limpa, sem marca
              d'água.
            </p>
          )}

          {busy ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="size-3.5 animate-spin" /> Gravando em tempo real…
                </span>
                <span className="font-mono">
                  {Math.round(progress * 100)}% · ~{formatDuration(remaining)} restante
                </span>
              </div>
              <Progress value={progress * 100} />
              <p className="text-[0.7rem] text-muted-foreground">
                Mantenha esta aba aberta. Você pode cancelar a qualquer momento.
              </p>
            </div>
          ) : null}

          {result && !busy ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{result.name}</p>
                <p className="font-mono text-[0.65rem] text-muted-foreground">
                  {bytesLabel(result.size)}
                </p>
              </div>
              <Button size="sm" variant="secondary" asChild>
                <a href={result.url} download={result.name} className="gap-1">
                  <Download className="size-3.5" /> Baixar
                </a>
              </Button>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <Button variant="ghost" size="sm" className="gap-1" onClick={exportFrame} disabled={busy}>
            <ImageDown className="size-3.5" /> Exportar quadro
          </Button>
          <div className="flex gap-2">
            {busy ? (
              <Button
                variant="outline"
                onClick={() => {
                  cancelRef.current = true;
                }}
              >
                Cancelar
              </Button>
            ) : (
              <Button onClick={start} className="gap-1.5">
                <Download className="size-4" />
                Exportar {formatDuration(segment)}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
