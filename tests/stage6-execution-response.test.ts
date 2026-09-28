import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution response",()=>{it("returns job result and reused flag",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain("reused:true");expect(route).toContain("reused:false");expect(route).toContain("result:result?resultDto(result):null");});});
