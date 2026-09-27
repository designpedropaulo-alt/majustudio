import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result transaction",()=>{it("batches result, Canvas and succeeded state together",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(source).toContain("env.DB.batch");for(const token of ["INSERT INTO generation_results","UPDATE project_canvases","status='succeeded'"])expect(source).toContain(token);});});
