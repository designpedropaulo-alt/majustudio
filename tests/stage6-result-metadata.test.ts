import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result metadata",()=>{it("records dimensions MIME size and provider metadata",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");for(const field of ["mime_type","size_bytes","width","height","metadata_json"])expect(sql).toContain(field);});});
