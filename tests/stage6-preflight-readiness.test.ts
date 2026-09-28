import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 preflight readiness gate",()=>{it("does not execute an unready preflight",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain("if(!preflight.ready)");expect(route).toContain("preflight_not_ready");});});
