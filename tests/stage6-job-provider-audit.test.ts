import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 job provider audit",()=>{it("sets provider key when job begins running",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("SET status='running',provider_key=?2,started_at=?3");});});
