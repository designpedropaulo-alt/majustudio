import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 job auditability",()=>{it("stores request snapshot, timestamps, provider and failure code",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");for(const field of ["request_json","provider_key","error_code","created_at","started_at","finished_at"])expect(sql).toContain(field);});});
