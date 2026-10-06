import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

function approvedHtml() {
  const encoded = [0, 1, 2]
    .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\s+/g, ""))
    .join("");
  return gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
}

function snippetAround(source: string, needle: string, radius = 700) {
  const index = source.indexOf(needle);
  if (index < 0) return { index, snippet: "NOT_FOUND" };
  return {
    index,
    snippet: source.slice(Math.max(0, index - radius), Math.min(source.length, index + radius)),
  };
}

describe("v42 settings click runtime proof", () => {
  it("prints canonical and materialized modeSummary evidence", () => {
    const canonical = approvedHtml();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v42-settings-proof-"));
    const output = path.join(dir, "canvas-v42-preview.html");
    try {
      execFileSync(process.execPath, ["scripts/materialize-v42-production.mjs", output], { stdio: "pipe" });
      const materialized = fs.readFileSync(output, "utf8");
      const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");

      const evidence = {
        canonicalModeSummary: snippetAround(canonical, 'id="modeSummary"'),
        canonicalListener: snippetAround(canonical, "modeSummary.addEventListener"),
        materializedModeSummary: snippetAround(materialized, 'id="modeSummary"'),
        materializedListener: snippetAround(materialized, "modeSummary.addEventListener"),
        materializedHasRuntimeModule: materialized.includes("/assets/croqui-runtime.js?v="),
        settingsHasDelegatedSelector: settings.includes("#modeSummary,#nodeSettingsBtn,.modeBtn,.nodeSettingsBtn"),
        settingsHasDocumentClick: settings.includes('document.addEventListener("click"'),
      };

      throw new Error("V42_SETTINGS_CLICK_PROOF\n" + JSON.stringify(evidence, null, 2));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
