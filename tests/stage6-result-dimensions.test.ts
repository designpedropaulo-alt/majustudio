import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result dimensions",()=>{it("allows dimensions nullable for future media while mock supplies them",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");const provider=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(sql).toContain("width INTEGER");expect(sql).toContain("height INTEGER");expect(provider).toContain("width: 1, height: 1");});});
