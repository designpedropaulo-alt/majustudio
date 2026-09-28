import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 Canvas result URL",()=>{it("uses Studio API result URL rather than raw R2/provider URL",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain('assetUrl:`/api/generation-results/${resultId}/media`');});});
