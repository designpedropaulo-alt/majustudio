import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 lineage index",()=>{it("indexes parent result for variation history",()=>{const sql=fs.readFileSync("migrations/0021_generation_result_lineage.sql","utf8");expect(sql).toContain("idx_generation_result_lineage_parent");});});
