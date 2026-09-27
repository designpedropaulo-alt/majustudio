import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution route bindings",()=>{it("requires only D1 and R2, not browser/agent/provider credentials",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("type Bindings = { DB: D1Database; MEDIA: R2Bucket }");expect(route).not.toMatch(/API_KEY|TOKEN|SECRET/);});});
