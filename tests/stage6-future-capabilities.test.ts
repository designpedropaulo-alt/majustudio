import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider capability policy",()=>{it("includes future seed negative prompt and aspect ratio capabilities without requiring them from mock",()=>{const registry=fs.readFileSync("src/shared/provider-registry.ts","utf8");for(const cap of ["negativePrompt","seed","aspectRatio"])expect(registry).toContain(cap);});});
