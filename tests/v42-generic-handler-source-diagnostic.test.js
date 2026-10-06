import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

describe("temporary v42 generic handler diagnostic", () => {
  it("prints multiref click tail", () => {
    const encoded = [0,1,2]
      .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\\s+/g, ""))
      .join("");
    const lines = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8").split("\n");
    const start = 2843, end = 2872;
    throw new Error("V42_MULTIREF_TAIL=" + lines.slice(start - 1, end)
      .map((line, index) => `${start + index}: ${line}`).join("\\n"));
  });
});
