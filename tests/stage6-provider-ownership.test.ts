import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider ownership",()=>{it("stores provider key on job/result provenance, not on Canvas nodes",()=>{const migration=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");const canvas=fs.readFileSync("src/shared/canvas.ts","utf8");expect(migration).toContain("provider_key");expect(canvas).not.toContain("providerKey");});});
