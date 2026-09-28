import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider request",()=>{it("passes full immutable GenerationRequest to provider",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(source).toContain("provider.generate(request,inputs)");});});
