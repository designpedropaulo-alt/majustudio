import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 DB indexes",()=>{it("indexes jobs preflights and results for project/history reads",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("idx_generation_jobs_project_created");expect(sql).toContain("idx_generation_jobs_preflight");expect(sql).toContain("idx_generation_results_project_created");});});
