import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 controls authority",()=>{it("keeps composition clothes scene identity controls provider-neutral",()=>{const generation=fs.readFileSync("src/shared/generation.ts","utf8");expect(generation).toContain("composition");expect(generation).toContain("clothes");expect(generation).toContain("scene");expect(generation).toContain("identity");expect(generation).toContain("provider: null");});});
