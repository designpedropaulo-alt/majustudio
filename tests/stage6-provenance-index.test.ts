import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provenance index",()=>{it("indexes provider provenance for later comparisons",()=>{const sql=fs.readFileSync("migrations/0020_generation_provenance.sql","utf8");expect(sql).toContain("idx_generation_provenance_provider");});});
