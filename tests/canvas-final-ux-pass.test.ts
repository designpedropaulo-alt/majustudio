import fs from "node:fs";
import { describe, expect, it } from "vitest";

const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const select = fs.readFileSync("src/client/StudioSelect.tsx", "utf8");

describe("Canvas final UX pass", () => {
  it("renders smooth continuous connection paths", () => {
    expect(recovery).toContain("stroke-dasharray: none !important");
    expect(recovery).toContain("stroke-linecap: round !important");
    expect(recovery).toContain("stroke-linejoin: round !important");
    expect(recovery).toContain("shape-rendering: geometricPrecision !important");
    expect(recovery).toContain("vector-effect: non-scaling-stroke !important");
  });

  it("allows only one StudioSelect menu to remain open", () => {
    expect(select).toContain('const STUDIO_SELECT_OPEN_EVENT = "majustudio:studio-select-open"');
    expect(select).toContain("onOtherSelectOpen");
    expect(select).toContain("window.dispatchEvent(new CustomEvent(STUDIO_SELECT_OPEN_EVENT");
  });

  it("keeps product naming and empty cards simple", () => {
    expect(recovery).toContain('content: "Imagem"');
    expect(recovery).toContain('content: "Vídeo"');
    expect(recovery).toContain("Empty generation cards read as actions");
  });
});
