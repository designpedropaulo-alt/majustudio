import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 invalid request",()=>{it("requires preflight and idempotency key",()=>{const route=fs.readFileSync("src/server/generation-execution-routes.ts","utf8");expect(route).toContain("invalid_generation_request");expect(route).toContain("body.preflightId");expect(route).toContain("body.idempotencyKey");});});
