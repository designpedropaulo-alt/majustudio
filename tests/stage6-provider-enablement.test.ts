import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider enablement",()=>{it("capability matching requires provider enabled",()=>{const source=fs.readFileSync("src/shared/provider-registry.ts","utf8");expect(source).toContain("return provider.enabled&&required.every");});});
