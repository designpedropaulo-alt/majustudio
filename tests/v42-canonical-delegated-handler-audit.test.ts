import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

function canonicalHtml() {
  const b64 = ["source-00.b64", "source-01.b64", "source-02.b64"]
    .map((name) => fs.readFileSync(`public/v42-approved/${name}`, "utf8").replace(/\s+/g, ""))
    .join("");
  return gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
}

function contexts(html: string, term: string, radius = 700, max = 10) {
  const out: string[] = [];
  let from = 0;
  while (out.length < max) {
    const index = html.indexOf(term, from);
    if (index < 0) break;
    out.push(
      html
        .slice(Math.max(0, index - radius), Math.min(html.length, index + term.length + radius))
        .replace(/\s+/g, " "),
    );
    from = index + term.length;
  }
  return out;
}

describe("v42 canonical delegated handler audit", () => {
  it("prints canonical binding contexts for runtime-owned delegated controls", () => {
    const html = canonicalHtml();
    const report = [
      "V42_CANONICAL_HANDLER_AUDIT",
      ...[
        ".multiRefFloatingAdd",
        ".multiRefAddSolo",
        ".nodePreview",
        "[data-menu]",
        "[data-tool]",
        "dataset.menu",
        "dataset.tool",
        "addEventListener('click'",
        'addEventListener("click"',
      ].flatMap((term) => [
        `TERM ${term}`,
        ...contexts(html, term).map((ctx, i) => `[${i + 1}] ${ctx}`),
      ]),
    ].join("\n");
    throw new Error(report);
  });
});
