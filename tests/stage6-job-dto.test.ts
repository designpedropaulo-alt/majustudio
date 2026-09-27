import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 job DTO",()=>{it("exposes provider audit but not request JSON",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const dto=route.slice(route.indexOf("const jobDto"),route.indexOf("const resultDto"));expect(dto).toContain("providerKey");expect(dto).toContain("errorCode");expect(dto).not.toContain("request_json");});});
