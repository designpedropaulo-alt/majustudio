import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generation kind constraint",()=>{it("keeps job kind aligned with provider-neutral preflight kinds",()=>{const sql=fs.readFileSync("migrations/0019_stage6a_generation_execution.sql","utf8");expect(sql).toContain("kind IN ('image','video_replicate','video_animate')");});});
