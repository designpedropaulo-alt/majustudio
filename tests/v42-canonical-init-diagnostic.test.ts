import fs from "node:fs";
import zlib from "node:zlib";
import { describe, it } from "vitest";

function decodeCanonical(): string {
  const encoded = [0, 1, 2]
    .map((index) => fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8").replace(/\s+/g, ""))
    .join("");
  return zlib.gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
}

describe("v42 canonical init diagnostic", () => {
  it("prints resource bootstrap assumptions around initial render/selection", () => {
    const html = decodeCanonical();
    const lines = html.split(/\r?\n/);
    const needles = [
      "const assets = [",
      "assets[0]",
      "selectAsset(",
      "render();",
      "render()",
      "previewTitle",
      "currentCat",
    ];
    const hits = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => needles.some((needle) => line.includes(needle)));
    for (const hit of hits) {
      const start = Math.max(0, hit.index - 2);
      const end = Math.min(lines.length, hit.index + 3);
      console.log(`V42_DIAG lines ${start + 1}-${end}:\n${lines.slice(start, end).join("\n")}`);
    }
  });
});
