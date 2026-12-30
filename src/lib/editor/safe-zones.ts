import type { AspectRatio } from "./types";

export type SafeZoneId = "tiktok" | "reels" | "shorts" | "youtube" | "whatsapp" | "x" | "linkedin";

export interface SafeZone {
  id: SafeZoneId;
  name: string;
  aspect: AspectRatio;
  /** Frações da tela cobertas pela interface da rede (0–1). */
  top: number;
  bottom: number;
  left: number;
  right: number;
  hint: string;
}

/**
 * Guias de zona segura: mostram onde botões, legendas e textos da rede cobrem a
 * tela. São desenhadas como sobreposição de interface, nunca no canvas — por isso
 * não entram no arquivo exportado.
 */
export const SAFE_ZONES: SafeZone[] = [
  {
    id: "tiktok",
    name: "TikTok",
    aspect: "9:16",
    top: 0.1,
    bottom: 0.22,
    left: 0.02,
    right: 0.16,
    hint: "Perfil no topo, legenda e áudio embaixo, botões à direita",
  },
  {
    id: "reels",
    name: "Reels",
    aspect: "9:16",
    top: 0.12,
    bottom: 0.2,
    left: 0.02,
    right: 0.14,
    hint: "Texto da legenda no centro, botões à direita",
  },
  {
    id: "shorts",
    name: "Shorts",
    aspect: "9:16",
    top: 0.1,
    bottom: 0.18,
    left: 0.02,
    right: 0.1,
    hint: "Título no topo, ações à direita",
  },
  {
    id: "youtube",
    name: "YouTube",
    aspect: "16:9",
    top: 0.02,
    bottom: 0.14,
    left: 0.02,
    right: 0.02,
    hint: "Barra de progresso e controles embaixo",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Status",
    aspect: "9:16",
    top: 0.12,
    bottom: 0.16,
    left: 0.02,
    right: 0.02,
    hint: "Cabeçalho e resposta rápida",
  },
  {
    id: "x",
    name: "X",
    aspect: "16:9",
    top: 0.02,
    bottom: 0.14,
    left: 0.02,
    right: 0.02,
    hint: "Controles do player embaixo",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    aspect: "16:9",
    top: 0.02,
    bottom: 0.12,
    left: 0.02,
    right: 0.02,
    hint: "Controles do player embaixo",
  },
];

export function safeZoneById(id: SafeZoneId | null | undefined): SafeZone | null {
  if (!id) return null;
  return SAFE_ZONES.find((zone) => zone.id === id) ?? null;
}

export function safeZoneForAspect(aspect: AspectRatio): SafeZone[] {
  return SAFE_ZONES.filter((zone) => zone.aspect === aspect);
}

/**
 * Desenha as guias no canvas da prévia. A exportação usa um canvas próprio e
 * nunca chama esta função, então as guias ficam fora do arquivo final.
 */
export function drawSafeZoneGuides(
  ctx: CanvasRenderingContext2D,
  zone: SafeZone,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.fillStyle = "rgba(13, 11, 10, 0.42)";
  const bands: { x: number; y: number; w: number; h: number }[] = [
    { x: 0, y: 0, w: width, h: height * zone.top },
    { x: 0, y: height * (1 - zone.bottom), w: width, h: height * zone.bottom },
    { x: 0, y: 0, w: width * zone.left, h: height },
    { x: width * (1 - zone.right), y: 0, w: width * zone.right, h: height },
  ];
  for (const band of bands) {
    if (band.w <= 0 || band.h <= 0) continue;
    ctx.fillRect(band.x, band.y, band.w, band.h);
  }
  ctx.strokeStyle = "rgba(242, 169, 75, 0.85)";
  ctx.lineWidth = Math.max(1, height / 720);
  ctx.setLineDash([height / 90, height / 160]);
  ctx.strokeRect(
    ctx.lineWidth / 2,
    ctx.lineWidth / 2,
    width - ctx.lineWidth,
    height - ctx.lineWidth,
  );
  for (const band of bands) {
    if (band.w <= 0 || band.h <= 0) continue;
    ctx.strokeRect(band.x, band.y, band.w, band.h);
  }
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(242, 169, 75, 0.95)";
  ctx.font = `${Math.max(11, Math.round(height / 46))}px ui-monospace, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(`${zone.name} · zona segura`, height / 60, height - height / 60);
  ctx.restore();
}
