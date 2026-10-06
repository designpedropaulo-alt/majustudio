import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

describe("temporary v42 canonical handler diagnostic", () => {
  it("prints canonical handler context", () => {
    const encoded = [0,1,2]
      .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\\s+/g, ""))
      .join("");
    const html = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
    const targets = ["send","nodeGenerateArrow","openCanvas","addPrompt","uploadBtn","modeSummary","nodeSettingsBtn"];
    const report = {};
    for (const target of targets) {
      const hits = [];
      let at = 0;
      while ((at = html.indexOf(target, at)) >= 0 && hits.length < 12) {
        hits.push(html.slice(Math.max(0, at - 300), Math.min(html.length, at + 600)).replace(/\\s+/g, " "));
        at += target.length;
      }
      report[target] = hits;
    }
    throw new Error("V42_HANDLER_DIAGNOSTIC=" + JSON.stringify(report));
  });
});
