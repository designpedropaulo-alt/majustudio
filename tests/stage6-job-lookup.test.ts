import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 job lookup",()=>{it("exposes read-only job/result status endpoint",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain('get("/generation-jobs/:id"');expect(route).toContain("job_not_found");});});
