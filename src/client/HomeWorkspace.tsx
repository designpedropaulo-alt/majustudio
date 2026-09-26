import { useEffect, useMemo, useState } from "react";
import type { LibraryAsset } from "../shared/library";
import type { Project } from "../shared/projects";
import "./home-workspace.css";

type Props = {
  onProjects: () => void;
  onLibrary: () => void;
  onDna: () => void;
  onOpenProject: (project: Project) => void;
  onNewCanvas: () => Promise<void>;
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "agora";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(date);
}

export function HomeWorkspace({ onProjects, onLibrary, onDna, onOpenProject, onNewCanvas }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch("/api/projects").then((response) => response.ok ? response.json() as Promise<{ projects: Project[] }> : Promise.reject()),
      fetch("/api/library").then((response) => response.ok ? response.json() as Promise<{ assets: LibraryAsset[] }> : Promise.reject()),
    ]).then(([projectData, libraryData]) => {
      if (cancelled) return;
      setProjects(projectData.projects);
      setAssets(libraryData.assets);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const recentProjects = projects.slice(0, 3);
  const recentImage = useMemo(
    () => assets.find((asset) => asset.kind === "generated_image") ?? null,
    [assets],
  );
  const latestProject = recentProjects[0] ?? null;

  async function startNewCanvas() {
    if (creating) return;
    setCreating(true);
    setActionError("");
    try {
      await onNewCanvas();
    } catch {
      setActionError("Não foi possível criar uma nova tela.");
    } finally {
      setCreating(false);
    }
  }

  function startGenerating() {
    if (latestProject) {
      onOpenProject(latestProject);
      return;
    }
    void startNewCanvas();
  }

  return (
    <main className="homeWorkspace">
      <section className="homeWorkspaceHero">
        <p className="homeWorkspaceEyebrow">MAJUSTUDIO</p>
        <h1>Sua criatividade, <em>seu espaço de trabalho.</em></h1>
        <div className="homeModeSwitch" aria-label="Modo da home">
          <button type="button" onClick={startGenerating}>Gerar</button>
          <button className="active" type="button" onClick={onProjects}>Tela</button>
        </div>
        {actionError && <div className="errorBanner">{actionError}</div>}
      </section>

      <section className="homeCanvasSection" aria-label="Telas recentes">
        <div className="homeCanvasHead">
          <span>Telas recentes</span>
          <button type="button" onClick={onProjects}>Ver todas</button>
        </div>
        <div className="homeCanvasRail">
          <button className="homeCanvasCard homeCanvasCardNew" type="button" onClick={() => void startNewCanvas()} disabled={creating}>
            <span className="homeCanvasPlus">＋</span>
            <strong>{creating ? "Criando..." : "Nova tela"}</strong>
            <small>Comece em branco</small>
          </button>

          {recentProjects.map((project, index) => (
            <button className="homeCanvasCard" type="button" key={project.id} onClick={() => onOpenProject(project)}>
              <span className={`homeCanvasPreview tone${(index % 3) + 1}`}>
                {index === 2 && recentImage ? <img src={recentImage.url} alt="" /> : <i />}
              </span>
              <strong>{project.name}</strong>
              <small>Atualizado {formatDate(project.updatedAt)}</small>
            </button>
          ))}

          {!recentProjects.length && (
            <div className="homeCanvasEmpty">Seus projetos aparecerão aqui assim que você criar a primeira tela.</div>
          )}
        </div>
      </section>

      <section className="homeLaunchBar">
        <div>
          <strong>Comece com uma ideia.</strong>
          <span>Abra uma tela e conecte texto, referências e DNA no Canvas.</span>
        </div>
        <button type="button" aria-label="Abrir Canvas" onClick={() => latestProject ? onOpenProject(latestProject) : void startNewCanvas()}>→</button>
      </section>

      <div className="homeQuickLinks">
        <button type="button" onClick={onLibrary}>Biblioteca <span>{assets.length}</span></button>
        <button type="button" onClick={onDna}>DNA MAJU <span>Identidade</span></button>
      </div>
    </main>
  );
}
