import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 R2 key namespace",()=>{it("namespaces generated assets by project job and result",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("generation-results/${request.projectId}/${jobId}/${resultId}.png");});});
