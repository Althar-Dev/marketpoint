"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Server,
  Database,
  Cloud,
  RefreshCw,
  Search,
  Trash2,
  Cpu,
  MemoryStick,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Folder,
  FolderOpen,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  ArrowLeft,
  Table2,
  HardDrive,
  FileText,
  Menu,
  X,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { getStoredTheme, applyThemeToDocument } from "@/lib/theme";

interface PgTableInfo {
  name: string;
  rowEstimate: number;
  deadTuples: number;
  totalBytes: number;
  tableBytes: number;
  indexBytes: number;
  lastVacuum: string | null;
  lastAnalyze: string | null;
}

interface R2Folder {
  name: string;
  bytes: number;
  formatted: string;
  count: number;
}

interface R2Object {
  key: string;
  size: number;
  folder: string;
  lastModified: string | null;
  url: string | null;
}

interface StoragePayload {
  updatedAt: string;
  vps: {
    hostname: string;
    platform: string;
    release: string;
    arch: string;
    nodeVersion: string;
    uptimeSeconds: number;
    processUptimeSeconds: number;
    cpuModel: string;
    cpuCores: number;
    loadAvg: number[];
    memory: {
      totalBytes: number;
      usedBytes: number;
      freeBytes: number;
      usedPct: number;
    };
    processMemory: {
      rssBytes: number;
      heapUsedBytes: number;
      heapTotalBytes: number;
    };
    disk: {
      available: boolean;
      totalBytes: number;
      usedBytes: number;
      freeBytes: number;
      usedPct: number;
      path: string;
    };
    dbHost: string;
  };
  postgres: {
    databaseName: string;
    version: string;
    sizeBytes: number;
    totalConnections: number;
    activeConnections: number;
    maxConnections: number;
    latencyMs: number;
    tableCount: number;
    totalRowsEstimate: number;
    tables: PgTableInfo[];
  };
  r2: {
    configured: boolean;
    bucket: string;
    publicBaseUrl: string;
    limitGb: number;
    limitBytes: number;
    totalBytes: number;
    freeBytes: number;
    usedPct: number;
    totalFiles: number;
    folders: R2Folder[];
    objects: R2Object[];
    truncated?: boolean;
    error: string | null;
  };
}

type StorageSection = "vps" | "postgres" | "r2";

function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function formatUptime(sec: number): string {
  if (!sec || sec <= 0) return "0m";
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j ${mins}m`;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins}m`;
}

