import { NextRequest, NextResponse } from "next/server";
import os from "os";
import fs from "fs";
import {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectCommand,
  type ListObjectsV2CommandOutput,
} from "@aws-sdk/client-s3";
import { query } from "@/lib/database/db";
import { verifyAdminRequest } from "@/lib/server-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function getR2Client() {
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) return null;
  return new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function getVpsStats() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const memPct = totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0;

  const cpus = os.cpus() || [];
  const loadAvg = os.loadavg ? os.loadavg() : [0, 0, 0];
  const procMem = process.memoryUsage();

  let disk = {
    available: false,
    totalBytes: 0,
    usedBytes: 0,
    freeBytes: 0,
    usedPct: 0,
    path: process.cwd(),
  };

  try {
    if (typeof (fs as any).statfsSync === "function") {
      const targetPath = process.platform === "win32" ? process.cwd() : "/";
      const st = (fs as any).statfsSync(targetPath);
      const totalBytes = Number(st.blocks || 0) * Number(st.bsize || 0);
      const freeBytes = Number(st.bavail || st.bfree || 0) * Number(st.bsize || 0);
      const usedBytes = Math.max(0, totalBytes - freeBytes);
      disk = {
        available: totalBytes > 0,
        totalBytes,
        usedBytes,
        freeBytes,
        usedPct: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0,
        path: targetPath,
      };
    }
  } catch {
    // Fallback gracefully if statfsSync is unsupported
  }

  let dbHost = "localhost";
  try {
    if (process.env.DATABASE_URL) {
      const parsed = new URL(process.env.DATABASE_URL);
      dbHost = `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`;
    } else if (process.env.PGHOST) {
      dbHost = process.env.PGHOST;
    }
  } catch {}

  return {
    hostname: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(os.uptime()),
    processUptimeSeconds: Math.floor(process.uptime()),
    cpuModel: cpus[0]?.model || "Unknown CPU",
    cpuCores: cpus.length || 1,
    loadAvg: loadAvg.map((v) => Math.round(v * 100) / 100),
    memory: {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      usedPct: memPct,
    },
    processMemory: {
      rssBytes: procMem.rss,
      heapUsedBytes: procMem.heapUsed,
      heapTotalBytes: procMem.heapTotal,
    },
    disk,
    dbHost,
  };
}

