type StorageBindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
};

type CleanupRow = {
  id: string;
  r2_key: string;
};

export function queueStorageCleanup(db: D1Database, r2Key: string, createdAt = new Date().toISOString()) {
  return db.prepare(
    `INSERT OR IGNORE INTO storage_cleanup_queue (id, r2_key, created_at, attempts, last_error)
     VALUES (?1, ?2, ?3, 0, NULL)`
  ).bind(crypto.randomUUID(), r2Key, createdAt);
}

export async function drainStorageCleanupQueue(env: StorageBindings, limit = 50) {
  const result = await env.DB.prepare(
    `SELECT id, r2_key
     FROM storage_cleanup_queue
     ORDER BY created_at ASC
     LIMIT ?1`
  ).bind(limit).all<CleanupRow>();

  for (const row of result.results ?? []) {
    try {
      await env.MEDIA.delete(row.r2_key);
      await env.DB.prepare("DELETE FROM storage_cleanup_queue WHERE id = ?1").bind(row.id).run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await env.DB.prepare(
        `UPDATE storage_cleanup_queue
         SET attempts = attempts + 1, last_error = ?1
         WHERE id = ?2`
      ).bind(message.slice(0, 500), row.id).run();
    }
  }
}
