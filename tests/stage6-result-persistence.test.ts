import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result persistence",()=>{it("writes provider output to MAJUSTUDIO R2 before persisting the Canvas result",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(source).toContain("env.MEDIA.put");expect(source).toContain("generation_results");expect(source).toContain("project_canvases");expect(source.indexOf("env.MEDIA.put")).toBeLessThan(source.indexOf("INSERT INTO generation_results"));});});
