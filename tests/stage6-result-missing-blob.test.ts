import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result missing blob",()=>{it("distinguishes missing result row from missing R2 object",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("result_not_found");expect(route).toContain("result_blob_not_found");});});
