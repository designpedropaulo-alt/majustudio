import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

describe("temporary v42 canonical handler diagnostic", () => {
  it("prints canonical target lines", () => {
    const encoded = [0,1,2]
      .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\\s+/g, ""))
      .join("");
    const html = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
    const lines = html.split("\n");
    const targets = ["send","nodeGenerateArrow","openCanvas","addPrompt","uploadBtn","modeSummary","nodeSettingsBtn"];
    const report = {};
    for (const target of targets) {
      report[target] = lines
        .map((line, index) => ({ line: index + 1, text: line.trim() }))
        .filter((item) => item.text.includes(target))
        .slice(0, 20);
    }
    throw new Error("V42_HANDLER_LINES=" + JSON.stringify(report));
  });
});
