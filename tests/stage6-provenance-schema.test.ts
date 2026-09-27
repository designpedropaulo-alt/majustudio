import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provenance schema",()=>{it("stores immutable request/preflight/DNA/reference/provider parameter snapshots",()=>{const sql=fs.readFileSync("migrations/0020_generation_provenance.sql","utf8");for(const field of ["request_json","preflight_json","dna_json","references_json","provider_key","parameters_json"])expect(sql).toContain(field);});});
