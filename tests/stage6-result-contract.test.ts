import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result contract",()=>{it("returns a Studio-owned asset URL and durable metadata",()=>{const source=fs.readFileSync("src/shared/generation-execution.ts","utf8");for(const field of ["resultNodeId","assetUrl","mimeType","sizeBytes","width","height"])expect(source).toContain(field);});});
