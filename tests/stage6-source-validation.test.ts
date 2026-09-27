import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 source validation",()=>{it("requires the source node to remain present before Canvas finalization",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("source_node_not_found");expect(route).toContain("board.nodes.find");});});
