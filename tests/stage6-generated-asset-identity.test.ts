import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generated asset identity",()=>{it("uses generation result id as Canvas asset identity and API URL",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain("assetId:resultId");expect(route).toContain("/api/generation-results/${resultId}/media");});});
