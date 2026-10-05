import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const encoded = [0,1,2]
  .map((index) => readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8").replace(/\s+/g, ""))
  .join("");
const html = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");

function snippet(label, needle, radius = 900) {
  const at = html.indexOf(needle);
  console.log(`\n===== ${label} =====`);
  if (at < 0) {
    console.log(`NOT FOUND: ${needle}`);
    return;
  }
  console.log(html.slice(Math.max(0, at - radius), Math.min(html.length, at + needle.length + radius)));
}

snippet("FILTERED", "function filtered", 1200);
snippet("OPEN SELECTOR", "function openSelectorFor", 1400);
snippet("PLUS CLICK", "plus.addEventListener", 1000);
snippet("OPEN CANVAS ACTION", "openCanvas.addEventListener", 1600);
snippet("ADD PROMPT ACTION", "addPrompt.addEventListener", 1600);
snippet("SELECT ASSET", "function selectAsset", 1400);
snippet("CREATE NODE", "function createNode", 1600);
