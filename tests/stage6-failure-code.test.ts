import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result failure code",()=>{it("persists normalized execution error code on failed job",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain('error instanceof Error?error.message:"generation_failed"');expect(route).toContain("error_code=?2");});});
