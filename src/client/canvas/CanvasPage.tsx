import { useState } from "react";
import type { Project } from "../../shared/projects";
import { CanvasPage as LegacyCanvasPage } from "../CanvasPage";
import { CanvasMainComposer } from "./CanvasMainComposer";

type Theme = "light" | "dark";
type Props = { project: Project; theme: Theme; onTheme: () => void; onExit: () => void };

export function CanvasPage(props: Props) {
  const [revision, setRevision] = useState(0);
  const [composerBusy, setComposerBusy] = useState(false);

  const refreshCanvas = () => setRevision((current) => current + 1);
  const reserveAndReload = async () => {
    refreshCanvas();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 320));
  };

  return (
    <div className={`canvasPageWithComposer ${composerBusy ? "composerBusy" : ""}`}>
      <LegacyCanvasPage key={`${props.project.id}:${revision}`} {...props} />
      <CanvasMainComposer
        projectId={props.project.id}
        onCanvasReserved={reserveAndReload}
        onCanvasChanged={refreshCanvas}
        onBusyChange={setComposerBusy}
      />
    </div>
  );
}
