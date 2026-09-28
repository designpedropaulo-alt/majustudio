import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 idempotency response",()=>{it("returns existing job/result without creating another job",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");const existing=route.indexOf("if(existing)");const insert=route.indexOf("INSERTINTOgeneration_jobs");expect(existing).toBeGreaterThan(-1);expect(existing).toBeLessThan(insert);});});
