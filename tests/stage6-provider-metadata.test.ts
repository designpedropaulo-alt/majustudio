import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider metadata",()=>{it("serializes normalized provider metadata with result",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("JSON.stringify(output.metadata)");});});
