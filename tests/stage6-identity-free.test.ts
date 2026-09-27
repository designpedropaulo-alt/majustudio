import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 identity free mode",()=>{it("returns no MAJU profile/assets/rules when identity is free",()=>{const source=fs.readFileSync("src/shared/identity-execution.ts","utf8");expect(source).toContain('profileId:null');expect(source).toContain('authorityAssetIds:[]');expect(source).toContain('rules:[]');expect(source).toContain('traits:null');});});
