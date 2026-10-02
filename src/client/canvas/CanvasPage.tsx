import type { Project } from "../../shared/projects";
import { CanvasPage as LegacyCanvasPage } from "../CanvasPage";
import { CanvasMainComposer } from "./CanvasMainComposer";

type Theme = "light" | "dark";
type Props = { project: Project; theme: Theme; onTheme: () => void; onExit: () => void };

export function CanvasPage(props: Props) {
  return (
    <div className="canvasPageWithComposer">
      <LegacyCanvasPage {...props} />
      <CanvasMainComposer />
    </div>
  );
}
