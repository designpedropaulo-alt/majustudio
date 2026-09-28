import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 Canvas source edge",()=>{it("links generation source to generated result using result role",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain("source:request.sourceNodeId,target:resultNodeId,role:\"result\"");});});
