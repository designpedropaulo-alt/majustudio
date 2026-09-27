import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no provider leakage",()=>{it("preflight provider remains null",()=>{const generation=fs.readFileSync("src/shared/generation.ts","utf8");expect(generation).toContain("provider: null");});});
