import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result response status",()=>{it("returns 201 only for succeeded new execution",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain('job?.status==="succeeded"?201:500');});});
