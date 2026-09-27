import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result finalization",()=>{it("marks job succeeded only in final D1 batch",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const batch=route.indexOf("env.DB.batch");const success=route.indexOf("status='succeeded'");expect(batch).toBeGreaterThan(-1);expect(success).toBeGreaterThan(batch);});});
