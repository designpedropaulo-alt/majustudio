import { Hono } from "hono";

type Bindings = {
  DB: D1Database;
  MAJUSTUDIO_AGENT_TOKEN?: string;
};

type ControlRow = {
  id: "local";
  desired_state: "active" | "paused";
  command: "activate" | "pause" | "restart";
  command_seq: number;
  ack_seq: number;
  updated_at: string;
};

type HeartbeatRow = {
  id: "local";
  state: string;
  detail: string | null;
  last_seen_at: string;
};

type ActiveGenerationRow = { id: string; run_id: string };

export const agentControlRoutes = new Hono<{ Bindings: Bindings }>();

function requireAgent(c: { req: { header(name: string): string | undefined }; env: Bindings }) {
  const auth = c.req.header("Authorization");
  return !!auth && !!c.env.MAJUSTUDIO_AGENT_TOKEN && auth === `Bearer ${c.env.MAJUSTUDIO_AGENT_TOKEN}`;
}

function isOnline(lastSeenAt: string | null, thresholdMs: number) {
  if (!lastSeenAt) return false;
  const value = new Date(lastSeenAt).getTime();
  return Number.isFinite(value) && Date.now() - value <= thresholdMs;
}

async function readControl(db: D1Database) {
  return db.prepare(
    `SELECT id, desired_state, command, command_seq, ack_seq, updated_at
     FROM generation_agent_control
     WHERE id='local'`,
  ).first<ControlRow>();
}

async function readHeartbeat(db: D1Database, table: "generation_boot_heartbeats" | "generation_agent_heartbeats") {
  return db.prepare(
    `SELECT id, state, detail, last_seen_at FROM ${table} WHERE id='local'`,
  ).first<HeartbeatRow>();
}

async function cancelActiveChatgptGenerations(db: D1Database) {
  const active = await db.prepare(
    `SELECT id,run_id FROM generation_items
     WHERE status IN ('claimed','running')
       AND json_extract(request_json,'$.engine')='chatgpt'`,
  ).all<ActiveGenerationRow>();
  const runIds = [...new Set((active.results ?? []).map((row) => row.run_id))];
  if (!runIds.length) return [] as string[];

  const now = new Date().toISOString();
  for (const runId of runIds) {
    await db.batch([
      db.prepare(
        `UPDATE generation_items
         SET status='cancelled',stage='Cancelado',error_code='user_cancelled',error_message='Cancelado pelo usuário.',updated_at=?1,completed_at=?1
         WHERE run_id=?2 AND status IN ('pending','claimed','running')`,
      ).bind(now, runId),
      db.prepare(
        `UPDATE generation_runs
         SET status='cancelled',stage='Cancelado',error_code='user_cancelled',error_message='Cancelado pelo usuário.',updated_at=?1,completed_at=?1
         WHERE id=?2 AND status IN ('pending','claimed','running')`,
      ).bind(now, runId),
    ]);
  }
  return runIds;
}

async function buildStatus(db: D1Database) {
  const [control, boot, agent] = await Promise.all([
    readControl(db),
    readHeartbeat(db, "generation_boot_heartbeats"),
    readHeartbeat(db, "generation_agent_heartbeats"),
  ]);

  const desiredState = control?.desired_state ?? "paused";
  const bootOnline = boot?.state !== "offline" && isOnline(boot?.last_seen_at ?? null, 20_000);
  const agentOnline = isOnline(agent?.last_seen_at ?? null, 20_000);

  let state: "offline" | "paused" | "starting" | "ready" | "generating" | "error" = "offline";
  if (bootOnline && desiredState === "paused") state = "paused";
  else if (bootOnline && desiredState === "active" && agentOnline && agent?.state === "working") state = "generating";
  else if (bootOnline && desiredState === "active" && agentOnline && agent?.state === "error") state = "error";
  else if (bootOnline && desiredState === "active" && agentOnline) state = "ready";
  else if (bootOnline && desiredState === "active") state = "starting";

  return {
    state,
    desiredState,
    command: control?.command ?? "pause",
    commandSeq: control?.command_seq ?? 0,
    ackSeq: control?.ack_seq ?? 0,
    updatedAt: control?.updated_at ?? null,
    boot: {
      online: bootOnline,
      state: bootOnline ? boot?.state ?? "unknown" : "offline",
      detail: boot?.detail ?? null,
      lastSeenAt: boot?.last_seen_at ?? null,
    },
    agent: {
      online: agentOnline,
      state: agentOnline ? agent?.state ?? "unknown" : "offline",
      detail: agent?.detail ?? null,
      lastSeenAt: agent?.last_seen_at ?? null,
    },
  };
}

