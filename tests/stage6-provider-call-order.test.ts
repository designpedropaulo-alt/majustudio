import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider call order",()=>{it("marks job running before provider generation",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route.indexOf("status='running'")).toBeLessThan(route.indexOf("provider.generate(request,inputs)"));});});
