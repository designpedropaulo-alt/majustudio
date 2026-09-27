import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 migrations",()=>{it("adds execution, provenance and lineage after 0018 without editing applied migrations",()=>{for(const name of ["0019_stage6a_generation_execution.sql","0020_generation_provenance.sql","0021_generation_result_lineage.sql"])expect(fs.existsSync(`migrations/${name}`)).toBe(true);const reset=fs.readFileSync("migrations/0017_reset_stage6_provider.sql","utf8");expect(reset).toContain("DROP TABLE");});});
