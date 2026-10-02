import fs from "node:fs";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";

const EXPECTED_SHA256 = "b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e";
const EXPECTED_BYTES = 129801;

function readApprovedSource() {
  const parts = [0, 1, 2].map((index) => {
    const encoded = fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8").replace(/\s+/g, "");
    return Buffer.from(encoded, "base64");
  });
  return zlib.gunzipSync(Buffer.concat(parts));
}

describe("Canvas v42 approved canonical source", () => {
  it("reconstructs byte-for-byte to the approved HTML", () => {
    const source = readApprovedSource();
    expect(source.byteLength).toBe(EXPECTED_BYTES);
    expect(crypto.createHash("sha256").update(source).digest("hex")).toBe(EXPECTED_SHA256);
    const html = source.toString("utf8");
    expect(html).toContain("MAJUSTUDIO");
    expect(html).toContain('id="canvas"');
    expect(html).toContain('id="organizeBtn"');
    expect(html).toContain('id="prompt"');
  });

  it("keeps the visual preview as a literal-source loader, not a React redraw", () => {
    const preview = fs.readFileSync("canvas-v42-preview.html", "utf8");
    expect(preview).toContain(EXPECTED_SHA256);
    expect(preview).toContain('fetch("/v42-approved/source-00.b64")');
    expect(preview).toContain('new DecompressionStream("gzip")');
    expect(preview).toContain("document.write(html)");
    expect(preview).not.toContain("preview.tsx");
  });
});
