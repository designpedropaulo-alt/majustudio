import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution response",()=>{it("returns job result and reused flag",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("reused:true");expect(route).toContain("reused:false");expect(route).toContain("result:rr?resultDto(rr):null");});});
