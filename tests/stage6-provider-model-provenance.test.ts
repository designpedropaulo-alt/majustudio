import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider model provenance",()=>{it("reserves provider_model separately from provider key",()=>{const sql=fs.readFileSync("migrations/0020_generation_provenance.sql","utf8");expect(sql).toContain("provider_key TEXT NOT NULL");expect(sql).toContain("provider_model TEXT");});});
