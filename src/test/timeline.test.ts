import { describe, expect, it } from "vitest";

import { clipGainAt, curveProgress } from "@/lib/editor/audio";
import {
  addClip,
  addMarker,
  addTrack,
  createClip,
  createProject,
  ensureClipFlags,
  ensureTracks,
  moveClipToTrack,
  moveTrack,
  nudgeTrim,
  removeMarker,
  removeVolumeKey,
  setVolumeKey,
  splitAtPoints,
  trimToPlayhead,
  updateClip,
} from "@/lib/editor/project";

function scene() {
  const project = createProject("Timeline");
  const videoTrack = project.tracks[0]!;
  const first = createClip({ kind: "video", start: 0, duration: 4, label: "A" });
  const second = createClip({ kind: "video", start: 4, duration: 4, label: "B" });
  const withClips = addClip(addClip(project, videoTrack.id, first), videoTrack.id, second);
  return { project: withClips, videoTrackId: videoTrack.id, first, second };
}

describe("ordem das camadas (A01)", () => {
  it("sobe e desce a trilha no array, que é a ordem de desenho", () => {
    const project = createProject("Camadas");
    const [principal, texto, audio] = project.tracks;
    const raised = moveTrack(project, texto!.id, -1);
    expect(raised.tracks[0]!.id).toBe(texto!.id);
    expect(raised.tracks[1]!.id).toBe(principal!.id);
    expect(raised.tracks[2]!.id).toBe(audio!.id);
    const back = moveTrack(raised, texto!.id, 1);
    expect(back.tracks.map((track) => track.id)).toEqual(project.tracks.map((track) => track.id));
  });

  it("ignora movimentos para fora da lista", () => {
    const project = createProject("Camadas");
    expect(moveTrack(project, project.tracks[0]!.id, -1)).toBe(project);
    expect(moveTrack(project, project.tracks[project.tracks.length - 1]!.id, 1)).toBe(project);
  });
});

describe("aparo na cabeça e por quadro (A07)", () => {
  it("apara o início até a cabeça de reprodução", () => {
    const { project, first } = scene();
    const trimmed = trimToPlayhead(project, first.id, "start", 1);
    const clip = trimmed.tracks[0]!.clips.find((item) => item.id === first.id)!;
    expect(clip.start).toBeCloseTo(1, 5);
    expect(clip.duration).toBeCloseTo(3, 5);
    expect(clip.inPoint).toBeCloseTo(1, 5);
  });

  it("apara o fim sem passar da mídia disponível", () => {
    const { project, first } = scene();
    const withMedia = updateClip(project, first.id, { mediaDuration: 5 });
    const long = trimToPlayhead(withMedia, first.id, "end", 30);
    const clip = long.tracks[0]!.clips.find((item) => item.id === first.id)!;
    expect(clip.start + clip.duration).toBeCloseTo(5, 5);
  });

  it("anda um quadro por vez e arredonda para a grade de quadros", () => {
    const { project, first } = scene();
    const forward = nudgeTrim(project, first.id, "end", 1, 30);
    const clip = forward.tracks[0]!.clips.find((item) => item.id === first.id)!;
    expect(clip.start + clip.duration).toBeCloseTo(4 + 1 / 30, 4);
    const back = nudgeTrim(forward, first.id, "end", -1, 30);
    const restored = back.tracks[0]!.clips.find((item) => item.id === first.id)!;
    expect(restored.start + restored.duration).toBeCloseTo(4, 4);
  });
});

describe("pontos marcados (A08)", () => {
  it("divide todos os clipes que cruzam cada marcador", () => {
    const { project } = scene();
    const marked = addMarker(addMarker(project, 2), 6);
    const split = splitAtPoints(marked, marked.markers);
    const starts = split.tracks[0]!.clips.map((clip) => clip.start).sort((a, b) => a - b);
    expect(starts).toEqual([0, 2, 4, 6]);
  });

  it("guarda e remove marcadores com tolerância", () => {
    const project = createProject("Marcadores");
    const marked = addMarker(project, 3.456);
    expect(marked.markers).toHaveLength(1);
    expect(marked.markers[0]).toBeCloseTo(3.46, 2);
    expect(addMarker(marked, 3.46)).toBe(marked);
    const cleared = removeMarker(marked, 3.45);
    expect(cleared.markers).toHaveLength(0);
  });
});

