import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 lineage",()=>{it("supports generated variation and regenerated ancestry",()=>{const sql=fs.readFileSync("migrations/0021_generation_result_lineage.sql","utf8");for(const relation of ["generated","variation","regenerated"])expect(sql).toContain(`'${relation}'`);});});
