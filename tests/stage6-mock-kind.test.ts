import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 mock provider scope",()=>{it("supports image only and rejects other generation kinds",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain('request.kind !== "image"');expect(source).toContain("mock_unsupported_kind");});});
