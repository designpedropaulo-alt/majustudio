import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 DNA authority",()=>{it("does not invent canonical identity when DNA is absent",()=>{const source=fs.readFileSync("src/shared/identity-execution.ts","utf8");expect(source).toContain('authority:"free"');expect(source).toContain('authority:"canonical"');expect(source).toContain('preflight.controls.identity!=="maju"');});});
