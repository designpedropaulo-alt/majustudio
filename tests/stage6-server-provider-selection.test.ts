import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider selection",()=>{it("orchestrator resolves default provider server-side",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("getImageProvider()");expect(route).not.toContain("body.provider");});});
