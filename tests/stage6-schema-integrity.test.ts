import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 schema foreign keys",()=>{it("ties jobs to preflights and results to jobs/projects",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("REFERENCES generation_preflights(id)");expect(sql).toContain("REFERENCES generation_jobs(id)");expect(sql).toContain("REFERENCES projects(id)");});});
