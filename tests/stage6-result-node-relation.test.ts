import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result relation",()=>{it("stores both source and generated Canvas node ids",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("source_node_id TEXT NOT NULL");expect(sql).toContain("result_node_id TEXT NOT NULL");});});
