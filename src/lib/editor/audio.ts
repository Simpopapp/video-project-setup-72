import { clamp } from "./time";
import type { Clip, VolumeCurve, VolumeKey } from "./types";

export const VOLUME_CURVES: { id: VolumeCurve; name: string }[] = [
  { id: "linear", name: "Linear" },
  { id: "ease-in", name: "Acelerar" },
  { id: "ease-out", name: "Desacelerar" },
  { id: "hold", name: "Segurar" },
];

/** Curva aplicada ao trecho entre dois pontos de volume. */
export function curveProgress(curve: VolumeCurve, progress: number): number {
  const value = clamp(progress, 0, 1);
  if (curve === "hold") return 0;
  if (curve === "ease-in") return value * value;
  if (curve === "ease-out") return 1 - (1 - value) * (1 - value);
  return value;
}

export function sortVolumeKeys(keys: VolumeKey[]): VolumeKey[] {
  return [...keys].sort((a, b) => a.time - b.time);
}

function keysGainAt(keys: VolumeKey[], local: number): number | null {
  if (keys.length === 0) return null;
  if (keys.length === 1) return keys[0]!.value;
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  if (local <= first.time) return first.value;
  if (local >= last.time) return last.value;
  for (let index = 0; index < keys.length - 1; index += 1) {
    const from = keys[index]!;
    const to = keys[index + 1]!;
    if (local >= from.time && local <= to.time) {
      const span = to.time - from.time;
      const progress = span <= 0 ? 1 : (local - from.time) / span;
      return from.value + (to.value - from.value) * curveProgress(from.curve, progress);
    }
  }
  return last.value;
}

/**
 * Ganho do clipe no instante `time` (absoluto na timeline).
 * Com pontos de volume o ganho vem da curva; sem eles, do volume do clipe.
 * Os fades de entrada e saída continuam multiplicando por cima.
 */
export function clipGainAt(clip: Clip, time: number): number {
  const local = clamp(time - clip.start, 0, clip.duration);
  const keys = sortVolumeKeys(clip.volumeKeys ?? []);
  let gain = keysGainAt(keys, local) ?? clip.volume;
  if (clip.fadeIn > 0 && time < clip.start + clip.fadeIn) {
    gain *= clamp((time - clip.start) / clip.fadeIn, 0, 1);
  }
  if (clip.fadeOut > 0) {
    const tail = clip.start + clip.duration - time;
    if (tail < clip.fadeOut) gain *= clamp(tail / clip.fadeOut, 0, 1);
  }
  return clamp(gain, 0, 1);
}
