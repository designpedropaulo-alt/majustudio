import fs from "node:fs";
import { describe, expect, it } from "vitest";

const bootstrap = fs.readFileSync("src/client/canvas-v42/croqui/bootstrap.ts", "utf8");
const vite = fs.readFileSync("vite.config.ts", "utf8");

describe("v42 connected runtime bootstrap handshake", () => {
  it("waits for the croqui api before importing the connected runtime", () => {
    expect(vite).toContain('"croqui-runtime": "src/client/canvas-v42/croqui/bootstrap.ts"');
    expect(bootstrap).toContain('waitForCroquiApi');
    expect(bootstrap).toContain('window.__V42_CROQUI_API__');
    expect(bootstrap).toContain('await import("./connected-runtime")');
  });

  it("publishes observable runtime phases for production diagnosis", () => {
    expect(bootstrap).toContain('root.dataset.v42Runtime = "waiting-api"');
    expect(bootstrap).toContain('root.dataset.v42Runtime = "api-ready"');
    expect(bootstrap).toContain('"resources-loaded"');
    expect(bootstrap).toContain('"resources-timeout"');
  });
});
