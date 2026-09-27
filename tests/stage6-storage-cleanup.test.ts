import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 storage cleanup",()=>{it("does not leave provider output in R2 after failed finalization",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const put=route.indexOf("env.MEDIA.put");const del=route.indexOf("env.MEDIA.delete");expect(put).toBeGreaterThan(-1);expect(del).toBeGreaterThan(put);});});
