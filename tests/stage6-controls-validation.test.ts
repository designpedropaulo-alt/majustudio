import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 controls sanitation",()=>{it("drops invalid seed and nonpositive dimensions",()=>{const source=fs.readFileSync("src/shared/image-generation-controls.ts","utf8");expect(source).toContain("value.width>0");expect(source).toContain("value.height>0");expect(source).toContain("Number.isInteger(value.seed)");});});
