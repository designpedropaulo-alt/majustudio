import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 lineage delete semantics",()=>{it("preserves child lineage when parent result is deleted",()=>{const sql=fs.readFileSync("migrations/0021_generation_result_lineage.sql","utf8");expect(sql).toContain("ON DELETE SET NULL");});});
