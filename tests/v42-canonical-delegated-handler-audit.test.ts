import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

function canonicalHtml() {
  const b64 = ["source-00.b64", "source-01.b64", "source-02.b64"]
    .map((name) => fs.readFileSync(`public/v42-approved/${name}`, "utf8").replace(/\s+/g, ""))
    .join("");
  return gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
}

function around(html: string, term: string, radius = 1800) {
  const index = html.indexOf(term);
  return index < 0 ? "NOT_FOUND" : html.slice(Math.max(0, index - radius), Math.min(html.length, index + term.length + radius)).replace(/\s+/g, " ");
}

describe("v42 canonical delegated handler audit", () => {
  it("prints exact JS binding contexts for remaining delegated runtime controls", () => {
    const html = canonicalHtml();
    const terms = [
      "function bindQuickActions(node)",
      "type==='upload'",
      "type === 'upload'",
      "multiRefAddSolo",
      "multiRefFloatingAdd",
      "nodePreview.addEventListener",
      "querySelector('.nodePreview')",
      "querySelector(\".nodePreview\")",
      "openSelectorFor",
      "fileInput",
      "uploadInput",
    ];
    throw new Error([
      "V42_CANONICAL_DELEGATED_JS_AUDIT",
      ...terms.flatMap((term) => [`TERM ${term}`, around(html, term)]),
    ].join("\n"));
  });
});
