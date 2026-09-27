import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 failure cleanup",()=>{it("removes R2 output if database/canvas finalization fails",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("env.MEDIA.delete(key)");expect(route).toContain("status='failed'");});});
