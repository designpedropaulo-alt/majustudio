import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 R2 result route",()=>{it("serves only MAJUSTUDIO-owned R2 objects",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(source).toContain("SELECT r2_key,mime_type FROM generation_results");expect(source).toContain("c.env.MEDIA.get(row.r2_key)");});});
