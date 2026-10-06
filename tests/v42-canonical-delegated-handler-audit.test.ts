import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

function canonicalHtml() {
  const b64 = ["source-00.b64", "source-01.b64", "source-02.b64"]
    .map((name) => fs.readFileSync(`public/v42-approved/${name}`, "utf8").replace(/\s+/g, ""))
    .join("");
  return gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
}

function around(html: string, term: string, radius = 5000) {
  const index = html.indexOf(term);
  return index < 0 ? "NOT_FOUND" : html.slice(Math.max(0, index - radius), Math.min(html.length, index + term.length + radius)).replace(/\s+/g, " ");
}

describe("v42 canonical delegated handler audit", () => {
  it("prints exact multiref binding context", () => {
    const html = canonicalHtml();
    const terms = [
      "if(isMultiRefNode)",
      "renderRefs=()=>",
      "multiRefFloatingAdd",
      "multiRefAddSolo",
      "refs.push",
      "refs=[]",
    ];
    throw new Error([
      "V42_CANONICAL_MULTIREF_JS_AUDIT",
      ...terms.flatMap((term) => [`TERM ${term}`, around(html, term)]),
    ].join("\n"));
  });
});
