import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 idempotency",()=>{it("enforces project-scoped idempotency in schema and route",()=>{const migration=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(migration).toContain("UNIQUE(project_id, idempotency_key)");expect(route).toContain("idempotency_key=?2");expect(route).toContain("reused:true");});});
