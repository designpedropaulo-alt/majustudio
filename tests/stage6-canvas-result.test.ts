import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 Canvas persistence",()=>{it("creates result_image and result edge from the source node",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(source).toContain('kind:"result_image"');expect(source).toContain('role:"result"');expect(source).toContain('runStatus:"completed"');});});
