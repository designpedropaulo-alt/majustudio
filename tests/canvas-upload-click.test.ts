import fs from "node:fs";
import { expect, test } from "vitest";

test("empty upload card exposes the existing file picker button as full-card hit target", () => {
  const css = fs.readFileSync("src/client/canvas-v4-studio-fixes.css", "utf8");
  expect(css).toMatch(/canvasNode-upload:has\(\.canvasMediaEmpty\) \.canvasActionRow/);
  expect(css).toMatch(/display:block !important/);
  expect(css).toMatch(/inset:0 !important/);
  expect(css).toMatch(/cursor:pointer !important/);
});
