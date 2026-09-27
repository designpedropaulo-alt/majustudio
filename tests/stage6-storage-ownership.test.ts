import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 storage ownership policy",()=>{it("declares MAJUSTUDIO R2 as permanent asset owner",()=>{const source=fs.readFileSync("src/shared/provider-registry.ts","utf8");expect(source).toContain('permanentAssetOwner:"majustudio-r2"');});});
