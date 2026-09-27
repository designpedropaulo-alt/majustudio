import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no signed media workaround",()=>{it("does not use signed media URLs in new execution path",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).not.toMatch(/signed|presign|signature/i);});});
