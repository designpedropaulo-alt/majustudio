import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result provenance relation",()=>{it("keys provenance by durable result id",()=>{const sql=fs.readFileSync("migrations/0020_generation_provenance.sql","utf8");expect(sql).toContain("result_id TEXT PRIMARY KEY");expect(sql).toContain("REFERENCES generation_results(id)");});});
