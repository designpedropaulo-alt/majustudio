import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import type { Project } from "../shared/projects";
import { LibraryPage } from "./LibraryPage";
import { DNAPage } from "./DNAPage";
import { CanvasPage } from "./CanvasPage";
import { HomeWorkspace } from "./HomeWorkspace";
import "./styles.css";
import "./projects.css";

type Theme = "light" | "dark";
type Page = "home" | "projects" | "library" | "dna" | "canvas";
type ProjectModal = { mode: "create" } | { mode: "rename"; project: Project } | null;
type ProjectFilter = "all" | "recent";
type ProjectSort = "updated-desc" | "created-desc" | "name-asc" | "name-desc";
type StoredNavigation = { page: Page; projectId: string | null };
type ProjectPreview = { url: string; mediaKind: "image" | "video" };

const NAVIGATION_KEY = "majustudio-navigation-v1";
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const V42_BACK_MESSAGE = "majustudio:v42-back";

export function sortProjects(projects: Project[], sort: ProjectSort) {
  return [...projects].sort((a, b) => {
    if (sort === "name-asc") return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    if (sort === "name-desc") return b.name.localeCompare(a.name, "pt-BR", { sensitivity: "base" });
    if (sort === "created-desc") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

async function createProject(name: string): Promise<Project> {
  const response = await fetch("/api/projects", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error("project_create_failed");
  const payload = await response.json() as { project?: Project };
  if (!payload.project) throw new Error("project_create_missing_payload");
  return payload.project;
}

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

function CanvasV42Frame({ projectId, onExit }: { projectId: string; onExit: () => void }) {
  const src = useMemo(() => {
    const target = new URL("/canvas-v42-preview.html", window.location.origin);
    target.searchParams.set("projectId", projectId);
    target.searchParams.set("embedded", "1");
    return `${target.pathname}${target.search}`;
  }, [projectId]);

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
    const legacy = new URLSearchParams(window.location.search).get("legacyCanvas") === "1";

    if (stored.page !== "canvas" || !stored.projectId) {
      setPage(stored.page === "canvas" ? "home" : stored.page);
      setNavigationReady(true);
      return () => { cancelled = true; };
    }

    if (!legacy) {
      setPage("home");
      setActiveProject(null);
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
  const createBlankCanvas = async () => {
    const project = await createProject("Nova tela");
    openProject(project);
  };
  const leaveCanvas = () => {
    setActiveProject(null);
    setPage("projects");
  };

  if (!navigationReady) return null;

  if (page === "canvas" && activeProject) {
    const legacy = new URLSearchParams(window.location.search).get("legacyCanvas") === "1";
    if (legacy) return <CanvasPage key={activeProject.id} project={activeProject} theme={theme} onTheme={toggleTheme} onExit={leaveCanvas} />;
    return <CanvasV42Frame projectId={activeProject.id} onExit={leaveCanvas} />;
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

      {page === "home" && (
        <HomeWorkspace
          onProjects={() => setPage("projects")}
          onLibrary={() => setPage("library")}
          onDna={() => setPage("dna")}
          onOpenProject={openProject}
          onNewCanvas={createBlankCanvas}
        />
      )}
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

function Header({ theme, page, onTheme, onPage }: { theme: Theme; page: Page; onTheme: () => void; onPage: (page: Page) => void }) {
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
        <button className="themeToggle" type="button" aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"} aria-pressed={theme === "dark"} onClick={onTheme}>
          <span className="themeKnob" aria-hidden="true">{theme === "dark" ? "☾" : "☼"}</span>
        </button>
        <div className="profile"><div className="avatar" aria-hidden="true" /><span>majuandrade</span></div>
      </div>
    </header>
  );
}

function ProjectsPage({ onOpen }: { onOpen: (project: Project) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [previews, setPreviews] = useState<Record<string, ProjectPreview>>({});
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>("all");
  const [projectSort, setProjectSort] = useState<ProjectSort>("updated-desc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [modal, setModal] = useState<ProjectModal>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function loadProjects() {
    const [response, previewResponse] = await Promise.all([
      fetch("/api/projects"),
      fetch("/api/projects/previews"),
    ]);
    if (!response.ok) throw new Error("load_failed");
    const data = await response.json() as { projects: Project[] };
    setProjects(data.projects);
    setSelectedIds((current) => new Set([...current].filter((id) => data.projects.some((project) => project.id === id))));

    if (previewResponse.ok) {
      const previewData = await previewResponse.json() as { previews?: Array<{ projectId: string; preview: ProjectPreview | null }> };
      setPreviews(Object.fromEntries((previewData.previews ?? []).flatMap((item) => item.preview ? [[item.projectId, item.preview]] : [])));
    } else {
      setPreviews({});
    }
    return data.projects;
  }

  useEffect(() => { loadProjects().catch(() => setError("Não foi possível carregar os projetos.")); }, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const recentCutoff = Date.now() - RECENT_WINDOW_MS;
    const visible = projects.filter((project) => {
      const queryOk = !normalized || project.name.toLowerCase().includes(normalized);
      const recentOk = projectFilter === "all" || new Date(project.updatedAt).getTime() >= recentCutoff;
      return queryOk && recentOk;
    });
    return sortProjects(visible, projectSort);
  }, [projectFilter, projectSort, projects, query]);

  const selectedCount = selectedIds.size;
  const allVisibleSelected = filtered.length > 0 && filtered.every((project) => selectedIds.has(project.id));

  function openCreate() { setName(""); setError(""); setModal({ mode: "create" }); }
  function openRename(project: Project) { setName(project.name); setOpenMenu(null); setError(""); setModal({ mode: "rename", project }); }
  function toggleSelected(projectId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(projectId)) next.delete(projectId); else next.add(projectId);
      return next;
    });
  }
  function toggleAllVisible() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) filtered.forEach((project) => next.delete(project.id));
      else filtered.forEach((project) => next.add(project.id));
      return next;
    });
  }

  async function submit() {
    const normalized = name.trim();
    if (!normalized || !modal) return;
    setBusy(true); setError("");
    try {
      if (modal.mode === "create") {
        const created = await createProject(normalized);
        await loadProjects();
        setModal(null);
        onOpen(created);
        return;
      }
      const response = await fetch(`/api/projects/${modal.project.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: normalized }) });
      if (!response.ok) throw new Error("save_failed");
      await loadProjects();
      setModal(null);
    } catch { setError("Não foi possível salvar o projeto."); }
    finally { setBusy(false); }
  }

  async function duplicate(project: Project) {
    if (duplicatingId) return;
    setOpenMenu(null);
    setDuplicatingId(project.id);
    setError("");
    try {
      const response = await fetch(`/api/projects/${project.id}/duplicate`, { method: "POST" });
      if (!response.ok) throw new Error("duplicate_failed");
      const payload = await response.json() as { project?: Project };
      if (!payload.project) throw new Error("duplicate_missing_payload");
      await loadProjects();
    } catch {
      setError("Não foi possível duplicar o projeto.");
    } finally {
      setDuplicatingId(null);
    }
  }

  async function remove(project: Project) {
    setOpenMenu(null);
    if (!window.confirm(`Excluir “${project.name}”?`)) return;
    const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    if (!response.ok) { setError("Não foi possível excluir o projeto."); return; }
    await loadProjects();
  }

  async function removeSelected() {
    if (!selectedCount || bulkBusy) return;
    const noun = selectedCount === 1 ? "projeto selecionado" : "projetos selecionados";
    if (!window.confirm(`Excluir ${selectedCount} ${noun}? Esta ação não pode ser desfeita.`)) return;
    setBulkBusy(true);
    setError("");
    const ids = [...selectedIds];
    const failures: string[] = [];
    for (const id of ids) {
      try {
        const response = await fetch(`/api/projects/${id}`, { method: "DELETE" });
        if (!response.ok && response.status !== 404) failures.push(id);
      } catch {
        failures.push(id);
      }
    }
    await loadProjects().catch(() => setError("Os projetos foram excluídos, mas a lista não pôde ser atualizada."));
    setSelectedIds(new Set(failures));
    if (failures.length) setError(`${failures.length} projeto(s) não puderam ser excluídos.`);
    setBulkBusy(false);
  }

  return (
    <main className="projectsPage">
      <section className="projectsHead">
        <div><div className="eyebrow">PROJETOS</div><h1>Seu espaço de criação.</h1><p>Abra, organize e continue exatamente de onde parou.</p></div>
        <button className="primaryButton" type="button" onClick={openCreate}>＋ Novo projeto</button>
      </section>
      <div className="projectsToolbar">
        <div className="projectsToolbarLeft">
          <input className="projectsSearch" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar projetos..." aria-label="Buscar projetos" />
          <select className="projectsSort" value={projectSort} onChange={(event) => setProjectSort(event.target.value as ProjectSort)} aria-label="Ordenar projetos">
            <option value="updated-desc">Atualizados recentemente</option>
            <option value="created-desc">Criados recentemente</option>
            <option value="name-asc">Nome A–Z</option>
            <option value="name-desc">Nome Z–A</option>
          </select>
        </div>
        <div className="projectsFilters"><button className={`filterButton ${projectFilter === "all" ? "active" : ""}`} type="button" onClick={() => setProjectFilter("all")}>Todos</button><button className={`filterButton ${projectFilter === "recent" ? "active" : ""}`} type="button" onClick={() => setProjectFilter("recent")}>Recentes</button></div>
      </div>
      {projects.length > 0 && (
        <div className={`projectsBulkBar ${selectedCount ? "active" : ""}`}>
          <label className="selectVisible"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} disabled={!filtered.length || bulkBusy} /><span>{allVisibleSelected ? "Desmarcar visíveis" : "Selecionar visíveis"}</span></label>
          <span className="selectionCount">{selectedCount ? `${selectedCount} selecionado${selectedCount === 1 ? "" : "s"}` : "Selecione projetos para ações em lote"}</span>
          {selectedCount > 0 && <div className="bulkActions"><button className="secondaryButton" type="button" onClick={() => setSelectedIds(new Set())} disabled={bulkBusy}>Limpar</button><button className="dangerButton" type="button" onClick={() => void removeSelected()} disabled={bulkBusy}>{bulkBusy ? "Excluindo…" : "Excluir selecionados"}</button></div>}
        </div>
      )}
      {error && <div className="errorBanner">{error}</div>}
      <section className="projectsGrid">
        {filtered.map((project, index) => {
          const selected = selectedIds.has(project.id);
          const preview = previews[project.id];
          return (
            <article className={`projectCardCompact ${selected ? "selected" : ""}`} key={project.id}>
              <label className="projectSelect" title={`Selecionar ${project.name}`}><input type="checkbox" checked={selected} onChange={() => toggleSelected(project.id)} aria-label={`Selecionar ${project.name}`} /><span aria-hidden="true">✓</span></label>
              <button className={`projectThumb tone${(index % 6) + 1} ${preview ? "hasPreview" : ""}`} type="button" aria-label={`Abrir ${project.name}`} onClick={() => onOpen(project)}>
                {preview?.mediaKind === "video" ? <video src={preview.url} muted preload="metadata" playsInline /> : preview ? <img src={preview.url} alt="" loading="lazy" /> : null}
              </button>
              <button className="projectInfo" type="button" onClick={() => onOpen(project)}><span className="projectBadge">{duplicatingId === project.id ? "Duplicando…" : preview ? "Canvas" : "Projeto"}</span><span className="projectName">{project.name}</span><span className="projectMeta">Atualizado {formatDate(project.updatedAt)}</span></button>
              <div className="projectMenuWrap">
                <button className="projectMenuButton" type="button" aria-label={`Opções de ${project.name}`} onClick={() => setOpenMenu((current) => current === project.id ? null : project.id)}><span className="menuDotsVertical" aria-hidden="true"><i /><i /><i /></span></button>
                {openMenu === project.id && <div className="projectMenu"><button type="button" onClick={() => openRename(project)}>Renomear</button><button type="button" onClick={() => void duplicate(project)} disabled={!!duplicatingId}>Duplicar</button><button className="danger" type="button" onClick={() => remove(project)}>Excluir</button></div>}
              </div>
            </article>
          );
        })}
        {projectFilter === "all" && <button className="newProjectCard" type="button" onClick={openCreate}><span className="newProjectPlus">＋</span><strong>Novo projeto</strong><span>Comece em branco.</span></button>}
      </section>
      {filtered.length === 0 && <div className="noResults">{query ? `Nenhum projeto encontrado para “${query}”.` : projects.length === 0 ? "Nenhum projeto ainda. Crie a primeira tela para começar." : "Nenhum projeto recente nos últimos 7 dias."}</div>}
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