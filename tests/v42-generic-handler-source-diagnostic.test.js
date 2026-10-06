import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";

describe("temporary v42 generic handler diagnostic", () => {
  it("prints exact canonical generic handler blocks", () => {
    const encoded = [0,1,2]
      .map((i) => fs.readFileSync(`public/v42-approved/source-0${i}.b64`, "utf8").replace(/\\s+/g, ""))
      .join("");
    const lines = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8").split("\n");
    const ranges = [[2428,2485],[2738,2788],[2838,2880],[3624,3660]];
    const blocks = ranges.map(([start,end]) => ({
      range: `${start}-${end}`,
      text: lines.slice(start - 1, end).map((line, index) => `${start + index}: ${line}`).join("\\n"),
    }));
    throw new Error("V42_GENERIC_HANDLER_BLOCKS=" + JSON.stringify(blocks));
  });
});
