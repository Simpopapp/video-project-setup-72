import { describe, expect, it } from "vitest";

import { addShapeClip, createProject, createShapeClip, premiumItems } from "@/lib/editor/project";
import { BLEND_MODES, SHAPES, blendOperation, shapeById } from "@/lib/editor/presets";

describe("formas e sobreposições", () => {
  it("cria clipe de forma com os padrões do preset", () => {
    const clip = createShapeClip("star", 2);
    expect(clip.kind).toBe("shape");
    expect(clip.shape?.kind).toBe("star");
    expect(clip.shape?.gradient).toBe(false);
    expect(clip.blend).toBe("normal");
    expect(clip.start).toBe(2);
    expect(clip.duration).toBe(3);
  });

  it("coloca a primeira forma numa trilha própria de sobreposição", () => {
    const project = createProject("Formas");
    const next = addShapeClip(project, createShapeClip("rect", 0));
    const shapeTrack = next.tracks.find((track) => track.name === "Formas");
    expect(shapeTrack?.kind).toBe("video");
    expect(shapeTrack?.clips).toHaveLength(1);
    expect(next.tracks[0]?.clips).toHaveLength(0);
  });

  it("reaproveita a trilha de formas e resolve sobreposição", () => {
    const project = createProject("Formas");
    const withOne = addShapeClip(project, createShapeClip("rect", 0, 3));
    const withTwo = addShapeClip(withOne, createShapeClip("ellipse", 1, 3));
    const shapeTracks = withTwo.tracks.filter((track) => track.name === "Formas");
    expect(shapeTracks).toHaveLength(1);
    const starts = shapeTracks[0]!.clips.map((clip) => clip.start);
    expect(starts).toEqual([0, 3]);
  });

  it("mantém os clipes ordenados e o projeto íntegro", () => {
    const project = addShapeClip(createProject("Ordem"), createShapeClip("line", 5, 2));
    const track = project.tracks.find((item) => item.name === "Formas");
    expect(track?.clips[0]?.shape?.kind).toBe("line");
    expect(project.tracks.some((item) => item.name === "Principal")).toBe(true);
  });

  it("mapeia modos de mesclagem para operações do canvas", () => {
    expect(blendOperation("normal")).toBe("source-over");
    expect(blendOperation("multiply")).toBe("multiply");
    expect(blendOperation("color-dodge")).toBe("color-dodge");
    for (const mode of BLEND_MODES) {
      expect(blendOperation(mode.id)).toBe(mode.id === "normal" ? "source-over" : mode.id);
    }
  });

  it("tem nome e selo premium para cada forma", () => {
    expect(SHAPES.every((shape) => shape.name.length > 0)).toBe(true);
    expect(shapeById("ring").premium).toBe(true);
    const project = addShapeClip(createProject("Premium"), createShapeClip("ring", 0));
    expect(premiumItems(project)).toContain("Forma Anel");
  });
});
