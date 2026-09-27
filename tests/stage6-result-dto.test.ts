import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result DTO",()=>{it("never exposes R2 key to client",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const dto=route.slice(route.indexOf("const resultDto"),route.indexOf("async function run"));expect(dto).not.toContain("r2_key");expect(dto).toContain("assetUrl");});});
