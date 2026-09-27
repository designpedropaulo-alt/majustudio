import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result media type",()=>{it("mock persists image/png consistently",()=>{const provider=fs.readFileSync("src/server/generation-providers.ts","utf8");const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(provider).toContain('mimeType: "image/png"');expect(route).toContain("httpMetadata:{contentType:output.mimeType}");});});
