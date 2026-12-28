"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Image as ImageIcon,
  Copy,
  Check,
  Trash2,
  Loader2,
  Eye,
  Search,
  Plus,
  CloudUpload,
  FolderOpen,
  Server,
  X,
  CheckSquare,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useUser, useAuth } from "@/firebase";
import { cn } from "@/lib/utils";

export interface GalleryItem {
  id: string;
  name: string;
  url: string;
  category: "badge" | "banner" | "icon" | "background" | string;
  folder: string;
  size?: number;
  type?: string;
  created_at?: string;
}

interface GalleryManagerProps {
  category: "badge" | "banner" | "icon" | "background";
  title: string;
  description: string;
  icon: React.ElementType;
  folder: string;
}

export function GalleryManager({
  category,
  title,
  description,
  icon: IconComponent,
  folder,
}: GalleryManagerProps) {
  const { toast } = useToast();
  const { user } = useUser();
  const auth = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isIconOrBadge = category === "icon" || category === "badge";

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const activeUser = user || auth?.currentUser;
    if (!activeUser) return {};
    try {
      const token = await activeUser.getIdToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch {
      return {};
    }
  };

  const [mounted, setMounted] = useState(false);
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<GalleryItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [dbSize, setDbSize] = useState<string>("0 KB");

  const fetchGalleryItems = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/gallery?category=${category}`, { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setItems(data.data);
        if (data.dbSize) setDbSize(data.dbSize);
      }
    } catch (e) {
      console.warn("Gagal mengambil data galeri:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchGalleryItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    }
  };

  const handleFileUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;

    const allFiles = Array.from(files);
    const validFiles = allFiles.filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|svg|gif|avif|jfif|heic|heif)$/i.test(f.name));
    const skippedCount = allFiles.length - validFiles.length;

    if (validFiles.length === 0) {
      toast({
        variant: "destructive",
        title: "File Ditolak",
        description: "Tidak ada file gambar valid. Gunakan PNG, JPG, WEBP, atau SVG.",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploading(true);
    setUploadProgress(2);
    setUploadStatusText(`0/${validFiles.length}`);

    let completedCount = 0;
    let successCount = 0;
    const failedNames: string[] = [];

    // Cache auth header for the batch (refreshed periodically on large 100+ batches)
    let authHeaders = await getAuthHeaders();

    const uploadSingleWithRetry = async (file: File, idx: number): Promise<boolean> => {
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          if (idx > 0 && idx % 40 === 0 && attempt === 1) {
            authHeaders = await getAuthHeaders();
          }
          const formData = new FormData();
          formData.append("file", file);
          formData.append("folder", folder);
          formData.append("type", category);

          const res = await fetch("/api/upload", {
            method: "POST",
            headers: authHeaders,
            body: formData,
          });

          const data = await res.json().catch(() => ({}));
          if (res.ok && data.url) {
            return true;
          }

          // Don't retry 400/401/403 client errors
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            console.warn(`[GALLERY UPLOAD] ${file.name} rejected (${res.status}):`, data.error);
            return false;
          }

          // Retry on 429 / 5xx with small backoff
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, attempt * 600));
          }
        } catch (err) {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, attempt * 600));
          } else {
            console.warn(`[GALLERY UPLOAD] ${file.name} failed after retries:`, err);
          }
        }
      }
      return false;
    };

    // Controlled concurrency worker pool (3 parallel uploads so 100+ files finish fast & reliably without dropping)
    const CONCURRENCY = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < validFiles.length) {
        const myIdx = cursor++;
        const file = validFiles[myIdx];
        const ok = await uploadSingleWithRetry(file, myIdx);
        if (ok) successCount++;
        else failedNames.push(file.name);
        completedCount++;
        setUploadStatusText(`${completedCount}/${validFiles.length}`);
        setUploadProgress(Math.min(99, Math.round((completedCount / validFiles.length) * 100)));
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, validFiles.length) }, () => worker())
    );

    setUploadProgress(100);
    setUploading(false);
    setUploadStatusText("");

    if (successCount > 0) {
      await fetchGalleryItems();
    }

    if (failedNames.length === 0 && skippedCount === 0) {
      toast({
        title: "Semua Gambar Berhasil Diunggah!",
        description: `${successCount}/${validFiles.length} file berhasil disimpan ke Cloudflare R2 (${folder}).`,
      });
    } else if (successCount > 0) {
      toast({
        title: `Upload Selesai (${successCount}/${validFiles.length} berhasil)`,
        description: `${failedNames.length > 0 ? `${failedNames.length} gagal: ${failedNames.slice(0, 3).join(", ")}${failedNames.length > 3 ? "..." : ""}. ` : ""}${skippedCount > 0 ? `${skippedCount} bukan gambar dilewati.` : ""}`,
      });
    } else {
      toast({
        variant: "destructive",
        title: "Gagal Mengunggah",
        description: `0/${validFiles.length} file berhasil diunggah. Pastikan akun admin aktif dan coba lagi.`,
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteItem = async (item: GalleryItem) => {
    setDeletingId(item.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/gallery?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
        headers,
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "Item Dihapus",
          description: `Gambar ${item.name} telah dihapus dari database & Cloudflare R2.`,
        });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        if (selectedPreview?.id === item.id) setSelectedPreview(null);
        await fetchGalleryItems();
      } else {
        throw new Error(data.error || "Gagal menghapus item.");
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menghapus",
        description: err.message || "Gagal menghapus item.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      const headers = await getAuthHeaders();
      const idsArray = Array.from(selectedIds);
      const res = await fetch(`/api/admin/gallery`, {
        method: "DELETE",
        headers: {
          ...headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ids: idsArray }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "Hapus Massal Berhasil",
          description: `${data.deletedCount ?? idsArray.length} gambar dihapus dari database & Cloudflare R2.`,
        });
        setSelectedIds(new Set());
        await fetchGalleryItems();
      } else {
        throw new Error(data.error || "Gagal menghapus item terpilih.");
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Hapus Massal",
        description: err.message || "Terjadi kesalahan saat menghapus item terpilih.",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleCopyUrl = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast({
      title: "URL Tersalin!",
      description: "Link CDN Cloudflare R2 berhasil disalin.",
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (!mounted) return null;

  const allSelected = filteredItems.length > 0 && selectedIds.size === filteredItems.length;

  return (
    <main className="p-3.5 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 bg-[#F8FAFC] dark:bg-[#0A0A0A] min-h-screen">
      {/* Hidden File Input */}
      <Input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => e.target.files && handleFileUpload(e.target.files)}
        className="hidden"
        id={`upload-input-${category}`}
      />

      {/* Top Header Bar (Clean on Mobile & Desktop) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-[#00AA5B]/20 text-[#00AA5B] flex items-center justify-center shrink-0">
            <IconComponent className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              {title}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-neutral-400 leading-snug mt-0.5 line-clamp-2">
              {description}
            </p>
          </div>
        </div>

        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs h-10 sm:h-9 px-4 gap-2 shadow-xs w-full sm:w-auto shrink-0 cursor-pointer"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
          <span>
            {uploading
              ? `Mengunggah ${uploadStatusText} (${uploadProgress}%)...`
              : `Upload ${category === "icon" ? "Icon" : "Gambar"}`}
          </span>
        </Button>
      </div>

      {/* Compact 3-Column Summary Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <ImageIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="truncate">Total Aset</span>
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
            {items.length.toLocaleString("id-ID")}
            <span className="text-[10px] sm:text-xs font-semibold text-slate-400 ml-1">file</span>
          </p>
        </div>

        <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <FolderOpen className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
            <span className="truncate">Folder R2</span>
          </div>
          <p className="text-[11px] sm:text-sm font-bold font-mono text-[#00AA5B] truncate leading-tight pt-0.5">
            {folder}
          </p>
        </div>

        <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Server className="w-3.5 h-3.5 text-purple-500 shrink-0" />
            <span className="truncate">Database</span>
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-purple-600 dark:text-purple-400 tabular-nums leading-tight truncate">
            {dbSize}
          </p>
        </div>
      </div>

      {/* Main Gallery Card */}
      <Card className="border-slate-200/80 dark:border-neutral-800 shadow-2xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
        <CardHeader className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-neutral-800 space-y-3">
          {/* Search + Bulk Actions Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari nama file di ${folder}...`}
                className="h-9 pl-9 pr-8 rounded-xl bg-slate-50 dark:bg-neutral-900 border-slate-200/80 dark:border-neutral-800 text-xs font-medium focus-visible:ring-[#00AA5B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {filteredItems.length > 0 && (
                <Button
                  type="button"
                  onClick={handleToggleSelectAll}
                  variant="outline"
                  size="sm"
                  className={cn(
                    "h-9 rounded-xl text-xs font-bold gap-1.5 flex-1 sm:flex-initial cursor-pointer",
                    allSelected
                      ? "border-[#00AA5B] text-[#00AA5B] bg-emerald-50/50 dark:bg-emerald-950/30"
                      : "border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200"
                  )}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{allSelected ? "Batal Semua" : "Pilih Semua"}</span>
                </Button>
              )}

              {selectedIds.size > 0 && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      disabled={bulkDeleting}
                      className="h-9 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white gap-1.5 flex-1 sm:flex-initial cursor-pointer"
                    >
                      {bulkDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Hapus ({selectedIds.size})</span>
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800 p-5">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Trash2 className="w-5 h-5 text-rose-500" /> Hapus {selectedIds.size} Gambar Terpilih?
                      </AlertDialogTitle>
                      <AlertDialogDescription className="text-xs text-slate-600 dark:text-neutral-400 leading-relaxed pt-1">
                        Semua {selectedIds.size} berkas akan dihapus permanen dari database &amp; Cloudflare R2. Tindakan ini tidak dapat dibatalkan.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-3 flex-row justify-end gap-2">
                      <AlertDialogCancel className="mt-0 rounded-xl text-xs font-bold h-9 bg-slate-100 hover:bg-slate-200 text-slate-700 border-0">
                        Batal
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleBulkDelete}
                        className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs h-9 px-4"
                      >
                        Ya, Hapus Semua
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>

          {/* Compact Upload Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files) handleFileUpload(e.dataTransfer.files);
            }}
            className={cn(
              "border-2 border-dashed rounded-xl px-4 py-3.5 transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center sm:text-left",
              isDragging
                ? "border-[#00AA5B] bg-emerald-50/60 dark:bg-emerald-950/30"
                : "border-slate-200 dark:border-neutral-800 bg-slate-50/60 dark:bg-neutral-900/50 hover:border-[#00AA5B]/50 hover:bg-emerald-50/30"
            )}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#00AA5B] flex items-center justify-center shrink-0">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                Tap atau seret gambar ke sini untuk upload ke R2
              </p>
              <p className="text-[10.5px] text-slate-400">
                PNG, WEBP, SVG, JPG • Bisa pilih banyak file sekaligus
              </p>
            </div>
          </div>

          {uploading && (
            <div className="w-full bg-slate-100 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-[#00AA5B] h-full transition-all duration-300 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}
        </CardHeader>

        {/* Gallery Grid */}
        <CardContent className="p-3.5 sm:p-5">
          {loading ? (
            <div
              className={cn(
                "grid gap-2.5 sm:gap-3.5",
                isIconOrBadge
                  ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7"
                  : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
              )}
            >
              {Array.from({ length: isIconOrBadge ? 14 : 12 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/70 dark:border-neutral-800 overflow-hidden bg-white dark:bg-[#141414]"
                >
                  <Skeleton className={cn("w-full rounded-none", isIconOrBadge ? "aspect-square" : "h-32")} />
                  <div className="p-2.5 space-y-2">
                    <Skeleton className="h-3 w-4/5 rounded" />
                    <div className="flex gap-1.5">
                      <Skeleton className="h-7 flex-1 rounded-lg" />
                      <Skeleton className="h-7 w-7 rounded-lg" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-14 px-4 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 bg-slate-100 dark:bg-neutral-800 rounded-2xl flex items-center justify-center">
                <ImageIcon className="w-7 h-7 text-slate-400" />
              </div>
              <div className="space-y-1 max-w-xs">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {searchQuery ? "Tidak Ditemukan" : `${title} Masih Kosong`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                  {searchQuery
                    ? `Tidak ada file yang cocok dengan "${searchQuery}".`
                    : `Unggah gambar pertama Anda ke folder ${folder}.`}
                </p>
              </div>
              {!searchQuery && (
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs h-9 px-5 gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Upload Sekarang
                </Button>
              )}
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-2.5 sm:gap-3.5",
                isIconOrBadge
                  ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7"
                  : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
              )}
            >
              {filteredItems.map((item) => {
                const isSelected = selectedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "group relative rounded-2xl border bg-white dark:bg-[#181818] transition-all duration-200 overflow-hidden flex flex-col justify-between",
                      isSelected
                        ? "border-[#00AA5B] ring-2 ring-[#00AA5B]/25 shadow-sm"
                        : "border-slate-200/80 dark:border-neutral-800 hover:border-[#00AA5B]/50 hover:shadow-sm"
                    )}
                  >
                    {/* Preview Area (Full-bleed 1:1 for Icons, Contain for Badges, Cover for Banners/Backgrounds) */}
                    <div
                      className={cn(
                        "w-full relative flex items-center justify-center overflow-hidden bg-slate-100/80 dark:bg-neutral-900",
                        category === "badge"
                          ? "aspect-square p-3.5 sm:p-4"
                          : category === "icon"
                          ? "aspect-square p-0"
                          : "h-32 sm:h-36 p-0"
                      )}
                      style={{
                        backgroundImage: `radial-gradient(rgba(148,163,184,0.32) 1px, transparent 1px)`,
                        backgroundSize: "12px 12px",
                      }}
                    >
                      {/* Bulk Select Checkbox */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectItem(item.id);
                        }}
                        aria-label={isSelected ? `Batal pilih ${item.name}` : `Pilih ${item.name}`}
                        className={cn(
                          "absolute top-2 left-2 z-20 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all shadow-xs cursor-pointer",
                          isSelected
                            ? "bg-[#00AA5B] border-[#00AA5B] text-white"
                            : "bg-white/90 dark:bg-neutral-900/90 border-slate-300 dark:border-neutral-600 text-transparent hover:border-[#00AA5B]"
                        )}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </button>

                      {/* File Size Pill (top-right) */}
                      <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-xs text-[9px] font-bold text-white tabular-nums leading-none">
                        {formatFileSize(item.size)}
                      </span>

                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={item.name}
                        onClick={() => {
                          if (selectedIds.size > 0) toggleSelectItem(item.id);
                          else setSelectedPreview(item);
                        }}
                        className={cn(
                          "transition-transform duration-300 group-hover:scale-105 cursor-pointer",
                          category === "badge"
                            ? "w-full h-full object-contain drop-shadow-xs"
                            : "w-full h-full object-cover"
                        )}
                        loading="lazy"
                      />

                      {/* Desktop Hover Quick Preview Overlay */}
                      <div className="hidden md:flex absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 items-center justify-center gap-1.5 p-2 backdrop-blur-[1px]">
                        <Button
                          type="button"
                          size="icon"
                          variant="secondary"
                          onClick={() => setSelectedPreview(item)}
                          className="w-8 h-8 rounded-xl bg-white text-slate-900 hover:bg-slate-100 shadow-sm cursor-pointer"
                          title="Lihat Pratinjau"
                        >
                          <Eye className="w-4 h-4 text-purple-600" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="secondary"
                          onClick={() => handleCopyUrl(item.url, item.id)}
                          className="w-8 h-8 rounded-xl bg-white text-slate-900 hover:bg-slate-100 shadow-sm cursor-pointer"
                          title="Salin URL CDN R2"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-4 h-4 text-[#00AA5B]" />
                          ) : (
                            <Copy className="w-4 h-4 text-blue-600" />
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Clean Card Footer (Always Accessible on Mobile & Desktop) */}
                    <div className="p-2 sm:p-2.5 border-t border-slate-100 dark:border-neutral-800 space-y-2">
                      <p
                        className="text-[11px] font-bold text-slate-800 dark:text-neutral-100 truncate"
                        title={item.name}
                      >
                        {item.name}
                      </p>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(item.url, item.id)}
                          className={cn(
                            "flex-1 h-7 rounded-lg text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer",
                            copiedId === item.id
                              ? "bg-[#00AA5B] text-white"
                              : "bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] hover:bg-emerald-100 dark:hover:bg-emerald-950/80"
                          )}
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              aria-label={`Hapus ${item.name}`}
                              title="Hapus permanen"
                              className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/70 inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800 p-5">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Trash2 className="w-5 h-5 text-rose-500" /> Hapus Gambar?
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-xs text-slate-600 dark:text-neutral-400 leading-relaxed pt-1">
                                Berkas <strong className="text-slate-900 dark:text-white font-mono">{item.name}</strong> akan dihapus permanen dari database dan Cloudflare R2.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="pt-3 flex-row justify-end gap-2">
                              <AlertDialogCancel className="mt-0 rounded-xl text-xs font-bold h-9 bg-slate-100 hover:bg-slate-200 text-slate-700 border-0">
                                Batal
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteItem(item)}
                                className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs h-9 px-4"
                              >
                                Ya, Hapus
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Responsive Preview Modal */}
      {selectedPreview && (
        <Dialog open={!!selectedPreview} onOpenChange={() => setSelectedPreview(null)}>
          <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800 p-5">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between gap-2 pr-6">
                <span className="truncate">{selectedPreview.name}</span>
                <Badge variant="outline" className="text-[9.5px] font-mono font-bold shrink-0">
                  {formatFileSize(selectedPreview.size)}
                </Badge>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-1">
              <div
                className="w-full h-56 sm:h-64 rounded-xl flex items-center justify-center p-4 bg-slate-100 dark:bg-neutral-900 border border-slate-200/70 dark:border-neutral-800 overflow-hidden"
                style={{
                  backgroundImage: `radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)`,
                  backgroundSize: "14px 14px",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedPreview.url}
                  alt={selectedPreview.name}
                  className="max-w-full max-h-full object-contain drop-shadow-md"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Cloudflare R2 Public URL
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={selectedPreview.url}
                    className="h-9 text-xs font-mono bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-800 rounded-xl"
                  />
                  <Button
                    size="sm"
                    onClick={() => handleCopyUrl(selectedPreview.url, selectedPreview.id)}
                    className="h-9 px-3 bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs gap-1.5 shrink-0"
                  >
                    {copiedId === selectedPreview.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === selectedPreview.id ? "Tersalin" : "Salin"}
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </main>
  );
}
