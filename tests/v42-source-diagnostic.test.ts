import fs from "node:fs";
import zlib from "node:zlib";
import { describe, it } from "vitest";

function canonicalSource() {
  const parts = [0, 1, 2].map((index) =>
    fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8").replace(/\s+/g, ""),
  );
  return zlib.gunzipSync(Buffer.from(parts.join(""), "base64")).toString("utf8");
}

function snippet(source: string, needle: string, radius = 700) {
  const index = source.indexOf(needle);
  if (index < 0) return `NOT_FOUND:${needle}`;
  return source.slice(Math.max(0, index - radius), Math.min(source.length, index + needle.length + radius));
}

describe("diagnostic canonical v42 source", () => {
  it("prints the exact sample resource implementation", () => {
    const source = canonicalSource();
    const needles = [
      "MAJU close-up",
      "Motion teste 05s",
      "upload_look_azul.png",
      "DNA MAJU canônico",
      "MAJU editorial 01",
      "const assets",
      "let assets",
      "function render",
      "function filtered",
    ];
    const output = needles.map((needle) => `\n=== ${needle} ===\n${snippet(source, needle)}`).join("\n");
    throw new Error(output);
  });
});
