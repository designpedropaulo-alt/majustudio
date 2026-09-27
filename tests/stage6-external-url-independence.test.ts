import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 external URL independence",()=>{it("persists only R2 key for generated result, never provider URL",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("r2_key TEXT NOT NULL UNIQUE");expect(sql).not.toMatch(/provider_url|external_url/);});});
