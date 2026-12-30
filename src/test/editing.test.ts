import { describe, expect, it } from "vitest";

import {
  addClip,
  applyClipStyle,
  clipStyle,
  createClip,
  createProject,
  detachAudio,
  ensureClipFlags,
  loopClip,
  moveClip,
  nextCutTime,
  pasteClip,
  removeClip,
  setClipSpeed,
  splitClip,
  trimClip,
  updateClip,
} from "@/lib/editor/project";
import { wrapWords } from "@/lib/editor/render";
import { SAFE_ZONES, safeZoneById } from "@/lib/editor/safe-zones";
import { parseSubtitleFile, parseTxt, toTxt } from "@/lib/editor/subtitles";

function base() {
  const project = createProject("Edição");
  const videoTrack = project.tracks[0]!;
  const clip = createClip({
    kind: "video",
    start: 0,
    duration: 4,
    mediaId: "med_a",
    label: "Tomada 1",
  });
  return { project: addClip(project, videoTrack.id, clip), videoTrackId: videoTrack.id, clip };
}

describe("copiar, colar e colar atributos", () => {
  it("cola uma cópia com id novo no instante pedido", () => {
    const { project, videoTrackId, clip } = base();
    const pasted = pasteClip(project, clip, videoTrackId, 6);
    expect(pasted.clipId).not.toBeNull();
    const clips = pasted.project.tracks[0]!.clips;
    expect(clips).toHaveLength(2);
    const copy = clips.find((item) => item.id === pasted.clipId)!;
    expect(copy.label).toBe(clip.label);
    expect(copy.start).toBeCloseTo(6, 5);
    expect(copy.mediaId).toBe("med_a");
  });

  it("cola estilo de filtro, transformação e velocidade em outro clipe", () => {
    const { project, videoTrackId, clip } = base();
    const styled = updateClip(project, clip.id, {
      filter: { ...clip.filter, preset: "vivid", brightness: 1.2 },
      transform: { ...clip.transform, scale: 1.4, rotate: 15 },
      speed: 2,
    });
    const target = createClip({ kind: "video", start: 10, duration: 3, label: "Alvo" });
    const withTarget = addClip(styled, videoTrackId, target);
    const styledSource = styled.tracks[0]!.clips.find((item) => item.id === clip.id)!;
    const result = applyClipStyle(withTarget, target.id, clipStyle(styledSource));
    const targetClip = result.tracks[0]!.clips.find((item) => item.id === target.id)!;
    expect(targetClip.filter.preset).toBe("vivid");
    expect(targetClip.transform.scale).toBeCloseTo(1.4, 5);
    expect(targetClip.transform.rotate).toBe(15);
    expect(targetClip.speed).toBe(2);
  });

  it("não cola estilo em clipe travado", () => {
    const { project, clip } = base();
    const locked = updateClip(project, clip.id, { locked: true });
    const result = applyClipStyle(locked, clip.id, clipStyle(clip));
    expect(result).toBe(locked);
  });
});

describe("separar áudio", () => {
  it("cria trilha de áudio sincronizada e silencia o vídeo", () => {
    const { project, clip } = base();
    const result = detachAudio(project, clip.id);
    const video = result.tracks[0]!.clips[0]!;
    const audioTrack = result.tracks.find((track) => track.kind === "audio")!;
    expect(video.muted).toBe(true);
    expect(video.volume).toBe(0);
    expect(audioTrack.clips).toHaveLength(1);
    const audio = audioTrack.clips[0]!;
    expect(audio.kind).toBe("audio");
    expect(audio.mediaId).toBe("med_a");
    expect(audio.start).toBeCloseTo(0, 5);
    expect(audio.duration).toBeCloseTo(4, 5);
    expect(audio.inPoint).toBeCloseTo(0, 5);
  });

  it("não separa áudio de clipe de imagem", () => {
    const { project, videoTrackId } = base();
    const image = createClip({ kind: "image", start: 6, duration: 2, label: "Foto" });
    const withImage = addClip(project, videoTrackId, image);
    expect(detachAudio(withImage, image.id)).toBe(withImage);
  });
});

describe("velocidade constante", () => {
  it("mantém o mesmo trecho de mídia e atualiza a duração", () => {
    const { project, clip } = base();
    const fast = setClipSpeed(project, clip.id, 2);
    const fastClip = fast.tracks[0]!.clips[0]!;
    expect(fastClip.speed).toBe(2);
    expect(fastClip.duration).toBeCloseTo(2, 5);
    const slow = setClipSpeed(fast, clip.id, 0.5);
    const slowClip = slow.tracks[0]!.clips[0]!;
    expect(slowClip.speed).toBe(0.5);
    expect(slowClip.duration).toBeCloseTo(8, 5);
  });

  it("limita a 10x", () => {
    const { project, clip } = base();
    const result = setClipSpeed(project, clip.id, 42);
    expect(result.tracks[0]!.clips[0]!.speed).toBe(10);
  });
});

