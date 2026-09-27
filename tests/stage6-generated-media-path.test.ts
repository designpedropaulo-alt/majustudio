import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 generated media privacy",()=>{it("serves generated media through authenticated Studio API path",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");const entry=fs.readFileSync("src/server/entry.ts","utf8");expect(route).toContain("/generation-results/:id/media");expect(entry).toContain('root.use("/api/*"');});});
