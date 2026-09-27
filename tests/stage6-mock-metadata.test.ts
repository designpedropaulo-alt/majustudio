import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 mock metadata",()=>{it("marks mock outputs explicitly for audit",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain("mock: true");expect(source).toContain("promptLength");});});
