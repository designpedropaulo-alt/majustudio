import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 no external execution",()=>{it("has exactly one registered image provider and it is mock",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain('"mock-image-v1": new MockImageProvider()');expect(source.match(/new MockImageProvider\(\)/g)?.length).toBe(1);});});