async function getValidPublicTables(): Promise<Set<string>> {
  const res = await query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  `);
  return new Set((res.rows || []).map((r: any) => String(r.tablename)));
}

async function getTablePrimaryKey(tableName: string): Promise<string | null> {
  const res = await query(
    `
    SELECT kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = $1
    ORDER BY kcu.ordinal_position ASC
    LIMIT 1
    `,
    [tableName]
  );
  return res.rows?.[0]?.column_name || null;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const section = searchParams.get("section") || "all";

    // Inspect rows of a specific PostgreSQL table
    if (section === "table_rows") {
      const table = (searchParams.get("table") || "").trim();
      const limit = Math.min(Math.max(Number(searchParams.get("limit") || 25), 1), 100);
      const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

      const validTables = await getValidPublicTables();
      if (!table || !validTables.has(table)) {
        return NextResponse.json(
          { success: false, message: "Nama tabel tidak valid atau tidak ditemukan." },
          { status: 400 }
        );
      }

      const [colsRes, countRes, rowsRes, pkCol] = await Promise.all([
        query(
          `
          SELECT column_name, data_type
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position ASC
          `,
          [table]
        ),
        query(`SELECT COUNT(*)::int AS total FROM "${table}"`),
        query(`SELECT * FROM "${table}" LIMIT $1 OFFSET $2`, [limit, offset]),
        getTablePrimaryKey(table),
      ]);

      return NextResponse.json({
        success: true,
        table,
        primaryKey: pkCol,
        totalRows: Number(countRes.rows?.[0]?.total || 0),
        columns: (colsRes.rows || []).map((c: any) => ({
          name: c.column_name,
          type: c.data_type,
        })),
        rows: rowsRes.rows || [],
      });
    }

    // Default: Load VPS + PostgreSQL + Cloudflare R2 overview
    const vps = getVpsStats();

    // 1. PostgreSQL overview & tables (strictly current_database() public schema)
    const dbStart = Date.now();
    const [dbInfoRes, connRes, tablesRes] = await Promise.all([
      query(`
        SELECT
          current_database() AS db_name,
          version() AS pg_version,
          pg_database_size(current_database())::bigint AS db_size_bytes,
          current_setting('max_connections')::int AS max_connections
      `),
      query(`
        SELECT
          COUNT(*)::int AS total_connections,
          COUNT(CASE WHEN state = 'active' THEN 1 END)::int AS active_connections
        FROM pg_stat_activity
        WHERE datname = current_database()
      `).catch(() => ({ rows: [{ total_connections: 0, active_connections: 0 }] })),
      query(`
        SELECT
          c.relname AS table_name,
          COALESCE(s.n_live_tup, 0)::bigint AS row_estimate,
          COALESCE(s.n_dead_tup, 0)::bigint AS dead_tuples,
          pg_total_relation_size(c.oid)::bigint AS total_bytes,
          pg_relation_size(c.oid)::bigint AS table_bytes,
          pg_indexes_size(c.oid)::bigint AS index_bytes,
          s.last_vacuum,
          s.last_autovacuum,
          s.last_analyze
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC, c.relname ASC
      `),
    ]);
    const dbLatencyMs = Date.now() - dbStart;

    const dbRow = dbInfoRes.rows?.[0] || {};
    const connRow = connRes.rows?.[0] || {};
    const pgTables = (tablesRes.rows || []).map((t: any) => ({
      name: String(t.table_name),
      rowEstimate: Number(t.row_estimate || 0),
      deadTuples: Number(t.dead_tuples || 0),
      totalBytes: Number(t.total_bytes || 0),
      tableBytes: Number(t.table_bytes || 0),
      indexBytes: Number(t.index_bytes || 0),
      lastVacuum: t.last_vacuum || t.last_autovacuum || null,
      lastAnalyze: t.last_analyze || null,
    }));

    const pgVersionShort =
      String(dbRow.pg_version || "").match(/PostgreSQL\s+[\d.]+/i)?.[0] || "PostgreSQL";

    const postgres = {
      databaseName: String(dbRow.db_name || "marketpoint"),
      version: pgVersionShort,
      sizeBytes: Number(dbRow.db_size_bytes || 0),
      totalConnections: Number(connRow.total_connections || 0),
      activeConnections: Number(connRow.active_connections || 0),
      maxConnections: Number(dbRow.max_connections || 100),
      latencyMs: dbLatencyMs,
      tableCount: pgTables.length,
      totalRowsEstimate: pgTables.reduce((acc, t) => acc + t.rowEstimate, 0),
      tables: pgTables,
    };

    // 2. Cloudflare R2 overview + objects
    const bucketName = process.env.R2_BUCKET_NAME || "market";
    const limitGb = parseFloat(process.env.R2_STORAGE_LIMIT_GB || "30");
    const publicBaseUrl = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
    const r2Client = getR2Client();

    let r2: any = {
      configured: Boolean(r2Client),
      bucket: bucketName,
      publicBaseUrl,
      limitGb,
      limitBytes: limitGb * 1024 * 1024 * 1024,
      totalBytes: 0,
      freeBytes: limitGb * 1024 * 1024 * 1024,
      usedPct: 0,
      totalFiles: 0,
      folders: [],
      objects: [],
      error: null as string | null,
    };

    if (r2Client) {
      try {
        let totalBytes = 0;
        let totalFiles = 0;
        let continuationToken: string | undefined = undefined;
        let pages = 0;
        const folderStats: Record<string, { bytes: number; count: number }> = {};
        const objects: Array<{
          key: string;
          size: number;
          folder: string;
          lastModified: string | null;
          url: string | null;
        }> = [];

        do {
          const response: ListObjectsV2CommandOutput = await r2Client.send(
            new ListObjectsV2Command({
              Bucket: bucketName,
              ContinuationToken: continuationToken,
              MaxKeys: 1000,
            })
          );

          for (const item of response.Contents || []) {
            const key = item.Key || "";
            if (!key) continue;
            const size = Number(item.Size || 0);
            const folder = key.includes("/") ? key.split("/")[0] : "root";

            totalBytes += size;
            totalFiles++;

            if (!folderStats[folder]) {
              folderStats[folder] = { bytes: 0, count: 0 };
            }
            folderStats[folder].bytes += size;
            folderStats[folder].count++;

            objects.push({
              key,
              size,
              folder,
              lastModified: item.LastModified ? item.LastModified.toISOString() : null,
              url: publicBaseUrl ? `${publicBaseUrl}/${key}` : null,
            });
          }

          continuationToken = response.NextContinuationToken;
          pages++;
        } while (continuationToken && pages < 5);

        objects.sort((a, b) => {
          const tA = a.lastModified ? new Date(a.lastModified).getTime() : 0;
          const tB = b.lastModified ? new Date(b.lastModified).getTime() : 0;
          return tB - tA;
        });

        const limitBytes = limitGb * 1024 * 1024 * 1024;
        const usedPct =
          limitBytes > 0 ? Math.min(100, Math.round((totalBytes / limitBytes) * 10000) / 100) : 0;

        r2 = {
          configured: true,
          bucket: bucketName,
          publicBaseUrl,
          limitGb,
          limitBytes,
          totalBytes,
          freeBytes: Math.max(0, limitBytes - totalBytes),
          usedPct,
          totalFiles,
          folders: Object.entries(folderStats)
            .map(([name, info]) => ({
              name,
              bytes: info.bytes,
              formatted: formatBytes(info.bytes),
              count: info.count,
            }))
            .sort((a, b) => b.bytes - a.bytes),
          objects: objects.slice(0, 500),
          truncated: objects.length > 500,
          error: null,
        };
      } catch (r2Err: any) {
        r2.error = r2Err?.message || "Gagal terhubung ke Cloudflare R2.";
      }
    } else {
      r2.error = "Variabel environment R2_ENDPOINT / R2_ACCESS_KEY_ID belum dikonfigurasi.";
    }

    return NextResponse.json({
      success: true,
      updatedAt: new Date().toISOString(),
      vps,
      postgres,
      r2,
    });
  } catch (err: any) {
    console.error("[ADMIN STORAGE GET ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Gagal memuat data storage & infrastruktur." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body?.action || "");

    // 1. Delete single PostgreSQL row by primary key
    if (action === "delete_table_row") {
      const table = String(body?.table || "").trim();
      const pkColumn = String(body?.pkColumn || "").trim();
      const pkValue = body?.pkValue;

      const validTables = await getValidPublicTables();
      if (!table || !validTables.has(table)) {
        return NextResponse.json(
          { success: false, message: "Tabel tidak ditemukan di schema public." },
          { status: 400 }
        );
      }

      const actualPk = await getTablePrimaryKey(table);
      if (!actualPk || actualPk !== pkColumn) {
        return NextResponse.json(
          { success: false, message: "Primary key tidak cocok atau tabel tidak memiliki PK." },
          { status: 400 }
        );
      }

      if (pkValue === undefined || pkValue === null || pkValue === "") {
        return NextResponse.json(
          { success: false, message: "Nilai primary key wajib diisi." },
          { status: 400 }
        );
      }

      const res = await query(`DELETE FROM "${table}" WHERE "${actualPk}" = $1`, [pkValue]);
      return NextResponse.json({
        success: true,
        deletedCount: res.rowCount || 0,
        message: `Baris dengan ${actualPk}=${pkValue} berhasil dihapus dari tabel ${table}.`,
      });
    }

    // 1b. Bulk delete PostgreSQL rows by primary key list
    if (action === "delete_table_rows_bulk") {
      const table = String(body?.table || "").trim();
      const pkColumn = String(body?.pkColumn || "").trim();
      const pkValues: string[] = Array.isArray(body?.pkValues)
        ? body.pkValues
            .filter((v: any) => v !== undefined && v !== null && String(v).trim() !== "")
            .map((v: any) => String(v))
        : [];

      const validTables = await getValidPublicTables();
      if (!table || !validTables.has(table)) {
        return NextResponse.json(
          { success: false, message: "Tabel tidak ditemukan di schema public." },
          { status: 400 }
        );
      }

      const actualPk = await getTablePrimaryKey(table);
      if (!actualPk || actualPk !== pkColumn) {
        return NextResponse.json(
          { success: false, message: "Primary key tidak cocok atau tabel tidak memiliki PK." },
          { status: 400 }
        );
      }

      if (pkValues.length === 0) {
        return NextResponse.json(
          { success: false, message: "Pilih minimal 1 baris untuk dihapus." },
          { status: 400 }
        );
      }

      const res = await query(
        `DELETE FROM "${table}" WHERE "${actualPk}"::text = ANY($1::text[])`,
        [pkValues]
      );
      return NextResponse.json({
        success: true,
        deletedCount: res.rowCount || 0,
        message: `${res.rowCount || 0} baris berhasil dihapus dari tabel ${table}.`,
      });
    }

    // 2. Truncate PostgreSQL table (requires exact confirmation)
    if (action === "truncate_table") {
      const table = String(body?.table || "").trim();
      const confirmName = String(body?.confirmName || "").trim();

      const validTables = await getValidPublicTables();
      if (!table || !validTables.has(table)) {
        return NextResponse.json(
          { success: false, message: "Tabel tidak valid." },
          { status: 400 }
        );
      }
      if (confirmName !== table) {
        return NextResponse.json(
          { success: false, message: `Konfirmasi tidak cocok. Ketik "${table}" untuk melanjutkan.` },
          { status: 400 }
        );
      }

      await query(`TRUNCATE TABLE "${table}" RESTART IDENTITY CASCADE`);
      return NextResponse.json({
        success: true,
        message: `Seluruh isi tabel "${table}" berhasil dikosongkan.`,
      });
    }

    // 3. VACUUM ANALYZE table
    if (action === "vacuum_table") {
      const table = String(body?.table || "").trim();
      const validTables = await getValidPublicTables();
      if (!table || !validTables.has(table)) {
        return NextResponse.json(
          { success: false, message: "Tabel tidak valid." },
          { status: 400 }
        );
      }

      await query(`VACUUM ANALYZE "${table}"`);
      return NextResponse.json({
        success: true,
        message: `VACUUM ANALYZE berhasil dijalankan pada tabel "${table}".`,
      });
    }

    // 4. Delete R2 object(s)
    if (action === "delete_r2_objects") {
      const keys: string[] = Array.isArray(body?.keys)
        ? body.keys.filter((k: any) => typeof k === "string" && k.trim().length > 0)
        : [];
      if (keys.length === 0) {
        return NextResponse.json(
          { success: false, message: "Pilih minimal 1 file R2 untuk dihapus." },
          { status: 400 }
        );
      }

      const r2Client = getR2Client();
      const bucketName = process.env.R2_BUCKET_NAME || "market";
      if (!r2Client) {
        return NextResponse.json(
          { success: false, message: "Konfigurasi R2 belum lengkap." },
          { status: 500 }
        );
      }

      let deleted = 0;
      const failed: string[] = [];

      for (const key of keys) {
        try {
          await r2Client.send(
            new DeleteObjectCommand({
              Bucket: bucketName,
              Key: key,
            })
          );
          deleted++;
        } catch {
          failed.push(key);
        }
      }

      return NextResponse.json({
        success: true,
        deleted,
        failed,
        message:
          failed.length === 0
            ? `${deleted} file berhasil dihapus dari Cloudflare R2.`
            : `${deleted} file dihapus, ${failed.length} gagal.`,
      });
    }

    return NextResponse.json(
      { success: false, message: "Aksi tidak dikenali." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN STORAGE POST ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Operasi gagal dijalankan." },
      { status: 500 }
    );
  }
}
