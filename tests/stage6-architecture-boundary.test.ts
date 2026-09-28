import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 architecture boundary", () => {
  it("keeps provider-specific API implementation outside the execution route", () => {
    const execution = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    expect(execution).not.toMatch(/api\.poyo\.ai|\/api\/generate\/submit|\/api\/generate\/status|Bearer /i);
    expect(execution).not.toMatch(/agent-control|chatgpt/i);
  });

  it("keeps external providers out of Canvas schema", () => {
    const canvas = fs.readFileSync("src/shared/canvas.ts", "utf8");
    expect(canvas).not.toMatch(/mock-image-v1|poyo-gpt-image-2|api\.poyo\.ai/i);
  });
});
