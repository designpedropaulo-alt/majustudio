import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 immutable preflight execution",()=>{it("builds request from persisted preflight snapshot rather than live Canvas inputs",()=>{const source=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(source).toContain("SELECT snapshot_json FROM generation_preflights");expect(source).toContain("preflight:preflight");expect(source).not.toContain("readDna(");});});
