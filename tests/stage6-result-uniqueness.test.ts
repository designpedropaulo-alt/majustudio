import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result uniqueness",()=>{it("allows one durable result per job in V1",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("job_id TEXT NOT NULL UNIQUE");});});
