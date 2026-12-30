import type { PreviewQuality } from "./types";

export type DeviceTier = "leve" | "padrao" | "alto";

export interface DeviceSignals {
  cores: number;
  memory: number;
  connection: string;
  saveData: boolean;
  reducedMotion: boolean;
  touch: boolean;
  screenWidth: number;
}

export interface DeviceProfile extends DeviceSignals {
  tier: DeviceTier;
  reason: string;
}

export const TIER_LABEL: Record<DeviceTier, string> = {
  leve: "Leve",
  padrao: "Padrão",
  alto: "Alto",
};

const NEUTRAL_SIGNALS: DeviceSignals = {
  cores: 4,
  memory: 4,
  connection: "desconhecida",
  saveData: false,
  reducedMotion: false,
  touch: false,
  screenWidth: 0,
};

/**
 * Modo leve automático: aparelhos fracos, conexão lenta ou economia de dados
 * caem para prévia 480p; aparelhos fortes sobem para 1080p.
 */
export function classifyDevice(signals: Partial<DeviceSignals>): {
  tier: DeviceTier;
  reason: string;
} {
  const cores = signals.cores ?? NEUTRAL_SIGNALS.cores;
  const memory = signals.memory ?? NEUTRAL_SIGNALS.memory;
  const connection = signals.connection ?? NEUTRAL_SIGNALS.connection;
  const specs = `${cores} núcleos · ${memory} GB`;

  if (signals.saveData) return { tier: "leve", reason: "economia de dados ligada" };
  if (connection === "slow-2g" || connection === "2g") {
    return { tier: "leve", reason: `conexão ${connection}` };
  }
  if (cores <= 2 || memory <= 2) return { tier: "leve", reason: specs };
  if (cores >= 8 && memory >= 8) return { tier: "alto", reason: specs };
  return { tier: "padrao", reason: specs };
}

interface NetworkInformationLike {
  effectiveType?: string;
  saveData?: boolean;
}

export function detectDeviceProfile(): DeviceProfile {
  if (typeof navigator === "undefined") {
    return { ...NEUTRAL_SIGNALS, ...classifyDevice(NEUTRAL_SIGNALS) };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: NetworkInformationLike;
  };
  const signals: DeviceSignals = {
    cores: nav.hardwareConcurrency || NEUTRAL_SIGNALS.cores,
    memory: nav.deviceMemory ?? NEUTRAL_SIGNALS.memory,
    connection: nav.connection?.effectiveType ?? NEUTRAL_SIGNALS.connection,
    saveData: nav.connection?.saveData ?? false,
    reducedMotion:
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false,
    touch: nav.maxTouchPoints > 0,
    screenWidth: typeof window === "undefined" ? 0 : window.innerWidth,
  };
  return { ...signals, ...classifyDevice(signals) };
}

/** Altura da prévia: manual quando escolhida, automática pelo perfil do aparelho. */
export function previewHeight(quality: PreviewQuality, tier: DeviceTier): number {
  if (quality === "baixa") return 480;
  if (quality === "alta") return 1080;
  return tier === "alto" ? 1080 : tier === "leve" ? 480 : 720;
}

export function qualityLabel(quality: PreviewQuality, tier: DeviceTier): string {
  if (quality === "baixa") return "Baixa (540p) escolhida à mão";
  if (quality === "alta") return "Alta (1080p) escolhida à mão";
  return `${previewHeight("auto", tier)}p automático pelo perfil ${TIER_LABEL[tier].toLowerCase()}`;
}
