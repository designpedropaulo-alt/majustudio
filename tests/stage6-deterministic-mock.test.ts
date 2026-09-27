import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 mock output",()=>{it("uses deterministic PNG output for repeatable integration testing",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain("Deterministic 1x1 PNG");expect(source).toContain("PNG.slice()");});});
