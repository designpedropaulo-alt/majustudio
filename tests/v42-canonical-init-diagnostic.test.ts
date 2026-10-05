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
    const needles = ["const assets = [", "assets[0]", "selectAsset(", "render();", "previewTitle", "currentCat"];
    const seen = new Set<number>();
    lines.forEach((line, index) => {
      if (!needles.some((needle) => line.includes(needle))) return;
      for (let i = Math.max(0, index - 2); i < Math.min(lines.length, index + 3); i++) seen.add(i);
    });
    console.log("V42_DIAG_BEGIN");
    for (const index of [...seen].sort((a,b)=>a-b)) console.log(`${index + 1}: ${lines[index]}`);
    console.log("V42_DIAG_END");
  });
});
