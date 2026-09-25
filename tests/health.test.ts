import { describe, expect, it } from "vitest";
import app from "../src/server/index";

describe("GET /api/health", () => {
  it("returns the majustudio health contract", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);

    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "majustudio"
    });
  });
});
