import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 result route MIME",()=>{it("uses stored MIME type when serving R2 object",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8").replace(/\s+/g, "");expect(route).toContain('"Content-Type":row.mime_type');});});