agentControlRoutes.get("/agent-control/status", async (c) => {
  return c.json(await buildStatus(c.env.DB));
});

agentControlRoutes.post("/agent-control/command", async (c) => {
  const body: { action?: unknown } = await c.req.json<{ action?: unknown }>().catch(() => ({} as { action?: unknown }));
  const action = body.action;
  if (action !== "activate" && action !== "pause" && action !== "restart") {
    return c.json({ error: "invalid_agent_command" }, 400);
  }

  if (action === "pause") await cancelActiveChatgptGenerations(c.env.DB);

  const desiredState: ControlRow["desired_state"] = action === "pause" ? "paused" : "active";
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE generation_agent_control
     SET desired_state=?1, command=?2, command_seq=command_seq+1, updated_at=?3
     WHERE id='local'`,
  ).bind(desiredState, action, now).run();

  return c.json(await buildStatus(c.env.DB));
});

agentControlRoutes.post("/agent-control/cancel-current", async (c) => {
  const cancelledRunIds = await cancelActiveChatgptGenerations(c.env.DB);
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE generation_agent_control
     SET desired_state='active',command='restart',command_seq=command_seq+1,updated_at=?1
     WHERE id='local'`,
  ).bind(now).run();
  return c.json({ ...(await buildStatus(c.env.DB)), cancelledRunIds });
});

agentControlRoutes.get("/agent-control/next", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const control = await readControl(c.env.DB);
  if (!control) return c.json({ error: "agent_control_missing" }, 500);
  return c.json({
    desiredState: control.desired_state,
    command: control.command,
    commandSeq: control.command_seq,
    ackSeq: control.ack_seq,
    updatedAt: control.updated_at,
  });
});

agentControlRoutes.post("/agent-control/ack", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { commandSeq?: unknown } = await c.req.json<{ commandSeq?: unknown }>().catch(() => ({} as { commandSeq?: unknown }));
  const commandSeq = Number(body.commandSeq);
  if (!Number.isInteger(commandSeq) || commandSeq < 0) return c.json({ error: "invalid_command_seq" }, 400);

  await c.env.DB.prepare(
    `UPDATE generation_agent_control
     SET ack_seq=CASE WHEN ack_seq < ?1 THEN ?1 ELSE ack_seq END
     WHERE id='local'`,
  ).bind(commandSeq).run();
  return c.json({ ok: true, ackSeq: commandSeq });
});

agentControlRoutes.post("/agent-control/boot-heartbeat", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { state?: unknown; detail?: unknown } = await c.req
    .json<{ state?: unknown; detail?: unknown }>()
    .catch(() => ({} as { state?: unknown; detail?: unknown }));
  const state = typeof body.state === "string" && body.state.trim() ? body.state.trim().slice(0, 80) : "idle";
  const detail = body.detail == null ? null : String(body.detail).slice(0, 2000);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO generation_boot_heartbeats (id,state,detail,last_seen_at)
     VALUES ('local',?1,?2,?3)
     ON CONFLICT(id) DO UPDATE SET state=excluded.state,detail=excluded.detail,last_seen_at=excluded.last_seen_at`,
  ).bind(state, detail, now).run();

  return c.json({ ok: true, state, lastSeenAt: now });
});
