import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 execution routing",()=>{it("mounts preflight and execution routes independently",()=>{const entry=fs.readFileSync("src/server/entry.ts","utf8");expect(entry).toContain("generationPreflightRoutes");expect(entry).toContain("generationExecutionRoutes");});});
