import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 project isolation",()=>{it("scopes idempotency and result storage by project",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("UNIQUE(project_id, idempotency_key)");expect(sql).toContain("project_id TEXT NOT NULL REFERENCES projects(id)");});});
