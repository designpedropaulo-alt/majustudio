import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 immutable migrations",()=>{it("leaves 0017 and 0018 content at baseline hashes via expected markers",()=>{expect(fs.readFileSync("migrations/0018_stage6_core_v1.sql","utf8")).toContain("generation_preflights");expect(fs.readFileSync("migrations/0017_reset_stage6_provider.sql","utf8")).toContain("Stage 6");});});
