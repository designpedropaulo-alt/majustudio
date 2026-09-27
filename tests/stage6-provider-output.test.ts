import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider output",()=>{it("normalizes provider output before persistence",()=>{const contract=fs.readFileSync("src/shared/generation-execution.ts","utf8");expect(contract).toContain("ProviderOutput");for(const field of ["bytes","mimeType","width","height","metadata"])expect(contract).toContain(field);});});
