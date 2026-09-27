import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 preflight FK",()=>{it("prevents deleting preflight snapshots used by jobs",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("REFERENCES generation_preflights(id) ON DELETE RESTRICT");});});
