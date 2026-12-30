import { describe, expect, it } from "vitest";

import { classifyDevice, previewHeight, qualityLabel } from "@/lib/editor/device";

describe("perfil do aparelho", () => {
  it("cai para leve em aparelhos fracos", () => {
    expect(classifyDevice({ cores: 2, memory: 2 }).tier).toBe("leve");
    expect(classifyDevice({ cores: 4, memory: 1 }).tier).toBe("leve");
  });

  it("cai para leve com economia de dados ou rede 2G", () => {
    expect(classifyDevice({ cores: 8, memory: 8, saveData: true }).tier).toBe("leve");
    expect(classifyDevice({ cores: 8, memory: 8, connection: "2g" }).tier).toBe("leve");
  });

  it("sobe para alto só com muitos núcleos e memória", () => {
    expect(classifyDevice({ cores: 8, memory: 8 }).tier).toBe("alto");
    expect(classifyDevice({ cores: 8, memory: 4 }).tier).toBe("padrao");
  });

  it("usa o perfil quando a qualidade é automática", () => {
    expect(previewHeight("auto", "leve")).toBe(480);
    expect(previewHeight("auto", "padrao")).toBe(720);
    expect(previewHeight("auto", "alto")).toBe(1080);
  });

  it("respeita a escolha manual acima do perfil", () => {
    expect(previewHeight("baixa", "alto")).toBe(480);
    expect(previewHeight("alta", "leve")).toBe(1080);
  });

  it("cobre as cinco classes de aparelho do gate técnico", () => {
    const aparelhos = [
      { nome: "Android básico", cores: 2, memory: 2, connection: "3g", esperado: 480 },
      { nome: "Android médio", cores: 4, memory: 4, connection: "4g", esperado: 720 },
      { nome: "iPhone recente", cores: 6, memory: 4, connection: "4g", esperado: 720 },
      { nome: "Notebook forte", cores: 12, memory: 16, connection: "4g", esperado: 1080 },
      {
        nome: "Modo econômico",
        cores: 8,
        memory: 8,
        connection: "4g",
        saveData: true,
        esperado: 480,
      },
    ];
    for (const aparelho of aparelhos) {
      const { tier } = classifyDevice(aparelho);
      expect(previewHeight("auto", tier), aparelho.nome).toBe(aparelho.esperado);
    }
  });

  it("descreve a qualidade efetiva para o inspector", () => {
    expect(qualityLabel("auto", "leve")).toContain("480p");
    expect(qualityLabel("alta", "leve")).toContain("escolhida");
  });
});
