import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result cache",()=>{it("marks immutable generated media private",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("private, max-age=31536000, immutable");});});
