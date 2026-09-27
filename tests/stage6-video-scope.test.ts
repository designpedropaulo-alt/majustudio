import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no video expansion",()=>{it("does not modify legacy video engine schema in image execution phase",()=>{const canvas=fs.readFileSync("src/shared/canvas.ts","utf8");expect(canvas).toContain('CanvasVideoEngine = "kling" | "seed"');const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("kind_not_supported_yet");});});
