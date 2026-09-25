CREATE TABLE IF NOT EXISTS generation_agent_control (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'local'),
  desired_state TEXT NOT NULL CHECK (desired_state IN ('active','paused')),
  command TEXT NOT NULL CHECK (command IN ('activate','pause','restart')),
  command_seq INTEGER NOT NULL DEFAULT 0 CHECK (command_seq >= 0),
  ack_seq INTEGER NOT NULL DEFAULT 0 CHECK (ack_seq >= 0),
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO generation_agent_control (
  id, desired_state, command, command_seq, ack_seq, updated_at
) VALUES (
  'local', 'paused', 'pause', 0, 0, CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS generation_boot_heartbeats (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'local'),
  state TEXT NOT NULL,
  detail TEXT,
  last_seen_at TEXT NOT NULL
);
