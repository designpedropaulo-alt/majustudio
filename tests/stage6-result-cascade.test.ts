import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generated result cascade",()=>{it("cascades result row with its job while R2 lifecycle remains application-owned",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("job_id TEXT NOT NULL UNIQUE REFERENCES generation_jobs(id) ON DELETE CASCADE");});});