describe("repetir clipe", () => {
  it("cria N ocorrências editáveis em sequência", () => {
    const { project, clip } = base();
    const result = loopClip(project, clip.id, 3);
    const clips = result.tracks[0]!.clips;
    expect(clips).toHaveLength(3);
    expect(new Set(clips.map((item) => item.id)).size).toBe(3);
    expect(clips[1]!.start).toBeCloseTo(4, 5);
    expect(clips[2]!.start).toBeCloseTo(8, 5);
    expect(clips[2]!.duration).toBeCloseTo(4, 5);
  });

  it("ignora repetição abaixo de 2", () => {
    const { project, clip } = base();
    expect(loopClip(project, clip.id, 1)).toBe(project);
  });
});

describe("navegação por cortes", () => {
  it("encontra o corte anterior e o seguinte", () => {
    const { project, videoTrackId } = base();
    const second = createClip({ kind: "color", start: 6, duration: 2, label: "Cena 2" });
    const withTwo = addClip(project, videoTrackId, second);
    expect(nextCutTime(withTwo, 1, 1)).toBeCloseTo(4, 5);
    expect(nextCutTime(withTwo, 5, 1)).toBeCloseTo(6, 5);
    expect(nextCutTime(withTwo, 5, -1)).toBeCloseTo(4, 5);
    expect(nextCutTime(withTwo, 0, -1)).toBe(0);
  });
});

describe("travar, ocultar e silenciar", () => {
  it("clipe travado não move, corta, divide nem exclui", () => {
    const { project, clip } = base();
    const locked = updateClip(project, clip.id, { locked: true });
    expect(moveClip(locked, clip.id, 3)).toBe(locked);
    expect(trimClip(locked, clip.id, "end", 2)).toBe(locked);
    expect(splitClip(locked, clip.id, 2)).toBe(locked);
    expect(removeClip(locked, clip.id, true)).toBe(locked);
  });

  it("preenche travas ausentes em projetos antigos", () => {
    const { project } = base();
    const legacy = {
      ...project,
      tracks: project.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) => {
          const copy: Record<string, unknown> = { ...clip };
          delete copy["locked"];
          delete copy["hidden"];
          delete copy["muted"];
          return copy as unknown as typeof clip;
        }),
      })),
    };
    const normalized = ensureClipFlags(legacy);
    const clip = normalized.tracks[0]!.clips[0]!;
    expect(clip.locked).toBe(false);
    expect(clip.hidden).toBe(false);
    expect(clip.muted).toBe(false);
  });
});

describe("zona segura", () => {
  it("cobre as sete redes com frações válidas", () => {
    expect(SAFE_ZONES).toHaveLength(7);
    for (const zone of SAFE_ZONES) {
      expect(zone.top + zone.bottom).toBeLessThan(0.6);
      expect(zone.left + zone.right).toBeLessThan(0.5);
      expect(safeZoneById(zone.id)?.name).toBe(zone.name);
    }
  });
});

describe("legendas em TXT", () => {
  it("exporta e importa TXT como blocos sequenciais", () => {
    const cues = parseTxt("Primeira linha\nSegunda linha");
    expect(cues).toHaveLength(2);
    expect(cues[1]!.start).toBeCloseTo(2.2, 5);
    expect(toTxt(cues)).toBe("Primeira linha\nSegunda linha");
  });

  it("escolhe o leitor pelo conteúdo do arquivo", () => {
    expect(parseSubtitleFile("a.txt", "Oi\nTchau")).toHaveLength(2);
    expect(parseSubtitleFile("a.srt", "1\n00:00:00,000 --> 00:00:02,000\nOlá")).toHaveLength(1);
  });
});

describe("quebra de linha automática", () => {
  it("recalcula as linhas conforme a largura disponível", () => {
    const measure = (text: string) => text.length * 10;
    const narrow = wrapWords("um dois tres quatro", 100, measure);
    const wide = wrapWords("um dois tres quatro", 400, measure);
    expect(narrow.length).toBeGreaterThan(wide.length);
    expect(wide).toEqual(["um dois tres quatro"]);
  });

  it("devolve uma linha vazia para texto vazio", () => {
    expect(wrapWords("", 100, (text) => text.length)).toEqual([""]);
  });
});
