import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

describe("temporary v42 generic handler diagnostic", () => {
  it("prints canonical generic handler lines", () => {
    const encoded = [0,1,2]
      .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\\s+/g, ""))
      .join("");
    const html = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
    const lines = html.split("\n");
    const needles = [
      "bindQuickActions",
      "data-menu",
      "data-tool",
      "multiRefFloatingAdd",
      "multiRefAddSolo",
      "nodePreview",
      "uploadReady",
      "multiref",
      "standardMedia",
    ];
    const report = {};
    for (const needle of needles) {
      report[needle] = lines
        .map((line, index) => ({ line: index + 1, text: line.trim() }))
        .filter((item) => item.text.includes(needle))
        .filter((item) => /click|addEventListener|onclick|closest|querySelector|data-menu|data-tool|bindQuickActions|multiRefFloatingAdd|multiRefAddSolo/.test(item.text))
        .slice(0, 30);
    }
    throw new Error("V42_GENERIC_HANDLER_LINES=" + JSON.stringify(report));
  });
});
