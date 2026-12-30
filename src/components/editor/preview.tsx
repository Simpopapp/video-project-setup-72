import { useEffect, useRef } from "react";

import { previewHeight, type DeviceProfile } from "@/lib/editor/device";
import { getImage, getVideo } from "@/lib/editor/media";
import { aspectSize } from "@/lib/editor/presets";
import { drawFrame } from "@/lib/editor/render";
import { drawSafeZoneGuides, safeZoneById, type SafeZoneId } from "@/lib/editor/safe-zones";
import { syncMedia } from "@/lib/editor/sync";
import type { Project } from "@/lib/editor/types";

export function Preview({
  project,
  time,
  playing,
  mediaVersion,
  device,
  previewRate = 1,
  onlyAudio = false,
  safeZone = null,
}: {
  project: Project;
  time: number;
  playing: boolean;
  mediaVersion: number;
  device: DeviceProfile | null;
  previewRate?: number;
  onlyAudio?: boolean;
  safeZone?: SafeZoneId | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const height = previewHeight(project.previewQuality, device?.tier ?? "padrao");
  const size = aspectSize(project.aspect, height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    syncMedia(project, time, playing, previewRate);
    drawFrame(ctx, project, time, { getVideo, getImage }, { onlyAudio });
    const zone = safeZoneById(safeZone);
    if (zone) drawSafeZoneGuides(ctx, zone, size.width, size.height);
  }, [
    project,
    time,
    playing,
    mediaVersion,
    size.width,
    size.height,
    previewRate,
    onlyAudio,
    safeZone,
  ]);

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black/50 p-3 sm:p-4">
      <canvas
        ref={canvasRef}
        width={size.width}
        height={size.height}
        aria-label="Prévia do projeto"
        className="max-h-full max-w-full rounded-lg border border-border/80 bg-black object-contain shadow-2xl shadow-black/50"
      />
      {onlyAudio ? (
        <span className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-primary/50 bg-background/85 px-2 py-0.5 font-mono text-[0.6rem] text-primary">
          Só áudio
        </span>
      ) : null}
    </div>
  );
}
