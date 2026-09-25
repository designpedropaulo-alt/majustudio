import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import type { LibraryAsset } from "../shared/library";
import type { Project } from "../shared/projects";
import { LibraryPage } from "./LibraryPage";
import { DNAPage } from "./DNAPage";
import { CanvasPage } from "./CanvasPage";
import { AgentControl } from "./AgentControl";
import "./styles.css";
import "./projects.css";

type Theme = "light" | "dark";
type Page = "home" | "projects" | "library" | "dna" | "canvas";
type ProjectModal = { mode: "create" } | { mode: "rename"; project: Project } | null;
type ProjectFilter = "all" | "recent";
type DnaSummary = {
  authorities?: Record<string, LibraryAsset[]>;
  identityBoard?: LibraryAsset | null;
};
type StoredNavigation = { page: Page; projectId: string | null };

const NAVIGATION_KEY = "majustudio-navigation-v1";
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function readStoredNavigation(): StoredNavigation {
  try {
    const parsed = JSON.parse(localStorage.getItem(NAVIGATION_KEY) || "null") as Partial<StoredNavigation> | null;
    const allowed: Page[] = ["home", "projects", "library", "dna", "canvas"];
    const page = parsed && allowed.includes(parsed.page as Page) ? parsed.page as Page : "home";
    return { page, projectId: typeof parsed?.projectId === "string" ? parsed.projectId : null };
  } catch {
    return { page: "home", projectId: null };
  }
}

