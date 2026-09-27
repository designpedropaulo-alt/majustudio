import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider policy",()=>{it("marks external URLs transient and paid execution explicit",()=>{const source=fs.readFileSync("src/shared/provider-registry.ts","utf8");expect(source).toContain("externalUrlsAreTransient:true");expect(source).toContain("paidExecutionRequiresExplicitEnablement:true");});});
