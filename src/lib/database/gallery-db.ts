import crypto from "crypto";
import { query } from "@/lib/database/db";

export interface GalleryDbItem {
  id: string;
  name: string;
  url: string;
  category: "badge" | "banner" | "icon" | "background" | string;
  folder: string;
  size: number;
  type: string;
  created_at?: string;
}

let initPromise: Promise<void> | null = null;
let isInitialized = false;

export async function initGalleryDb(): Promise<void> {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS gallery_items (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          url TEXT NOT NULL,
          category TEXT NOT NULL,
          folder TEXT NOT NULL,
          size BIGINT DEFAULT 0,
          type TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_gallery_cat ON gallery_items(category);
      `);
      isInitialized = true;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

export async function addGalleryItem(item: {
  id?: string;
  name: string;
  url: string;
  category: string;
  folder: string;
  size?: number;
  type?: string;
}): Promise<GalleryDbItem> {
  await initGalleryDb();
  const id = item.id || crypto.randomUUID();
  const size = Number(item.size || 0);
  const type = item.type || "";

  const res = await query(
    `INSERT INTO gallery_items (id, name, url, category, folder, size, type, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
     RETURNING *`,
    [id, item.name, item.url, item.category, item.folder, size, type]
  );

  const row = res.rows?.[0];
  if (!row) {
    throw new Error("Failed to retrieve inserted gallery item");
  }

  return {
    id: row.id,
    name: row.name,
    url: row.url,
    category: row.category,
    folder: row.folder,
    size: Number(row.size || 0),
    type: row.type || "",
    created_at: row.created_at ? new Date(row.created_at).toISOString() : undefined,
  };
}

export async function getGalleryItems(category?: string): Promise<GalleryDbItem[]> {
  await initGalleryDb();

  let sql = `SELECT * FROM gallery_items`;
  const params: any[] = [];

  if (category && category !== "all") {
    params.push(category);
    sql += ` WHERE category = $1`;
  }

  sql += ` ORDER BY created_at DESC`;

  const res = await query(sql, params);
  return (res.rows || []).map((row: any) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    category: row.category,
    folder: row.folder,
    size: Number(row.size || 0),
    type: row.type || "",
    created_at: row.created_at ? new Date(row.created_at).toISOString() : undefined,
  }));
}

export async function deleteGalleryItem(id: string): Promise<boolean> {
  await initGalleryDb();
  const res = await query(`DELETE FROM gallery_items WHERE id = $1`, [id]);
  return (res.rowCount || 0) > 0;
}

export async function deleteGalleryItemsByIds(
  ids: string[]
): Promise<{ deletedCount: number; deletedUrls: string[] }> {
  const cleanIds = Array.from(new Set(ids.map((s) => String(s || "").trim()).filter(Boolean)));
  if (cleanIds.length === 0) return { deletedCount: 0, deletedUrls: [] };
  await initGalleryDb();
  const res = await query(
    `DELETE FROM gallery_items WHERE id = ANY($1::text[]) RETURNING url`,
    [cleanIds]
  );
  const deletedUrls = (res.rows || [])
    .map((r: any) => String(r.url || "").trim())
    .filter(Boolean);
  return {
    deletedCount: res.rowCount || deletedUrls.length,
    deletedUrls,
  };
}

export async function getGalleryDbSizeAsync(): Promise<{ formatted: string; bytes: number }> {
  try {
    await initGalleryDb();
    const res = await query(`SELECT pg_total_relation_size('gallery_items')::bigint AS size_bytes`);
    const bytes = Number(res.rows?.[0]?.size_bytes || 0);
    if (bytes < 1024) return { formatted: `${bytes} B`, bytes };
    if (bytes < 1024 * 1024) return { formatted: `${(bytes / 1024).toFixed(1)} KB`, bytes };
    return { formatted: `${(bytes / (1024 * 1024)).toFixed(2)} MB`, bytes };
  } catch {
    return { formatted: "PostgreSQL", bytes: 0 };
  }
}

export function getGalleryDbFileSize(): { formatted: string; bytes: number } {
  return { formatted: "PostgreSQL", bytes: 0 };
}
