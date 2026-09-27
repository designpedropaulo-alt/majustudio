import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 lineage relation",()=>{it("keeps parent optional so first-generation results are representable",()=>{const sql=fs.readFileSync("migrations/0021_generation_result_lineage.sql","utf8");expect(sql).toContain("parent_result_id TEXT REFERENCES generation_results(id) ON DELETE SET NULL");});});
