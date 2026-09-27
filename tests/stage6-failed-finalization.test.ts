import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 failed finalization",()=>{it("records failure after cleanup attempt",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const cleanup=route.indexOf("env.MEDIA.delete(key)");const failed=route.indexOf("status='failed'");expect(cleanup).toBeGreaterThan(-1);expect(failed).toBeGreaterThan(cleanup);});});
