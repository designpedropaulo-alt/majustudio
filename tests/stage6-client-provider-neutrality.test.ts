import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no client provider",()=>{it("does not expose mock provider key in CanvasPage",()=>{const source=fs.readFileSync("src/client/CanvasPage.tsx","utf8");expect(source).not.toContain("mock-image-v1");});});
