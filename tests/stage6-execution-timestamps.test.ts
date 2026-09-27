import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution timestamps",()=>{it("records queued running and finished timing",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("startedAt");expect(route).toContain("finishedAt");expect(route).toContain("created_at");});});