function formatCellValue(val: any): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export default function AdminStoragePage() {
  const { user } = useUser();
  const { toast } = useToast();

  const [section, setSection] = useState<StorageSection>("postgres");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [data, setData] = useState<StoragePayload | null>(null);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));
    sync();
    if (getStoredTheme() === "dark") setIsDark(true);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const handleToggleTheme = () => {
    const next = isDark ? "light" : "dark";
    applyThemeToDocument(next);
    setIsDark(next === "dark");
  };
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // PostgreSQL folder grid + in-page table view
  const [tableSearch, setTableSearch] = useState("");
  const [activeTable, setActiveTable] = useState<string | null>(null);
  const [tableRowsLoading, setTableRowsLoading] = useState(false);
  const [tableColumns, setTableColumns] = useState<Array<{ name: string; type: string }>>([]);
  const [tableRows, setTableRows] = useState<any[]>([]);
  const [tablePk, setTablePk] = useState<string | null>(null);
  const [tableTotalRows, setTableTotalRows] = useState(0);
  const [tableOffset, setTableOffset] = useState(0);
  const [selectedRowPks, setSelectedRowPks] = useState<string[]>([]);
  const [deletingRows, setDeletingRows] = useState(false);
  const [confirmDeleteRowVals, setConfirmDeleteRowVals] = useState<string[] | null>(null);
  const [vacuumingTable, setVacuumingTable] = useState<string | null>(null);
  const PAGE_SIZE = 25;

  // Truncate Table Confirmation Dialog
  const [truncateTableName, setTruncateTableName] = useState<string | null>(null);
  const [truncateConfirmInput, setTruncateConfirmInput] = useState("");
  const [truncating, setTruncating] = useState(false);

  // R2 folder grid + in-page folder object list
  const [activeR2Folder, setActiveR2Folder] = useState<string | null>(null); // null = folder cards, "ALL" or folder name = object table
  const [r2Search, setR2Search] = useState("");
  const [selectedR2Keys, setSelectedR2Keys] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteR2Keys, setConfirmDeleteR2Keys] = useState<string[] | null>(null);
  const [deletingR2, setDeletingR2] = useState(false);

  const fetchStorage = useCallback(async () => {
    if (!user) return;
    try {
      setRefreshing(true);
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) {
        setData(json);
      } else {
        toast({
          variant: "destructive",
          title: "Gagal Memuat Storage",
          description: json.message || "Terjadi kesalahan server.",
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Koneksi Gagal",
        description: err?.message || "Tidak dapat terhubung ke server.",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, toast]);

  useEffect(() => {
    fetchStorage();
  }, [fetchStorage]);

  const loadTableRows = useCallback(
    async (tableName: string, offset = 0) => {
      if (!user) return;
      setTableRowsLoading(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch(
          `/api/admin/storage?section=table_rows&table=${encodeURIComponent(
            tableName
          )}&limit=${PAGE_SIZE}&offset=${offset}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );
        const json = await res.json();
        if (json.success) {
          setTableColumns(json.columns || []);
          setTableRows(json.rows || []);
          setTablePk(json.primaryKey || null);
          setTableTotalRows(Number(json.totalRows || 0));
          setTableOffset(offset);
        } else {
          toast({
            variant: "destructive",
            title: "Gagal Membuka Tabel",
            description: json.message,
          });
        }
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Error",
          description: err?.message || "Gagal memuat isi tabel.",
        });
      } finally {
        setTableRowsLoading(false);
      }
    },
    [user, toast]
  );

  const handleOpenTable = (tableName: string) => {
    setActiveTable(tableName);
    setTableOffset(0);
    setSelectedRowPks([]);
    loadTableRows(tableName, 0);
  };

  const handleConfirmDeleteRows = async () => {
    if (!user || !activeTable || !tablePk || !confirmDeleteRowVals || confirmDeleteRowVals.length === 0) return;
    setDeletingRows(true);
    try {
      const token = await user.getIdToken();
      const isBulk = confirmDeleteRowVals.length > 1;
      const res = await fetch("/api/admin/storage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          isBulk
            ? {
                action: "delete_table_rows_bulk",
                table: activeTable,
                pkColumn: tablePk,
                pkValues: confirmDeleteRowVals,
              }
            : {
                action: "delete_table_row",
                table: activeTable,
                pkColumn: tablePk,
                pkValue: confirmDeleteRowVals[0],
              }
        ),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Berhasil Dihapus", description: json.message });
        setSelectedRowPks((prev) => prev.filter((id) => !confirmDeleteRowVals.includes(id)));
        setConfirmDeleteRowVals(null);
        await loadTableRows(activeTable, tableOffset);
        fetchStorage();
      } else {
        throw new Error(json.message);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menghapus Baris",
        description: err?.message || "Operasi ditolak oleh database (mungkin terikat relasi FK).",
      });
    } finally {
      setDeletingRows(false);
    }
  };

  const visibleRowPks = useMemo(() => {
    if (!tablePk) return [];
    return tableRows
      .map((r) => (r[tablePk] !== null && r[tablePk] !== undefined ? String(r[tablePk]) : ""))
      .filter(Boolean);
  }, [tableRows, tablePk]);

  const allVisibleRowsSelected =
    visibleRowPks.length > 0 && visibleRowPks.every((id) => selectedRowPks.includes(id));

  const toggleSelectRowPk = (pkStr: string) => {
    setSelectedRowPks((prev) =>
      prev.includes(pkStr) ? prev.filter((k) => k !== pkStr) : [...prev, pkStr]
    );
  };

  const toggleSelectAllVisibleRows = () => {
    if (allVisibleRowsSelected) {
      const visibleSet = new Set(visibleRowPks);
      setSelectedRowPks((prev) => prev.filter((k) => !visibleSet.has(k)));
    } else {
      setSelectedRowPks(Array.from(new Set([...selectedRowPks, ...visibleRowPks])));
    }
  };

  const handleVacuumTable = async (tableName: string) => {
    if (!user) return;
    setVacuumingTable(tableName);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "vacuum_table", table: tableName }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Vacuum Selesai", description: json.message });
        fetchStorage();
      } else {
        throw new Error(json.message);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Vacuum Gagal",
        description: err?.message || "Gagal menjalankan VACUUM ANALYZE.",
      });
    } finally {
      setVacuumingTable(null);
    }
  };

  const handleConfirmTruncate = async () => {
    if (!user || !truncateTableName) return;
    setTruncating(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "truncate_table",
          table: truncateTableName,
          confirmName: truncateConfirmInput.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Tabel Dikosongkan", description: json.message });
        const clearedTable = truncateTableName;
        setTruncateTableName(null);
        setTruncateConfirmInput("");
        await fetchStorage();
        if (activeTable === clearedTable) {
          await loadTableRows(clearedTable, 0);
        }
      } else {
        throw new Error(json.message);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengosongkan Tabel",
        description: err?.message || "Terjadi kesalahan.",
      });
    } finally {
      setTruncating(false);
    }
  };

  const handleConfirmDeleteR2 = async () => {
    if (!user || !confirmDeleteR2Keys || confirmDeleteR2Keys.length === 0) return;
    setDeletingR2(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "delete_r2_objects",
          keys: confirmDeleteR2Keys,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "File R2 Dihapus", description: json.message });
        setSelectedR2Keys((prev) => prev.filter((k) => !confirmDeleteR2Keys.includes(k)));
        setConfirmDeleteR2Keys(null);
        fetchStorage();
      } else {
        throw new Error(json.message);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menghapus File R2",
        description: err?.message || "Terjadi kesalahan.",
      });
    } finally {
      setDeletingR2(false);
    }
  };

  const filteredTables = useMemo(() => {
    const tables = data?.postgres?.tables || [];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter((t) => t.name.toLowerCase().includes(q));
  }, [data?.postgres?.tables, tableSearch]);

  const filteredR2Objects = useMemo(() => {
    const objs = data?.r2?.objects || [];
    const q = r2Search.trim().toLowerCase();
    return objs.filter((o) => {
      if (activeR2Folder && activeR2Folder !== "ALL" && o.folder !== activeR2Folder) return false;
      if (q && !o.key.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data?.r2?.objects, r2Search, activeR2Folder]);

  const toggleSelectR2Key = (key: string) => {
    setSelectedR2Keys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const allVisibleR2Selected =
    filteredR2Objects.length > 0 &&
    filteredR2Objects.every((o) => selectedR2Keys.includes(o.key));

  const toggleSelectAllVisibleR2 = () => {
    if (allVisibleR2Selected) {
      const visibleSet = new Set(filteredR2Objects.map((o) => o.key));
      setSelectedR2Keys((prev) => prev.filter((k) => !visibleSet.has(k)));
    } else {
      const merged = new Set([...selectedR2Keys, ...filteredR2Objects.map((o) => o.key)]);
      setSelectedR2Keys(Array.from(merged));
    }
  };

  const copyText = (text: string, keyId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyId);
    toast({ title: "Tersalin", description: "URL CDN disalin ke clipboard." });
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const vps = data?.vps;
  const pg = data?.postgres;
  const r2 = data?.r2;
  const activeTableMeta = pg?.tables.find((t) => t.name === activeTable) || null;

  const sidebarItems: Array<{
    id: StorageSection;
    label: string;
    sub: string;
    icon: React.ElementType;
  }> = [
    {
      id: "vps",
      label: "VPS Server",
      sub: vps ? `RAM ${vps.memory.usedPct}% · ${vps.cpuCores} Core` : "Resource & Host",
      icon: Server,
    },
    {
      id: "postgres",
      label: "PostgreSQL",
      sub: pg ? `${pg.tableCount} tabel · ${formatBytes(pg.sizeBytes)}` : "Database & Tabel",
      icon: Database,
    },
    {
      id: "r2",
      label: "Cloudflare R2",
      sub: r2 ? `${r2.totalFiles} file · ${formatBytes(r2.totalBytes)}` : "Object Storage",
      icon: Cloud,
    },
  ];

  const currentHeaderTitle =
    section === "vps"
      ? "VPS Server"
      : section === "postgres"
        ? activeTable
          ? `PostgreSQL / ${activeTable}`
          : "PostgreSQL Database"
        : activeR2Folder
          ? `Cloudflare R2 / ${activeR2Folder === "ALL" ? "Semua File" : activeR2Folder}`
          : "Cloudflare R2";

  return (
    <div className="flex flex-col h-full w-full bg-white dark:bg-[#0A0A0A] overflow-hidden">
      {/* ─── TOP NAVBAR HEADER ─────────────────────────────────────────────── */}
      <header className="h-14 md:h-16 px-3.5 md:px-6 border-b border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0A] flex items-center justify-between gap-3 shrink-0 z-40">
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </Button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#00AA5B] text-white flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-headline font-bold text-foreground truncate leading-tight">
                {currentHeaderTitle}
              </h1>
              <p className="text-[10px] text-muted-foreground hidden sm:block truncate">
                Storage &amp; Infrastruktur · MarketPointID
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchStorage}
            disabled={refreshing}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#00AA5B]")} />
            <span className="hidden sm:inline">Perbarui</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleTheme}
            title={isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap"}
            className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </Button>

          <Link href="/admin">
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin Panel</span>
            </Button>
          </Link>
        </div>
      </header>

      {/* ─── BODY: FULL-HEIGHT LEFT SIDEBAR + MAIN CONTENT ─────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Mobile Drawer Backdrop */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-50 lg:hidden"
          />
        )}

        {/* Full-Height Left Sidebar */}
        <aside
          className={cn(
            "w-64 shrink-0 border-r border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0A] flex flex-col h-full z-50 transition-transform duration-200",
            "fixed inset-y-0 left-0 lg:static",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          )}
        >
          {/* Mobile Drawer Top Bar */}
          <div className="lg:hidden h-14 px-4 border-b border-border/70 dark:border-white/[0.08] flex items-center justify-between">
            <span className="text-sm font-headline font-bold text-foreground flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#00AA5B]" />
              Storage Menu
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen(false)}
              className="h-8 w-8 rounded-lg"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 mb-1.5">
                Storage &amp; Server
              </p>
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                      if (item.id === "postgres") setActiveTable(null);
                      if (item.id === "r2") {
                        setActiveR2Folder(null);
                        setSelectedR2Keys([]);
                      }
                    }}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer",
                      isActive
                        ? "bg-[#00AA5B]/10 text-[#00AA5B] font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-neutral-100/80 dark:hover:bg-white/[0.05]"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0", isActive && "text-[#00AA5B]")} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-xs font-semibold truncate", isActive ? "text-[#00AA5B]" : "text-foreground")}>
                        {item.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate tabular-nums">
                        {item.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sidebar Footer Telemetry */}
          <div className="p-3 border-t border-border/60 dark:border-white/[0.06] space-y-2.5">
            <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Database</span>
                <span className="font-mono font-bold text-foreground truncate">{pg?.databaseName || "—"}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Latensi</span>
                <span className="font-mono font-bold text-[#00AA5B] tabular-nums">
                  {pg ? `${pg.latencyMs} ms` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Koneksi</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {pg ? `${pg.totalConnections}/${pg.maxConnections}` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Bucket R2</span>
                <span className="font-mono font-semibold text-foreground truncate">{r2?.bucket || "—"}</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Scrollable Content Canvas */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-white dark:bg-[#0A0A0A] px-3.5 py-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto pb-16 space-y-5">
            {/* ─── SECTION 1: VPS SERVER ──────────────────────────────────────── */}
            {section === "vps" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-headline font-bold text-foreground">
                      VPS Server &amp; Runtime
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Statistik CPU, RAM, penyimpanan disk, dan spesifikasi host aktif.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {/* Resource Utilization */}
                  <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                    <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                      <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                        <MemoryStick className="w-4 h-4 text-[#00AA5B]" />
                        Penggunaan Resource
                      </CardTitle>
                      <CardDescription className="text-xs text-muted-foreground">
                        Status RAM, disk sistem, dan memori proses Node.js.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-5 space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-foreground">RAM Sistem</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {vps
                              ? `${formatBytes(vps.memory.usedBytes)} / ${formatBytes(vps.memory.totalBytes)} (${vps.memory.usedPct}%)`
                              : "—"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-neutral-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              (vps?.memory.usedPct || 0) > 85 ? "bg-rose-500" : "bg-[#00AA5B]"
                            )}
                            style={{ width: `${Math.min(100, vps?.memory.usedPct || 0)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          Tersisa {vps ? formatBytes(vps.memory.freeBytes) : "—"} · Node RSS:{" "}
                          {vps ? formatBytes(vps.processMemory.rssBytes) : "—"} · Heap:{" "}
                          {vps ? formatBytes(vps.processMemory.heapUsedBytes) : "—"}
                        </p>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-border/60 dark:border-white/[0.06]">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-foreground">Penyimpanan Disk</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {vps?.disk.available
                              ? `${formatBytes(vps.disk.usedBytes)} / ${formatBytes(vps.disk.totalBytes)} (${vps.disk.usedPct}%)`
                              : "Tidak tersedia"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-neutral-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              (vps?.disk.usedPct || 0) > 85 ? "bg-rose-500" : "bg-blue-500"
                            )}
                            style={{ width: `${Math.min(100, vps?.disk.usedPct || 0)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {vps?.disk.available
                            ? `Kosong ${formatBytes(vps.disk.freeBytes)} (${vps.disk.path})`
                            : "Statistik disk tidak didukung OS host."}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* System Specs */}
                  <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                    <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                      <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                        <Cpu className="w-4 h-4 text-[#00AA5B]" />
                        Spesifikasi Server
                      </CardTitle>
                      <CardDescription className="text-xs text-muted-foreground">
                        Detail host, sistem operasi, dan koneksi database.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-5">
                      <div className="rounded-xl border border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] divide-y divide-border/60 dark:divide-white/[0.06] text-xs">
                        {[
                          { label: "Hostname", value: vps?.hostname || "—" },
                          { label: "OS / Arch", value: vps ? `${vps.platform} (${vps.arch}) · ${vps.release}` : "—" },
                          { label: "CPU", value: vps ? `${vps.cpuCores} Core · ${vps.cpuModel}` : "—" },
                          { label: "Load Avg", value: vps ? vps.loadAvg.join(" / ") : "—" },
                          { label: "Node.js", value: vps?.nodeVersion || "—" },
                          { label: "Uptime OS / App", value: vps ? `${formatUptime(vps.uptimeSeconds)} / ${formatUptime(vps.processUptimeSeconds)}` : "—" },
                          { label: "PostgreSQL Host", value: vps?.dbHost || "—" },
                        ].map((row, idx) => (
                          <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <span className="text-muted-foreground shrink-0">{row.label}</span>
                            <span className="font-mono font-semibold text-foreground text-right truncate max-w-[65%]">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

            {/* ─── SECTION 2: POSTGRESQL (FOLDER CARDS -> IN-PAGE TABLE VIEW) ── */}
            {section === "postgres" && (
              <div className="space-y-4">
                {!activeTable ? (
                  <>
                    {/* Folder Grid Header + Search */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-lg sm:text-xl font-headline font-bold text-foreground">
                            Database PostgreSQL
                          </h2>
                          <Badge
                            variant="outline"
                            className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/25"
                          >
                            {pg?.databaseName || "marketpoint"} · {pg ? formatBytes(pg.sizeBytes) : "—"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Pilih tabel untuk melihat isi baris, menjalankan vacuum, atau menghapus data.
                        </p>
                      </div>

                      <div className="relative w-full sm:w-64 shrink-0">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                          placeholder="Cari tabel..."
                          value={tableSearch}
                          onChange={(e) => setTableSearch(e.target.value)}
                          className="h-9 pl-8 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                        />
                      </div>
                    </div>

                    {/* Table Folder Cards Grid */}
                    {loading ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <Card
                            key={i}
                            className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] p-4 space-y-3"
                          >
                            <div className="flex items-center gap-3">
                              <Skeleton className="w-10 h-10 rounded-xl" />
                              <div className="space-y-1.5 flex-1">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-3 w-20" />
                              </div>
                            </div>
                            <Skeleton className="h-3 w-full" />
                          </Card>
                        ))}
                      </div>
                    ) : filteredTables.length === 0 ? (
                      <Card className="border border-dashed border-border dark:border-white/10 shadow-none rounded-2xl bg-white dark:bg-[#141414] p-12 text-center">
                        <Database className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-foreground">Tabel tidak ditemukan</p>
                      </Card>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {filteredTables.map((tbl) => (
                          <button
                            key={tbl.name}
                            type="button"
                            onClick={() => handleOpenTable(tbl.name)}
                            className="group text-left rounded-2xl border border-border/80 dark:border-white/[0.08] bg-white dark:bg-[#141414] hover:border-[#00AA5B]/50 transition-all p-4 flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-[#00AA5B]/10 border border-[#00AA5B]/20 text-[#00AA5B] flex items-center justify-center shrink-0 group-hover:bg-[#00AA5B] group-hover:text-white transition-colors">
                                  <Table2 className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                                    {tbl.name}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                    {tbl.rowEstimate.toLocaleString("id-ID")} baris
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-[#00AA5B] shrink-0 mt-1 transition-colors" />
                            </div>

                            <div className="pt-2.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>
                                Data {formatBytes(tbl.tableBytes)} · Idx {formatBytes(tbl.indexBytes)}
                              </span>
                              <span className="font-mono font-bold text-foreground">
                                {formatBytes(tbl.totalBytes)}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  /* ─── IN-PAGE TABLE DETAIL VIEW (NO DIALOG!) ────────────────── */
                  <div className="space-y-4">
                    {/* Breadcrumb & Actions Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTable(null)}
                          className="h-9 px-3 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Kembali
                        </Button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="font-mono text-sm sm:text-base font-bold text-foreground truncate">
                              {activeTable}
                            </h2>
                            <Badge
                              variant="outline"
                              className="text-[10px] font-mono px-2 py-0.5 rounded-lg border-border dark:border-white/10 tabular-nums"
                            >
                              {tableTotalRows.toLocaleString("id-ID")} baris
                            </Badge>
                            {activeTableMeta && (
                              <Badge
                                variant="outline"
                                className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/25 tabular-nums"
                              >
                                {formatBytes(activeTableMeta.totalBytes)}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            PK: {tablePk || "Tidak ada"} · {tableColumns.length} kolom
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {selectedRowPks.length > 0 && (
                          <Button
                            size="sm"
                            onClick={() => setConfirmDeleteRowVals(selectedRowPks)}
                            className="h-8 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus {selectedRowPks.length} Baris
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => loadTableRows(activeTable, tableOffset)}
                          disabled={tableRowsLoading}
                          className="h-8 px-3 rounded-xl text-xs font-semibold border-border dark:border-white/10 bg-white dark:bg-[#141414] gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className={cn("w-3.5 h-3.5", tableRowsLoading && "animate-spin text-[#00AA5B]")} />
                          Muat Ulang
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={vacuumingTable === activeTable}
                          onClick={() => handleVacuumTable(activeTable)}
                          className="h-8 px-3 rounded-xl text-xs font-semibold border-border dark:border-white/10 bg-white dark:bg-[#141414] gap-1.5 cursor-pointer"
                        >
                          {vacuumingTable === activeTable ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#00AA5B]" />
                          )}
                          Vacuum
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setTruncateTableName(activeTable);
                            setTruncateConfirmInput("");
                          }}
                          className="h-8 px-3 rounded-xl text-xs font-semibold border-rose-500/30 bg-rose-500/5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Kosongkan
                        </Button>
                      </div>
                    </div>

                    {/* Full-Width Data Table Card */}
                    <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                      <div className="overflow-x-auto">
                        {tableRowsLoading ? (
                          <Table className="min-w-[700px]">
                            <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                              <TableRow className="border-b border-border/70 dark:border-white/[0.06] hover:bg-transparent">
                                <TableHead className="w-14 px-3 h-10">
                                  <Skeleton className="h-3 w-8 rounded" />
                                </TableHead>
                                {Array.from({ length: Math.max(5, Math.min(tableColumns.length || 6, 7)) }).map((_, i) => (
                                  <TableHead key={i} className="px-3.5 h-10">
                                    <Skeleton className="h-3 w-20 rounded" />
                                  </TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Array.from({ length: 6 }).map((_, rIdx) => (
                                <TableRow
                                  key={rIdx}
                                  className="border-b border-border/50 dark:border-white/[0.05] hover:bg-transparent"
                                >
                                  <TableCell className="px-3 py-3">
                                    <Skeleton className="h-6 w-6 rounded-lg" />
                                  </TableCell>
                                  {Array.from({ length: Math.max(5, Math.min(tableColumns.length || 6, 7)) }).map((_, cIdx) => (
                                    <TableCell key={cIdx} className="px-3.5 py-3">
                                      <Skeleton
                                        className={cn(
                                          "h-3.5 rounded",
                                          cIdx === 0 ? "w-24" : cIdx === 1 ? "w-36" : "w-28"
                                        )}
                                      />
                                    </TableCell>
                                  ))}
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : tableRows.length === 0 ? (
                          <div className="p-12 text-center text-xs text-muted-foreground">
                            Tabel <code className="font-mono font-bold text-foreground">{activeTable}</code> kosong (0 baris).
                          </div>
                        ) : (
                          <Table className="min-w-[700px]">
                            <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                              <TableRow className="border-b border-border/70 dark:border-white/[0.06] hover:bg-transparent">
                                {tablePk && (
                                  <TableHead className="w-20 px-3 h-10">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={toggleSelectAllVisibleRows}
                                        className="text-muted-foreground hover:text-foreground cursor-pointer flex items-center"
                                        title="Pilih semua baris di halaman ini"
                                      >
                                        {allVisibleRowsSelected ? (
                                          <CheckSquare className="w-4 h-4 text-[#00AA5B]" />
                                        ) : (
                                          <Square className="w-4 h-4" />
                                        )}
                                      </button>
                                      <span className="text-[10px] font-bold uppercase text-muted-foreground">
                                        Aksi
                                      </span>
                                    </div>
                                  </TableHead>
                                )}
                                {tableColumns.map((col) => (
                                  <TableHead
                                    key={col.name}
                                    className="text-[10px] font-mono font-bold text-muted-foreground whitespace-nowrap px-3.5 h-10"
                                  >
                                    {col.name}
                                  </TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {tableRows.map((row, idx) => {
                                const pkVal = tablePk ? row[tablePk] : null;
                                return (
                                  <TableRow
                                    key={pkVal !== null ? String(pkVal) : idx}
                                    className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03]"
                                  >
                                    {tablePk && (
                                      <TableCell className="px-3 py-2.5">
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => pkVal !== null && toggleSelectRowPk(String(pkVal))}
                                            className="text-muted-foreground hover:text-foreground cursor-pointer flex items-center"
                                          >
                                            {pkVal !== null && selectedRowPks.includes(String(pkVal)) ? (
                                              <CheckSquare className="w-4 h-4 text-[#00AA5B]" />
                                            ) : (
                                              <Square className="w-4 h-4" />
                                            )}
                                          </button>
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            disabled={deletingRows}
                                            onClick={() => pkVal !== null && setConfirmDeleteRowVals([String(pkVal)])}
                                            title={`Hapus baris (${tablePk}=${pkVal})`}
                                            className="h-7 w-7 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </Button>
                                        </div>
                                      </TableCell>
                                    )}
                                    {tableColumns.map((col) => {
                                      const text = formatCellValue(row[col.name]);
                                      return (
                                        <TableCell
                                          key={col.name}
                                          className="font-mono text-[11px] text-foreground px-3.5 py-2.5 max-w-[260px] truncate"
                                          title={text}
                                        >
                                          {text}
                                        </TableCell>
                                      );
                                    })}
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        )}
                      </div>

                      {/* Table Pagination Footer */}
                      <div className="px-4 py-3 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {tableTotalRows === 0
                            ? "0 baris"
                            : `Menampilkan ${tableOffset + 1}–${Math.min(
                                tableOffset + PAGE_SIZE,
                                tableTotalRows
                              )} dari ${tableTotalRows.toLocaleString("id-ID")} baris`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={tableOffset <= 0 || tableRowsLoading}
                            onClick={() =>
                              loadTableRows(activeTable, Math.max(0, tableOffset - PAGE_SIZE))
                            }
                            className="h-8 px-2.5 rounded-lg text-xs font-semibold gap-1 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" /> Prev
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={tableOffset + PAGE_SIZE >= tableTotalRows || tableRowsLoading}
                            onClick={() => loadTableRows(activeTable, tableOffset + PAGE_SIZE)}
                            className="h-8 px-2.5 rounded-lg text-xs font-semibold gap-1 cursor-pointer"
                          >
                            Next <ChevronRight className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </div>
                )}
              </div>
            )}

            {/* ─── SECTION 3: CLOUDFLARE R2 (FOLDER CARDS -> IN-PAGE FILE TABLE) */}
            {section === "r2" && (
              <div className="space-y-4">
                {r2?.error && (
                  <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{r2.error}</span>
                  </div>
                )}

                {!activeR2Folder ? (
                  <>
                    {/* Bucket Usage Summary Card */}
                    <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                      <CardContent className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Cloud className="w-4 h-4 text-[#00AA5B]" />
                            <span className="text-sm font-headline font-bold text-foreground">
                              Cloudflare R2 · <code className="font-mono">{r2?.bucket || "market"}</code>
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-foreground tabular-nums">
                            {r2
                              ? `${formatBytes(r2.totalBytes)} / ${r2.limitGb} GB (${r2.usedPct}%)`
                              : "—"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-neutral-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#00AA5B] transition-all"
                            style={{
                              width: `${Math.min(100, Math.max(r2?.totalBytes ? 1 : 0, r2?.usedPct || 0))}%`,
                            }}
                          />
                        </div>
                      </CardContent>
                    </Card>

                    {/* Folder Cards Grid */}
                    {loading ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <Card
                            key={i}
                            className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] p-4 space-y-3"
                          >
                            <Skeleton className="w-10 h-10 rounded-xl" />
                            <Skeleton className="h-4 w-28" />
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {/* All Files Folder Card */}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveR2Folder("ALL");
                            setR2Search("");
                            setSelectedR2Keys([]);
                          }}
                          className="group text-left rounded-2xl border border-[#00AA5B]/30 bg-[#00AA5B]/5 hover:border-[#00AA5B] transition-all p-4 flex flex-col justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#00AA5B] text-white flex items-center justify-center shrink-0">
                                <FolderOpen className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-headline font-bold text-foreground truncate">
                                  Semua File
                                </p>
                                <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                  {(r2?.totalFiles || 0).toLocaleString("id-ID")} objek
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#00AA5B] shrink-0 mt-1" />
                          </div>
                          <div className="pt-2.5 border-t border-[#00AA5B]/20 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                            <span>Seluruh folder bucket</span>
                            <span className="font-mono font-bold text-[#00AA5B]">
                              {r2 ? formatBytes(r2.totalBytes) : "0 B"}
                            </span>
                          </div>
                        </button>

                        {/* Individual Folder Cards */}
                        {(r2?.folders || []).map((folder) => (
                          <button
                            key={folder.name}
                            type="button"
                            onClick={() => {
                              setActiveR2Folder(folder.name);
                              setR2Search("");
                              setSelectedR2Keys([]);
                            }}
                            className="group text-left rounded-2xl border border-border/80 dark:border-white/[0.08] bg-white dark:bg-[#141414] hover:border-[#00AA5B]/50 transition-all p-4 flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center shrink-0 group-hover:bg-amber-500 group-hover:text-white transition-colors">
                                  <Folder className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                                    /{folder.name}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                    {folder.count.toLocaleString("id-ID")} file
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-[#00AA5B] shrink-0 mt-1 transition-colors" />
                            </div>
                            <div className="pt-2.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>Folder R2</span>
                              <span className="font-mono font-bold text-foreground">
                                {folder.formatted}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  /* ─── IN-PAGE R2 FOLDER FILE LIST VIEW ──────────────────────── */
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setActiveR2Folder(null);
                            setSelectedR2Keys([]);
                          }}
                          className="h-9 px-3 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Kembali
                        </Button>
                        <div className="min-w-0">
                          <h2 className="font-mono text-sm sm:text-base font-bold text-foreground truncate">
                            {activeR2Folder === "ALL" ? "Semua File R2" : `/${activeR2Folder}`}
                          </h2>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {filteredR2Objects.length.toLocaleString("id-ID")} file ditampilkan
                          </p>
                        </div>
                      </div>

                      {selectedR2Keys.length > 0 && (
                        <Button
                          size="sm"
                          onClick={() => setConfirmDeleteR2Keys(selectedR2Keys)}
                          className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus {selectedR2Keys.length} File Dipilih
                        </Button>
                      )}
                    </div>

                    <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                      <div className="p-3.5 sm:p-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex items-center justify-between gap-3">
                        <div className="relative flex-1 max-w-md">
                          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                          <Input
                            placeholder="Cari nama file di folder ini..."
                            value={r2Search}
                            onChange={(e) => setR2Search(e.target.value)}
                            className="h-9 pl-8 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                          />
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <Table className="min-w-[700px]">
                          <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                            <TableRow className="border-b border-border/70 dark:border-white/[0.06] hover:bg-transparent">
                              <TableHead className="w-10 px-4 h-10">
                                <button
                                  type="button"
                                  onClick={toggleSelectAllVisibleR2}
                                  className="text-muted-foreground hover:text-foreground cursor-pointer flex items-center"
                                  title="Pilih semua"
                                >
                                  {allVisibleR2Selected ? (
                                    <CheckSquare className="w-4 h-4 text-[#00AA5B]" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              </TableHead>
                              <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground h-10">
                                File
                              </TableHead>
                              <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right h-10">
                                Ukuran
                              </TableHead>
                              <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right h-10">
                                Diperbarui
                              </TableHead>
                              <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right px-5 h-10">
                                Aksi
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredR2Objects.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                                  Tidak ada file yang cocok.
                                </TableCell>
                              </TableRow>
                            ) : (
                              filteredR2Objects.map((obj) => {
                                const isChecked = selectedR2Keys.includes(obj.key);
                                return (
                                  <TableRow
                                    key={obj.key}
                                    className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03]"
                                  >
                                    <TableCell className="px-4 py-3">
                                      <button
                                        type="button"
                                        onClick={() => toggleSelectR2Key(obj.key)}
                                        className="text-muted-foreground hover:text-foreground cursor-pointer flex items-center"
                                      >
                                        {isChecked ? (
                                          <CheckSquare className="w-4 h-4 text-[#00AA5B]" />
                                        ) : (
                                          <Square className="w-4 h-4" />
                                        )}
                                      </button>
                                    </TableCell>
                                    <TableCell className="py-3 max-w-[340px]">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        <span className="font-mono text-xs font-medium text-foreground truncate" title={obj.key}>
                                          {obj.key}
                                        </span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="py-3 text-right font-mono text-xs text-foreground tabular-nums">
                                      {formatBytes(obj.size)}
                                    </TableCell>
                                    <TableCell className="py-3 text-right text-[11px] text-muted-foreground tabular-nums">
                                      {obj.lastModified
                                        ? new Date(obj.lastModified).toLocaleDateString("id-ID", {
                                            day: "2-digit",
                                            month: "short",
                                            year: "numeric",
                                          })
                                        : "—"}
                                    </TableCell>
                                    <TableCell className="px-5 py-3 text-right">
                                      <div className="flex items-center justify-end gap-1">
                                        {obj.url && (
                                          <>
                                            <Button
                                              size="icon"
                                              variant="ghost"
                                              onClick={() => copyText(obj.url!, obj.key)}
                                              title="Salin URL CDN"
                                              className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                                            >
                                              {copiedKey === obj.key ? (
                                                <Check className="w-3.5 h-3.5 text-[#00AA5B]" />
                                              ) : (
                                                <Copy className="w-3.5 h-3.5" />
                                              )}
                                            </Button>
                                            <Button
                                              asChild
                                              size="icon"
                                              variant="ghost"
                                              title="Buka File"
                                              className="h-7 w-7 rounded-lg text-muted-foreground hover:text-[#00AA5B]"
                                            >
                                              <a href={obj.url} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink className="w-3.5 h-3.5" />
                                              </a>
                                            </Button>
                                          </>
                                        )}
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          onClick={() => setConfirmDeleteR2Keys([obj.key])}
                                          title="Hapus Objek R2"
                                          className="h-7 w-7 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ─── DELETE SINGLE / BULK ROW CONFIRMATION DIALOG ────────────────────── */}
      <Dialog
        open={Boolean(confirmDeleteRowVals && confirmDeleteRowVals.length > 0)}
        onOpenChange={(open) => !open && setConfirmDeleteRowVals(null)}
      >
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-md rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414] border-border dark:border-white/10">
          <DialogHeader className="px-5 py-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Hapus {confirmDeleteRowVals?.length || 0} Baris Data?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Data yang dihapus dari tabel <code className="font-mono font-semibold text-foreground">{activeTable}</code> tidak dapat dikembalikan.
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 max-h-52 overflow-y-auto space-y-1.5 text-xs">
            {(confirmDeleteRowVals || []).slice(0, 10).map((val) => (
              <div
                key={val}
                className="rounded-lg bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-muted-foreground font-mono text-[10px] shrink-0">{tablePk || "ID"}</span>
                <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 truncate">
                  {val}
                </span>
              </div>
            ))}
            {(confirmDeleteRowVals?.length || 0) > 10 && (
              <p className="text-[11px] text-muted-foreground pt-1">
                +{(confirmDeleteRowVals?.length || 0) - 10} baris lainnya...
              </p>
            )}
          </div>

          <DialogFooter className="px-5 py-3.5 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={deletingRows}
              onClick={() => setConfirmDeleteRowVals(null)}
              className="h-9 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Batal
            </Button>
            <Button
              size="sm"
              disabled={deletingRows}
              onClick={handleConfirmDeleteRows}
              className="h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {deletingRows && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Ya, Hapus {confirmDeleteRowVals?.length || 0} Baris
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── TRUNCATE TABLE CONFIRMATION DIALOG ──────────────────────────────── */}
      <Dialog
        open={Boolean(truncateTableName)}
        onOpenChange={(open) => !open && setTruncateTableName(null)}
      >
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-md rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414] border-border dark:border-white/10">
          <DialogHeader className="px-5 py-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Kosongkan Tabel PostgreSQL?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Menjalankan <code className="font-mono">TRUNCATE ... CASCADE</code> dan menghapus seluruh baris secara permanen.
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 space-y-3">
            <p className="text-xs text-foreground">
              Ketik nama tabel{" "}
              <code className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono font-bold">
                {truncateTableName}
              </code>{" "}
              untuk konfirmasi:
            </p>
            <Input
              value={truncateConfirmInput}
              onChange={(e) => setTruncateConfirmInput(e.target.value)}
              placeholder={truncateTableName || ""}
              className="h-9 rounded-xl font-mono text-xs bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10"
            />
          </div>

          <DialogFooter className="px-5 py-3.5 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={truncating}
              onClick={() => setTruncateTableName(null)}
              className="h-9 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Batal
            </Button>
            <Button
              size="sm"
              disabled={truncating || truncateConfirmInput.trim() !== truncateTableName}
              onClick={handleConfirmTruncate}
              className="h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {truncating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Kosongkan Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── DELETE R2 OBJECTS CONFIRMATION DIALOG ───────────────────────────── */}
      <Dialog
        open={Boolean(confirmDeleteR2Keys && confirmDeleteR2Keys.length > 0)}
        onOpenChange={(open) => !open && setConfirmDeleteR2Keys(null)}
      >
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-md rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414] border-border dark:border-white/10">
          <DialogHeader className="px-5 py-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Hapus {confirmDeleteR2Keys?.length || 0} File dari Cloudflare R2?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              File yang dihapus dari bucket R2 tidak dapat dipulihkan kembali.
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 max-h-48 overflow-y-auto space-y-1.5">
            {(confirmDeleteR2Keys || []).slice(0, 10).map((k) => (
              <p
                key={k}
                className="font-mono text-[11px] text-foreground bg-[#FAFAFA] dark:bg-[#0F0F0F] px-2.5 py-1.5 rounded-lg border border-border/60 dark:border-white/[0.06] truncate"
              >
                {k}
              </p>
            ))}
            {(confirmDeleteR2Keys?.length || 0) > 10 && (
              <p className="text-[11px] text-muted-foreground">
                +{(confirmDeleteR2Keys?.length || 0) - 10} file lainnya...
              </p>
            )}
          </div>

          <DialogFooter className="px-5 py-3.5 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={deletingR2}
              onClick={() => setConfirmDeleteR2Keys(null)}
              className="h-9 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Batal
            </Button>
            <Button
              size="sm"
              disabled={deletingR2}
              onClick={handleConfirmDeleteR2}
              className="h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {deletingR2 && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Ya, Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
