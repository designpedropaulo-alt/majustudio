import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 request contract",()=>{it("is versioned and includes project preflight source kind prompt and immutable preflight",()=>{const source=fs.readFileSync("src/shared/generation-execution.ts","utf8");for(const field of ["version: 1","projectId","preflightId","sourceNodeId","kind","prompt","preflight"])expect(source).toContain(field);});});
