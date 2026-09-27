import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 architecture boundary",()=>{it("does not reintroduce legacy Agent or PoYo runtime",()=>{const entry=fs.readFileSync("src/server/entry.ts","utf8");const execution=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(entry+execution).not.toMatch(/poyo|agent-control|chatgpt/i);});it("keeps external providers out of Canvas schema",()=>{const canvas=fs.readFileSync("src/shared/canvas.ts","utf8");expect(canvas).not.toContain("mock-image-v1");});});
