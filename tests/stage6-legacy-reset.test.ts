import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generation reset",()=>{it("does not restore removed legacy generation routes",()=>{const entry=fs.readFileSync("src/server/entry.ts","utf8");expect(entry).not.toContain("generation-routes");expect(entry).not.toContain("poyo-image-routes");expect(entry).not.toContain("agent-control-routes");});});
