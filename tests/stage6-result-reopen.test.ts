import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result re-open",()=>{it("persists result node into project_canvases rather than client-only state",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("UPDATE project_canvases SET board_json");expect(route).toContain("resultNodeId");});});
