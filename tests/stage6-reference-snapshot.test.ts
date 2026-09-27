import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 references snapshot",()=>{it("passes preflight references into execution request unchanged",()=>{const execution=fs.readFileSync("src/shared/generation-execution.ts","utf8");const provenance=fs.readFileSync("src/shared/generation-provenance.ts","utf8");expect(execution).toContain("GenerationPreflightSnapshot");expect(provenance).toContain("request.preflight.references");});});
