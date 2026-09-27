import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 controls text normalization",()=>{it("trims aspect ratio and negative prompt",()=>{const source=fs.readFileSync("src/shared/image-generation-controls.ts","utf8");expect(source).toContain("negativePrompt:value.negativePrompt?.trim()");expect(source).toContain("aspectRatio:value.aspectRatio?.trim()");});});
