import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/provider-media/entry.ts", "utf8");

describe("provider-media HEAD preflight", () => {
  it("accepts HEAD for signed provider media paths", () => {
    expect(source).toContain('["GET", "HEAD"].includes(request.method)');
  });

  it("uses GET upstream so the existing signed route remains authoritative", () => {
    expect(source).toContain('method: "GET"');
    expect(source).toContain('if (request.method === "HEAD")');
  });
});
