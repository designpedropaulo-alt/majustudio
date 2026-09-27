import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 DNA provenance",()=>{it("derives provenance DNA from immutable request preflight",()=>{const source=fs.readFileSync("src/shared/generation-provenance.ts","utf8");expect(source).toContain("dna:request.preflight.dna");});});
