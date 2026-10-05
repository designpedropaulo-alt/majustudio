import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");

describe("v42 connected runtime bootstrap handshake", () => {
  it("does not permanently capture a missing croqui api at module evaluation", () => {
    expect(runtime).not.toContain('const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;');
    expect(runtime).toContain('waitForCroquiApi');
    expect(runtime).toContain('window.__V42_CROQUI_API__');
  });

  it("exposes observable bootstrap phases for production diagnosis", () => {
    expect(exposure).toContain("dataset.v42Api='ready'");
    expect(runtime).toContain('dataset.v42Runtime');
    expect(runtime).toContain('resources-loaded');
  });
});
