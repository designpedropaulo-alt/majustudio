import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 request persistence",()=>{it("stores exact generation request JSON before provider execution",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");const insert=route.indexOf("INSERTINTOgeneration_jobs");const run=route.indexOf("awaitrun(c.env,id,request)");expect(insert).toBeGreaterThan(-1);expect(insert).toBeLessThan(run);expect(route).toContain("JSON.stringify(request)");});});
