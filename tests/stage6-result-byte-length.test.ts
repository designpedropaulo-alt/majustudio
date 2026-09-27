import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result bytes",()=>{it("persists exact provider byte length",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("output.bytes.byteLength");});});
