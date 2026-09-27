import { describe, expect, it } from "vitest";
import { isProtectedStudioMutation, requireStudioAccess } from "../src/server/access-auth";

function request(path: string, method = "GET") {
  return new Request(`https://majustudio.test${path}`, { method });
}

describe("Studio Cloudflare Access guard", () => {
  it("protects user mutations and the provider-neutral generation preflight", () => {
    expect(isProtectedStudioMutation(request("/api/projects", "POST"))).toBe(true);
    expect(isProtectedStudioMutation(request("/api/projects/abc/canvas", "PUT"))).toBe(true);
    expect(isProtectedStudioMutation(request("/api/library/id", "DELETE"))).toBe(true);
    expect(isProtectedStudioMutation(request("/api/dna/maju", "PATCH"))).toBe(true);
    expect(isProtectedStudioMutation(request("/api/generation-preflights", "POST"))).toBe(true);
    expect(isProtectedStudioMutation(request("/api/projects", "GET"))).toBe(false);
    expect(isProtectedStudioMutation(request("/api/generation-preflights/id", "GET"))).toBe(false);
    expect(isProtectedStudioMutation(request("/api/generation-runs", "POST"))).toBe(false);
    expect(isProtectedStudioMutation(request("/api/agent-control/command", "POST"))).toBe(false);
  });

  it("fails closed when Access is not configured", async () => {
    const response = await requireStudioAccess(request("/api/projects", "POST"), {});
    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toEqual({ error: "studio_access_not_configured" });
  });

  it("requires the signed Access assertion after configuration", async () => {
    const response = await requireStudioAccess(request("/api/projects", "POST"), {
      TEAM_DOMAIN: "https://majustudio.cloudflareaccess.com",
      POLICY_AUD: "aud-test",
    });
    expect(response?.status).toBe(401);
    await expect(response?.json()).resolves.toEqual({ error: "studio_access_required" });
  });
});
