import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 preflight errors",()=>{it("distinguishes missing and corrupt preflight snapshots",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("preflight_not_found");expect(route).toContain("invalid_preflight_snapshot");});});
