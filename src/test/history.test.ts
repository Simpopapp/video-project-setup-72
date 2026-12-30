import { describe, expect, it } from "vitest";

import { createProject } from "@/lib/editor/project";
import { canRestoreHistory } from "@/lib/editor/use-editor";

describe("canRestoreHistory", () => {
  const saved = { ...createProject("A"), updatedAt: 100 };

  it("restaura o histórico em dia ou à frente do salvo", () => {
    expect(canRestoreHistory(saved, saved)).toBe(true);
    expect(canRestoreHistory(saved, { ...saved, updatedAt: 101 })).toBe(true);
  });

  it("descarta o histórico atrasado ou de um projeto excluído", () => {
    expect(canRestoreHistory(saved, { ...saved, updatedAt: 99 })).toBe(false);
    expect(canRestoreHistory(null, saved)).toBe(false);
  });
});
