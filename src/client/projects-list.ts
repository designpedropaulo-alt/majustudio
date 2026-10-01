import type { Project } from "../shared/projects";

export type ProjectSort = "updated-desc" | "created-desc" | "name-asc" | "name-desc";

export function sortProjects(projects: Project[], sort: ProjectSort) {
  return [...projects].sort((a, b) => {
    if (sort === "name-asc") return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    if (sort === "name-desc") return b.name.localeCompare(a.name, "pt-BR", { sensitivity: "base" });
    if (sort === "created-desc") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}
