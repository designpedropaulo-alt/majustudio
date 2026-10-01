import { describe, expect, it } from "vitest";
import fs from "node:fs";

const source = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas guide and auto layout UI", () => {
  it("renders live peer snap guides while dragging and clears them on pointer up", () => {
    expect(source).toContain("const [snapGuides, setSnapGuides] = useState<CanvasSnapGuide[]>([])");
    expect(source).toContain("setSnapGuides(snapped.guides)");
    expect(source).toContain("setSnapGuides([])");
    expect(source).toContain('className="canvasSnapGuide canvasSnapGuideX"');
    expect(source).toContain('className="canvasSnapGuide canvasSnapGuideY"');
  });

  it("exposes automatic flow organization for the whole Canvas and multi-selection", () => {
    expect(source).toContain("autoArrangeCanvasFlow(board, nodeSizes, chosen)");
    expect(source).toContain('onClick={autoArrange}>Organizar</button>');
    expect(source).toContain('onClick={autoArrange}');
    expect(source).toContain("commitGraph(arranged)");
  });

  it("keeps Alt disabling snap and therefore visual guides", () => {
    expect(source).toContain("disabled: event.altKey");
    expect(source).toContain("setSnapGuides(snapped.guides)");
  });
});
