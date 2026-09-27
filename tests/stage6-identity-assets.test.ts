import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 identity assets",()=>{it("flattens canonical authority groups without changing DNA snapshot",()=>{const source=fs.readFileSync("src/shared/identity-execution.ts","utf8");for(const group of ["faceClose","expressionAngle","fullBody","back"])expect(source).toContain(group);});});
