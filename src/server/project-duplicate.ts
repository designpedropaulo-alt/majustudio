import { normalizeProjectName } from "../shared/projects";

type DuplicateEnv = { DB: D1Database };
type ProjectRow = { id: string; name: string };
type WorkspaceRow = { snapshot_json: string };

export function duplicateProjectName(name: string) {
  const suffix = " — cópia";
  const base = name.trim().slice(0, Math.max(1, 80 - suffix.length)).trimEnd();
  return normalizeProjectName(`${base}${suffix}`) ?? "Projeto — cópia";
}

export async function duplicateProject(env: DuplicateEnv, sourceProjectId: string) {
  const source = await env.DB.prepare("SELECT id,name FROM projects WHERE id=?1").bind(sourceProjectId).first<ProjectRow>();
  if (!source) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const name = duplicateProjectName(source.name);
  const workspace = await env.DB.prepare(
    "SELECT snapshot_json FROM project_workspaces WHERE project_id=?1"
  ).bind(sourceProjectId).first<WorkspaceRow>();

  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      "INSERT INTO projects(id,name,created_at,updated_at) VALUES(?1,?2,?3,?3)"
    ).bind(id, name, now),
  ];

  if (workspace) {
    statements.push(
      env.DB.prepare(
        "INSERT INTO project_workspaces(project_id,version,snapshot_json,updated_at) VALUES(?1,1,?2,?3)"
      ).bind(id, workspace.snapshot_json, now),
    );
  }

  await env.DB.batch(statements);
  return { id, name, createdAt: now, updatedAt: now };
}
