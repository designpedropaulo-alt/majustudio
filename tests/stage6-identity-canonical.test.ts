import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 identity canonical mode",()=>{it("uses canonical MAJU profile and identity board from preflight DNA",()=>{const source=fs.readFileSync("src/shared/identity-execution.ts","utf8");expect(source).toContain('profileId:"maju"');expect(source).toContain("identityBoardAssetId:d.identityBoardAssetId");expect(source).toContain("traits:d.traits");});});
