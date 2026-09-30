import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("empty upload card exposes the existing file picker button as full-card hit target", () => {
  const css = fs.readFileSync("src/client/canvas-v4-studio-fixes.css", "utf8");
  assert.match(css, /canvasNode-upload:has\(\.canvasMediaEmpty\) \.canvasActionRow/);
  assert.match(css, /display:block !important/);
  assert.match(css, /inset:0 !important/);
  assert.match(css, /cursor:pointer !important/);
});
