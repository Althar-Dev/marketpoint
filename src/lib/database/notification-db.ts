import { query } from "./db";

export interface AppNotification {
  id: string;
  userId: string;
  category: "TRANSACTION" | "UPDATE";
  type: string;
  title: string;
  message: string;
  href: string;
  read: boolean;
  createdAt: string;
}

let notifTableReady = false;

export async function ensureUserNotificationsTable(): Promise<void> {
  if (notifTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS user_notifications (
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(128) NOT NULL,
      category VARCHAR(20) NOT NULL DEFAULT 'TRANSACTION',
      type VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
      title VARCHAR(200) NOT NULL,
      message TEXT NOT NULL,
      href VARCHAR(300) NOT NULL DEFAULT '',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
      ON user_notifications (user_id, created_at DESC);
  `);
  notifTableReady = true;
}

export async function createUserNotification(input: {
  userId: string;
  category?: "TRANSACTION" | "UPDATE";
  type?: string;
  title: string;
  message: string;
  href?: string;
}): Promise<AppNotification | null> {
  if (!input.userId || !input.title) return null;
  try {
    await ensureUserNotificationsTable();
    const res = await query(
      `
      INSERT INTO user_notifications (user_id, category, type, title, message, href)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING
        id,
        user_id AS "userId",
        category,
        type,
        title,
        message,
        href,
        is_read AS "read",
        created_at AS "createdAt"
      `,
      [
        String(input.userId),
        input.category || "TRANSACTION",
        String(input.type || "GENERAL").toUpperCase(),
        String(input.title).slice(0, 200),
        String(input.message || ""),
        String(input.href || "").slice(0, 300),
      ]
    );
    const row = res.rows?.[0];
    if (!row) return null;
    return {
      ...row,
      id: `pg-${row.id}`,
      read: Boolean(row.read),
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ""),
    };
  } catch (err) {
    console.warn("[NOTIFICATION CREATE WARN]", err);
    return null;
  }
}

export async function getUserNotifications(
  userId: string,
  limitCount = 30
): Promise<AppNotification[]> {
  if (!userId) return [];
  try {
    await ensureUserNotificationsTable();
    const safeLimit = Math.min(100, Math.max(1, Number(limitCount) || 30));
    const res = await query(
      `
      SELECT
        id,
        user_id AS "userId",
        category,
        type,
        title,
        message,
        href,
        is_read AS "read",
        created_at AS "createdAt"
      FROM user_notifications
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2
      `,
      [String(userId), safeLimit]
    );
    return (res.rows || []).map((row: any) => ({
      ...row,
      id: `pg-${row.id}`,
      category: row.category === "UPDATE" ? "UPDATE" : "TRANSACTION",
      read: Boolean(row.read),
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ""),
    }));
  } catch (err) {
    console.warn("[NOTIFICATION LIST WARN]", err);
    return [];
  }
}

export async function markNotificationRead(userId: string, rawId: string): Promise<boolean> {
  if (!userId || !rawId) return false;
  try {
    await ensureUserNotificationsTable();
    const numericId = Number(String(rawId).replace(/^pg-/, ""));
    if (!Number.isFinite(numericId) || numericId <= 0) return false;
    const res = await query(
      `UPDATE user_notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`,
      [numericId, String(userId)]
    );
    return (res.rowCount || 0) > 0;
  } catch {
    return false;
  }
}

export async function markAllNotificationsRead(
  userId: string,
  category?: "TRANSACTION" | "UPDATE"
): Promise<number> {
  if (!userId) return 0;
  try {
    await ensureUserNotificationsTable();
    if (category) {
      const res = await query(
        `UPDATE user_notifications SET is_read = TRUE WHERE user_id = $1 AND category = $2 AND is_read = FALSE`,
        [String(userId), category]
      );
      return res.rowCount || 0;
    }
    const res = await query(
      `UPDATE user_notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
      [String(userId)]
    );
    return res.rowCount || 0;
  } catch {
    return 0;
  }
}
