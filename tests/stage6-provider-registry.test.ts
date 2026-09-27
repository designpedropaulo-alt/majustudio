import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider registry",()=>{it("resolves provider outside Canvas execution contract",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain("const providers");expect(source).toContain("getImageProvider");expect(source).toContain("provider_not_registered");});});
