import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution endpoint",()=>{it("rejects non-image kinds until their provider-neutral execution is implemented",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(source).toContain('preflight.kind!=="image"');expect(source).toContain("kind_not_supported_yet");});});
