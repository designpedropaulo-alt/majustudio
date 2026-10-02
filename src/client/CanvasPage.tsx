import { useEffect, useMemo } from "react";
import type { Project } from "../shared/projects";

type Theme = "light" | "dark";
type Props = { project: Project; theme: Theme; onTheme: () => void; onExit: () => void };
const V42_BACK_MESSAGE = "majustudio:v42-back";

export function CanvasPage({ project, onExit }: Props) {
  const src = useMemo(() => {
    const target = new URL("/canvas-v42-preview.html", window.location.origin);
    target.searchParams.set("projectId", project.id);
    target.searchParams.set("embedded", "1");
    return `${target.pathname}${target.search}`;
  }, [project.id]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== V42_BACK_MESSAGE) return;
      onExit();
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onExit]);

  return (
    <iframe
      title="Canvas v42"
      src={src}
      style={{ display: "block", width: "100vw", height: "100vh", border: 0, background: "#000" }}
    />
  );
}
