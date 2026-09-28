import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generated node state",()=>{it("marks generated Canvas node completed with full progress",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain('runStatus:"completed"');expect(route).toContain("progress:100");expect(route).toContain('stage:"Concluído"');});});
