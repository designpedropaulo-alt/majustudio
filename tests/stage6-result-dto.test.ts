import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result DTO",()=>{it("never exposes R2 key to client",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");const dto=route.slice(route.indexOf("constresultDto"),route.indexOf("asyncfunctionloadReferenceInputs"));expect(dto).not.toContain("r2_key");expect(dto).toContain("assetUrl");});});
