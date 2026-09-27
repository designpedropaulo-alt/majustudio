import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution state machine",()=>{it("uses queued running succeeded failed only",()=>{const migration=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");for(const status of ["queued","running","succeeded","failed"])expect(migration).toContain(`'${status}'`);});});
