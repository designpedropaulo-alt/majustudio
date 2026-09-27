import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no-credit mock",()=>{it("mock provider has no network call and no billing fields",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).not.toContain("fetch(");expect(source).not.toMatch(/credit|price|cost|billing/i);});});
