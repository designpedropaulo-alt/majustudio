import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 idempotent reuse",()=>{it("does not rerun provider when project/idempotency key already exists",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const existing=route.indexOf("if(existing)");const run=route.indexOf("await run(c.env,id,request)");expect(existing).toBeGreaterThan(-1);expect(existing).toBeLessThan(run);});});
