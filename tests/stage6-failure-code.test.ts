import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result failure code",()=>{it("persists a bounded execution error code on failed job",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain('errorinstanceofError?error.message.slice(0,300):"generation_failed"');expect(route).toContain("error_code=?2");});});
