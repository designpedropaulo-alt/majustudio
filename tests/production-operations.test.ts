import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isProtectedStudioMutation } from "../src/server/access-auth";

describe("production operations",()=>{
 it("records generation usage and operational events",()=>{const sql=fs.readFileSync("migrations/0027_production_operations.sql","utf8");expect(sql).toContain("CREATE TABLE IF NOT EXISTS studio_credit_usage");expect(sql).toContain("CREATE TABLE IF NOT EXISTS studio_operation_events");expect(sql).toContain("record_generation_credit_usage");expect(sql).toContain("audit_generation_failure");});
 it("exposes health, events, usage and cancel-request endpoints",()=>{const route=fs.readFileSync("src/server/operations-routes.ts","utf8");expect(route).toContain('get("/operations/summary"');expect(route).toContain('get("/operations/events"');expect(route).toContain('get("/credits/usage"');expect(route).toContain('post("/generation-jobs/:id/cancel"');});
 it("protects cancel requests and exposes the production dashboard",()=>{expect(isProtectedStudioMutation(new Request("https://studio.test/api/generation-jobs/j1/cancel",{method:"POST"}))).toBe(true);const page=fs.readFileSync("src/client/DNAPage.tsx","utf8");expect(page).toContain("ProductionPage");expect(page).toContain("Produção");});
});