function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("majustudio-theme") === "dark" ? "dark" : "light"
  );
  const [page, setPage] = useState<Page>("home");
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [navigationReady, setNavigationReady] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("majustudio-theme", theme);
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    const stored = readStoredNavigation();
    if (stored.page !== "canvas" || !stored.projectId) {
      setPage(stored.page === "canvas" ? "projects" : stored.page);
      setNavigationReady(true);
      return () => { cancelled = true; };
    }

    void fetch(`/api/projects/${stored.projectId}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("project_not_found");
        return response.json() as Promise<{ project: Project }>;
      })
      .then(({ project }) => {
        if (cancelled) return;
        setActiveProject(project);
        setPage("canvas");
      })
      .catch(() => {
        if (!cancelled) setPage("projects");
      })
      .finally(() => {
        if (!cancelled) setNavigationReady(true);
      });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!navigationReady) return;
    const next: StoredNavigation = {
      page: page === "canvas" && !activeProject ? "projects" : page,
      projectId: page === "canvas" ? activeProject?.id ?? null : null,
    };
    localStorage.setItem(NAVIGATION_KEY, JSON.stringify(next));
  }, [activeProject, navigationReady, page]);

  const toggleTheme = () => setTheme((current) => current === "dark" ? "light" : "dark");
  const openProject = (project: Project) => {
    setActiveProject(project);
    setPage("canvas");
  };
  const leaveCanvas = () => {
    setActiveProject(null);
    setPage("projects");
  };

  if (!navigationReady) return null;

  if (page === "canvas" && activeProject) {
    return (
      <>
        <CanvasPage
          project={activeProject}
          theme={theme}
          onTheme={toggleTheme}
          onExit={leaveCanvas}
        />
        <div className="canvasAgentControlMount"><AgentControl /></div>
      </>
    );
  }

  return (
    <div className="shell">
      <Header
        theme={theme}
        page={page}
        onTheme={toggleTheme}
        onPage={(next) => {
          setActiveProject(null);
          setPage(next);
        }}
      />

      {page === "home" && <Home onProjects={() => setPage("projects")} onLibrary={() => setPage("library")} onDna={() => setPage("dna")} onOpenProject={openProject} />}
      {page === "projects" && <ProjectsPage onOpen={openProject} />}
      {page === "library" && <LibraryPage />}
      {page === "dna" && <DNAPage />}

      <nav className="mobileNav" aria-label="Navegação móvel">
        <button className={page === "home" ? "active" : ""} type="button" onClick={() => setPage("home")}>Home</button>
        <button className={page === "projects" ? "active" : ""} type="button" onClick={() => setPage("projects")}>Projetos</button>
        <button className={page === "library" ? "active" : ""} type="button" onClick={() => setPage("library")}>Biblioteca</button>
        <button className={page === "dna" ? "active" : ""} type="button" onClick={() => setPage("dna")}>DNA</button>
      </nav>

      <footer className="footerNote">MAJUSTUDIO</footer>
    </div>
  );
}

function Header({
  theme,
  page,
  onTheme,
  onPage,
}: {
  theme: Theme;
  page: Page;
  onTheme: () => void;
  onPage: (page: Page) => void;
}) {
  return (
    <header className="header">
      <button className="brand brandButton" type="button" onClick={() => onPage("home")}>MAJUSTUDIO</button>

      <nav className="nav" aria-label="Navegação principal">
        <button className={page === "home" ? "active" : ""} type="button" onClick={() => onPage("home")}>Home</button>
        <button className={page === "projects" ? "active" : ""} type="button" onClick={() => onPage("projects")}>Projetos</button>
        <button className={page === "library" ? "active" : ""} type="button" onClick={() => onPage("library")}>Biblioteca</button>
        <button className={page === "dna" ? "active" : ""} type="button" onClick={() => onPage("dna")}>DNA Maju</button>
      </nav>

      <div className="headerRight">
        <button
          className="themeToggle"
          type="button"
          aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
          aria-pressed={theme === "dark"}
          onClick={onTheme}
        >
          <span className="themeKnob" aria-hidden="true">{theme === "dark" ? "☾" : "☼"}</span>
        </button>

        <div className="profile">
          <div className="avatar" aria-hidden="true" />
          <span>majuandrade</span>
        </div>
      </div>
    </header>
  );
}

function Home({
  onProjects,
  onLibrary,
  onDna,
  onOpenProject,
}: {
  onProjects: () => void;
  onLibrary: () => void;
  onDna: () => void;
  onOpenProject: (project: Project) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [dna, setDna] = useState<DnaSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch("/api/projects").then((response) => response.ok ? response.json() as Promise<{ projects: Project[] }> : Promise.reject()),
      fetch("/api/library").then((response) => response.ok ? response.json() as Promise<{ assets: LibraryAsset[] }> : Promise.reject()),
      fetch("/api/dna/maju").then((response) => response.ok ? response.json() as Promise<{ profile: DnaSummary }> : Promise.reject()),
    ]).then(([projectData, libraryData, dnaData]) => {
      if (cancelled) return;
      setProjects(projectData.projects);
      setAssets(libraryData.assets);
      setDna(dnaData.profile);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const latestProject = projects[0] ?? null;
  const recentAssets = assets.filter((asset) => asset.kind === "generated_image" || asset.kind === "video").slice(0, 3);
  const authorityCount = Object.values(dna?.authorities ?? {}).reduce((sum, group) => sum + group.length, 0) + (dna?.identityBoard ? 1 : 0);

  return (
    <main>
      <section className="hero">
        <div className="kicker"><span className="dot" /> CREATIVE AI STUDIO</div>
        <h1>Crie com menos ruído. Controle mais.</h1>
        <p>Um espaço visual para transformar referências em imagens, projetos e identidade — com a MAJU no centro do processo.</p>

        <div className="composer">
          <textarea aria-label="Criação pelo Canvas" readOnly value="A criação acontece dentro do Canvas do projeto, onde texto, referências e DNA ficam conectados ao fluxo oficial." />
          <div className="composerFooter">
            <div className="toolRow"><span className="pill">Canvas oficial</span><span className="pill">DNA Maju</span></div>
            <button className="createBtn" type="button" onClick={() => latestProject ? onOpenProject(latestProject) : onProjects()}>{latestProject ? "Continuar no Canvas →" : "Criar projeto →"}</button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="sectionHead">
          <div><div className="eyebrow">CONTINUE CRIANDO</div><h2>Seu trabalho recente</h2></div>
          <button className="textLink" type="button" onClick={onProjects}>Ver todos →</button>
        </div>

        <div className="gridMain">
          {latestProject ? (
            <button className="card big homeActionCard" type="button" onClick={() => onOpenProject(latestProject)}>
              <div><div className="cardTitle">{latestProject.name}</div><div className="cardSub">Projeto mais recente · atualizado {formatDate(latestProject.updatedAt)}</div></div>
              <div className="projectPreview" aria-label={`Abrir ${latestProject.name}`} />
            </button>
          ) : (
            <button className="card big homeActionCard" type="button" onClick={onProjects}>
              <div><div className="cardTitle">Seu primeiro projeto</div><div className="cardSub">Crie um projeto para começar a montar o Canvas.</div></div>
              <div className="projectPreview" aria-hidden="true" />
            </button>
          )}

          <button className="card homeActionCard" type="button" onClick={onLibrary}>
            <div><div className="cardTitle">Biblioteca</div><div className="cardSub">Imagens geradas, vídeos e identidade.</div></div>
            <div><div className="stat">{assets.length}</div><div className="miniMeta"><span>{assets.length === 1 ? "asset" : "assets"}</span><span>Abrir</span></div></div>
          </button>

          <button className="card homeActionCard" type="button" onClick={onDna}>
            <div><div className="cardTitle">DNA Maju</div><div className="cardSub">Identidade visual, rosto, corpo e autoridades.</div></div>
            <div><div className="stat">{authorityCount}</div><div className="miniMeta"><span>autoridades visuais</span><span>Abrir</span></div></div>
          </button>
        </div>
      </section>

      <section className="section">
        <div className="sectionHead">
          <div><div className="eyebrow">RECENTES</div><h2>Últimas criações</h2></div>
          <button className="textLink" type="button" onClick={onLibrary}>Abrir biblioteca →</button>
        </div>

        {recentAssets.length ? (
          <div className="activity">
            {recentAssets.map((asset) => (
              <article className="activityCard" key={asset.id}>
                {asset.kind === "video" ? (
                  <video className="thumb" src={asset.url} muted playsInline preload="metadata" style={{ width: "100%", objectFit: "cover", display: "block" }} />
                ) : (
                  <img className="thumb" src={asset.url} alt="" style={{ width: "100%", objectFit: "cover", display: "block" }} />
                )}
                <span className="tag">{asset.kind === "video" ? "Vídeo" : "Imagem"}</span>
                <h3>{asset.name}</h3>
                <div className="cardSub">{formatDate(asset.createdAt)}</div>
              </article>
            ))}
          </div>
        ) : (
          <div className="libraryState"><strong>Nenhuma criação ainda.</strong><span>As gerações concluídas aparecerão aqui automaticamente.</span></div>
        )}
      </section>
    </main>
  );
}

function ProjectsPage({ onOpen }: { onOpen: (project: Project) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>("all");
  const [modal, setModal] = useState<ProjectModal>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function loadProjects() {
    const response = await fetch("/api/projects");
    if (!response.ok) throw new Error("load_failed");
    const data = await response.json() as { projects: Project[] };
    setProjects(data.projects);
    return data.projects;
  }

  useEffect(() => { loadProjects().catch(() => setError("Não foi possível carregar os projetos.")); }, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const recentCutoff = Date.now() - RECENT_WINDOW_MS;
    return projects.filter((project) => {
      const queryOk = !normalized || project.name.toLowerCase().includes(normalized);
      const recentOk = projectFilter === "all" || new Date(project.updatedAt).getTime() >= recentCutoff;
      return queryOk && recentOk;
    });
  }, [projectFilter, projects, query]);

  function openCreate() { setName(""); setError(""); setModal({ mode: "create" }); }
  function openRename(project: Project) { setName(project.name); setOpenMenu(null); setError(""); setModal({ mode: "rename", project }); }

  async function submit() {
    const normalized = name.trim();
    if (!normalized || !modal) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(modal.mode === "create" ? "/api/projects" : `/api/projects/${modal.project.id}`, {
        method: modal.mode === "create" ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: normalized }),
      });
      if (!response.ok) throw new Error("save_failed");
      const payload = await response.json() as { project?: Project };
      const nextProjects = await loadProjects();
      setModal(null);
      if (modal.mode === "create") {
        const created = payload.project ?? nextProjects.find((project) => project.name === normalized);
        if (created) onOpen(created);
      }
    } catch { setError("Não foi possível salvar o projeto."); }
    finally { setBusy(false); }
  }

  async function remove(project: Project) {
    setOpenMenu(null);
    if (!window.confirm(`Excluir “${project.name}”?`)) return;
    const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    if (!response.ok) { setError("Não foi possível excluir o projeto."); return; }
    await loadProjects();
  }

  return (
    <main className="projectsPage">
      <section className="projectsHead">
        <div><div className="eyebrow">PROJETOS</div><h1>Seu espaço de criação.</h1><p>Abra, organize e continue exatamente de onde parou.</p></div>
        <button className="primaryButton" type="button" onClick={openCreate}>＋ Novo projeto</button>
      </section>

      <div className="projectsToolbar">
        <input className="projectsSearch" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar projetos..." aria-label="Buscar projetos" />
        <div className="projectsFilters"><button className={`filterButton ${projectFilter === "all" ? "active" : ""}`} type="button" onClick={() => setProjectFilter("all")}>Todos</button><button className={`filterButton ${projectFilter === "recent" ? "active" : ""}`} type="button" onClick={() => setProjectFilter("recent")}>Recentes</button></div>
      </div>

      {error && <div className="errorBanner">{error}</div>}

      <section className="projectsGrid">
        {filtered.map((project, index) => (
          <article className="projectCardCompact" key={project.id}>
            <button className={`projectThumb tone${(index % 6) + 1}`} type="button" aria-label={`Abrir ${project.name}`} onClick={() => onOpen(project)} />
            <button className="projectInfo" type="button" onClick={() => onOpen(project)}><span className="projectBadge">Projeto</span><span className="projectName">{project.name}</span><span className="projectMeta">Atualizado {formatDate(project.updatedAt)}</span></button>
            <div className="projectMenuWrap">
              <button className="projectMenuButton" type="button" aria-label={`Opções de ${project.name}`} onClick={() => setOpenMenu((current) => current === project.id ? null : project.id)}>
                <span className="menuDotsVertical" aria-hidden="true"><i /><i /><i /></span>
              </button>
              {openMenu === project.id && <div className="projectMenu"><button type="button" onClick={() => openRename(project)}>Renomear</button><button className="danger" type="button" onClick={() => remove(project)}>Excluir</button></div>}
            </div>
          </article>
        ))}
        {projectFilter === "all" && <button className="newProjectCard" type="button" onClick={openCreate}><span className="newProjectPlus">＋</span><strong>Novo projeto</strong><span>Comece em branco.</span></button>}
      </section>

      {filtered.length === 0 && <div className="noResults">{query ? `Nenhum projeto encontrado para “${query}”.` : "Nenhum projeto recente nos últimos 7 dias."}</div>}

      {modal && (
        <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="project-modal-title">
            <h2 id="project-modal-title">{modal.mode === "create" ? "Novo projeto" : "Renomear projeto"}</h2>
            <p>{modal.mode === "create" ? "Dê um nome. Você poderá renomear depois." : "Escolha o novo nome do projeto."}</p>
            <input autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && name.trim() && !busy) submit(); if (event.key === "Escape") setModal(null); }} placeholder="Ex.: Editorial Outono" />
            <div className="modalActions"><button className="secondaryButton" type="button" onClick={() => setModal(null)} disabled={busy}>Cancelar</button><button className="primaryButton" type="button" onClick={submit} disabled={!name.trim() || busy}>{busy ? "Salvando..." : modal.mode === "create" ? "Criar projeto" : "Salvar"}</button></div>
          </div>
        </div>
      )}
    </main>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "agora";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(date);
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);