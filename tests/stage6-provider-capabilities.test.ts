import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider capabilities",()=>{it("declares capabilities separately from Canvas",()=>{const registry=fs.readFileSync("src/shared/provider-registry.ts","utf8");for(const cap of ["image.textToImage","image.imageToImage","image.multiReference","identity.reference","composition.reference"])expect(registry).toContain(cap);});});