describe("arrastar entre trilhas (A10)", () => {
  it("sobrepor move o clipe empurrando o que colide na trilha de destino", () => {
    const { project, first, second } = scene();
    const overlay = addTrack(project, "video");
    const targetTrack = overlay.tracks[overlay.tracks.length - 1]!;
    const moved = moveClipToTrack(overlay, second.id, targetTrack.id, 1, "overwrite");
    const target = moved.tracks.find((track) => track.id === targetTrack.id)!;
    expect(target.clips).toHaveLength(1);
    expect(target.clips[0]!.id).toBe(second.id);
    expect(target.clips[0]!.start).toBeCloseTo(1, 5);
    expect(moved.tracks[0]!.clips.map((clip) => clip.id)).toEqual([first.id]);
  });

  it("inserir empurra todas as trilhas para preservar a sincronia", () => {
    const { project, first, second } = scene();
    const textTrack = project.tracks[1]!;
    const caption = createClip({ kind: "text", start: 6, duration: 2, label: "Legenda" });
    const withCaption = addClip(project, textTrack.id, caption);
    const overlay = addTrack(withCaption, "video");
    const targetTrack = overlay.tracks[overlay.tracks.length - 1]!;
    const moved = moveClipToTrack(overlay, second.id, targetTrack.id, 1, "insert");
    const target = moved.tracks.find((track) => track.id === targetTrack.id)!;
    expect(target.clips[0]!.start).toBeCloseTo(1, 5);
    const shifted = moved.tracks.find((track) => track.id === textTrack.id)!;
    expect(shifted.clips[0]!.start).toBeCloseTo(10, 5);
    const original = moved.tracks[0]!.clips.find((clip) => clip.id === first.id)!;
    expect(original.start).toBeCloseTo(0, 5);
  });

  it("inserir no meio de um clipe entra depois dele, sem sobrepor", () => {
    const { project, videoTrackId, second } = scene();
    const overlay = addTrack(project, "video");
    const targetTrack = overlay.tracks[overlay.tracks.length - 1]!;
    const away = moveClipToTrack(overlay, second.id, targetTrack.id, 0, "overwrite");
    const moved = moveClipToTrack(away, second.id, videoTrackId, 1, "insert");
    expect(moved.tracks[0]!.clips.map((clip) => clip.start)).toEqual([0, 4]);
  });

  it("não aceita destino de outro tipo de trilha", () => {
    const { project, second } = scene();
    const audioTrack = project.tracks.find((track) => track.kind === "audio")!;
    expect(moveClipToTrack(project, second.id, audioTrack.id, 0)).toBe(project);
  });
});

describe("curva de volume (H02)", () => {
  it("interpola pelos pontos com a curva escolhida", () => {
    const { project, first: clip } = scene();
    const withKeys = setVolumeKey(
      setVolumeKey(project, clip.id, 0, 1, "linear"),
      clip.id,
      4,
      0,
      "linear",
    );
    const target = withKeys.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    expect(clipGainAt(target, 2)).toBeCloseTo(0.5, 2);
  });

  it("curva acelerar segura o valor e desacelerar sobe rápido", () => {
    expect(curveProgress("hold", 0.9)).toBe(0);
    expect(curveProgress("ease-in", 0.5)).toBeCloseTo(0.25, 5);
    expect(curveProgress("ease-out", 0.5)).toBeCloseTo(0.75, 5);
    const { project, first: clip } = scene();
    const eased = setVolumeKey(setVolumeKey(project, clip.id, 0, 0, "ease-in"), clip.id, 4, 1);
    const target = eased.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    expect(clipGainAt(target, 2)).toBeCloseTo(0.25, 2);
  });

  it("multiplica os fades por cima da curva e remove pontos", () => {
    const { project, first: clip } = scene();
    const faded = updateClip(project, clip.id, { fadeIn: 2 });
    const target = faded.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    expect(clipGainAt(target, 1)).toBeCloseTo(0.5, 2);
    const keyed = setVolumeKey(faded, clip.id, 1, 1, "linear");
    const withKey = keyed.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    const keyId = withKey.volumeKeys[0]!.id;
    const cleared = removeVolumeKey(keyed, clip.id, keyId);
    const clearedClip = cleared.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    expect(clearedClip.volumeKeys).toHaveLength(0);
  });

  it("preenche pontos e duração de mídia em projetos antigos", () => {
    const { project } = scene();
    const legacy = {
      ...project,
      markers: undefined as unknown as number[],
      tracks: project.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) => {
          const copy: Record<string, unknown> = { ...clip };
          delete copy["volumeKeys"];
          delete copy["mediaDuration"];
          return copy as unknown as typeof clip;
        }),
      })),
    };
    const normalized = ensureTracks(legacy);
    expect(normalized.markers).toEqual([]);
    const clip = normalized.tracks[0]!.clips[0]!;
    expect(clip.volumeKeys).toEqual([]);
    expect(clip.mediaDuration).toBe(0);
    expect(ensureClipFlags(normalized)).toBe(normalized);
  });
});
