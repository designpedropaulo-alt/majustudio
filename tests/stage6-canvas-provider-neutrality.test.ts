import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 Canvas provider neutrality",()=>{it("keeps image generation node free of provider selection",()=>{const canvas=fs.readFileSync("src/shared/canvas.ts","utf8");expect(canvas).not.toMatch(/imageProvider|providerKey|mock-image-v1/);});});
