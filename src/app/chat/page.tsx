"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useUser, useFirestore } from "@/firebase";
import { subscribeToBuyerChats, deleteChatThread, ChatThread } from "@/lib/chat-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Search,
  MessageCircle,
  ChevronLeft,
  Store,
  X,
  ShieldCheck,
  LogIn,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

function formatThreadTime(ts: any): string {
  if (!ts) return "Baru saja";
  const date: Date = ts?.toDate
    ? ts.toDate()
    : ts?.seconds
    ? new Date(ts.seconds * 1000)
    : new Date(ts);
  if (isNaN(date.getTime())) return "Baru saja";

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return "Kemarin";

  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

export default function ChatIndexPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [threadsLoaded, setThreadsLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [threadFilter, setThreadFilter] = useState<"all" | "unread">("all");
  const [threadToDelete, setThreadToDelete] = useState<ChatThread | null>(null);
  const [deletingThread, setDeletingThread] = useState(false);

  // Guard against Radix Dialog leaving body pointer-events locked on close/unmount
  useEffect(() => {
    if (!threadToDelete) {
      const timer = setTimeout(() => {
        if (document.body.style.pointerEvents === "none") {
          document.body.style.pointerEvents = "";
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [threadToDelete]);

  useEffect(() => {
    return () => {
      document.body.style.pointerEvents = "";
    };
  }, []);

  const handleConfirmDeleteThread = async () => {
    if (!db || !threadToDelete) return;
    const target = threadToDelete;
    setDeletingThread(true);
    try {
      await deleteChatThread(db, target.id, "BUYER");
      setThreadToDelete(null);
      document.body.style.pointerEvents = "";
      toast({
        title: "Percakapan Dihapus",
        description: `Obrolan dengan ${target.shopName} telah dihapus.`,
      });
    } catch (err: any) {
      console.error("Error deleting chat thread:", err);
      toast({
        variant: "destructive",
        title: "Gagal Menghapus",
        description: err.message || "Tidak dapat menghapus percakapan saat ini.",
      });
    } finally {
      setDeletingThread(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!user || !db) return;

    const unsub = subscribeToBuyerChats(db, user.uid, (list) => {
      setThreads(list);
      setThreadsLoaded(true);
      // On desktop, auto-redirect to first chat if available
      if (window.innerWidth >= 768 && list.length > 0 && list[0].shopSlug) {
        router.replace(`/chat/${list[0].shopSlug}`);
      }
    });

    return () => unsub();
  }, [user, db, router]);

  const totalUnread = useMemo(
    () => threads.reduce((acc, t) => acc + (t.unreadByBuyer || 0), 0),
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return threads.filter((t) => {
      if (threadFilter === "unread" && !(t.unreadByBuyer && t.unreadByBuyer > 0)) {
        return false;
      }
      if (!q) return true;
      return (
        (t.shopName || "").toLowerCase().includes(q) ||
        (t.lastMessage || "").toLowerCase().includes(q)
      );
    });
  }, [threads, searchQuery, threadFilter]);

  if (!mounted || authLoading) {
    return (
      <div className="flex h-[100dvh] bg-[#F8FAFC] dark:bg-[#0A0A0A]">
        <div className="w-full md:w-[320px] lg:w-[360px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex flex-col p-4 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-32 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-full" />
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="space-y-2.5 flex-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 p-2">
                <Skeleton className="h-12 w-12 rounded-2xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4 rounded" />
                  <Skeleton className="h-3 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden md:flex flex-1 items-center justify-center">
          <Skeleton className="h-24 w-24 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <main className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#0A0A0A] flex items-center justify-center p-4 font-body">
        <div className="w-full max-w-sm bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.08] rounded-3xl p-7 text-center shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center mb-4">
            <MessageCircle className="w-8 h-8" />
          </div>
          <h1 className="text-lg font-bold font-headline text-slate-900 dark:text-white">
            Masuk untuk Melihat Pesan
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Login ke akun MarketPointID Anda untuk terhubung langsung dengan penjual dan melihat riwayat obrolan.
          </p>
          <div className="flex flex-col gap-2 mt-6">
            <Button
              onClick={() => router.push("/login?redirect=/chat")}
              className="w-full h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00924E] text-white font-bold text-xs gap-1.5"
            >
              <LogIn className="w-4 h-4" />
              Masuk Akun
            </Button>
            <Button
              variant="ghost"
              onClick={() => router.push("/")}
              className="w-full h-9 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Kembali ke Beranda
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="h-[100dvh] flex overflow-hidden bg-white dark:bg-[#0A0A0A] relative font-body text-[#212121] dark:text-slate-100">
      {/* Sidebar: Chat List */}
      <aside className="w-full md:w-[320px] lg:w-[360px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex flex-col shrink-0">
        {/* Sidebar Header */}
        <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/70 dark:border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.back()}
                className="h-8 w-8 -ml-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                title="Kembali"
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>
              <h1 className="text-[16px] font-bold font-headline text-slate-900 dark:text-white tracking-tight truncate">
                Pesan Masuk
              </h1>
              {totalUnread > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#00AA5B] text-white text-[10px] font-bold leading-none">
                  {totalUnread}
                </span>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push("/")}
              className="h-8 w-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 shrink-0"
              title="Jelajahi Toko"
            >
              <Store className="w-4 h-4" />
            </Button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <Input
              placeholder="Cari toko atau isi pesan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 pl-9 pr-8 rounded-xl bg-slate-100/80 dark:bg-[#1C1C1C] border-transparent focus:border-[#00AA5B]/40 focus:bg-white dark:focus:bg-[#181818] text-xs placeholder:text-slate-400 focus-visible:ring-1 focus-visible:ring-[#00AA5B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setThreadFilter("all")}
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors",
                threadFilter === "all"
                  ? "bg-slate-900 dark:bg-[#00AA5B] text-white"
                  : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]"
              )}
            >
              Semua ({threads.length})
            </button>
            <button
              type="button"
              onClick={() => setThreadFilter("unread")}
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors",
                threadFilter === "unread"
                  ? "bg-slate-900 dark:bg-[#00AA5B] text-white"
                  : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]"
              )}
            >
              Belum Dibaca {totalUnread > 0 ? `(${totalUnread})` : ""}
            </button>
          </div>
        </div>

        {/* Thread List */}
        <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-100 dark:divide-white/[0.05]">
          {!threadsLoaded ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-11 w-11 rounded-2xl shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center mb-3.5 text-slate-400">
                <MessageCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                {searchQuery
                  ? "Percakapan tidak ditemukan"
                  : threadFilter === "unread"
                  ? "Semua pesan sudah dibaca"
                  : "Belum ada percakapan"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[240px] leading-relaxed">
                {searchQuery
                  ? `Tidak ada toko atau pesan yang cocok dengan "${searchQuery}".`
                  : "Mulai obrolan langsung dari halaman toko atau produk yang Anda minati."}
              </p>
              {!searchQuery && threadFilter === "all" && (
                <Button
                  asChild
                  size="sm"
                  className="mt-4 h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00924E] text-white text-xs font-bold gap-1.5"
                >
                  <Link href="/">
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Jelajahi Produk
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const unread = thread.unreadByBuyer || 0;
              const timeDisplay = formatThreadTime(thread.lastMessageAt);

              return (
                <div
                  key={thread.id}
                  onClick={() => {
                    if (thread.shopSlug) {
                      router.push(`/chat/${thread.shopSlug}`);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && thread.shopSlug) {
                      e.preventDefault();
                      router.push(`/chat/${thread.shopSlug}`);
                    }
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 transition-colors relative text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] active:bg-slate-100/70 dark:active:bg-white/[0.05] cursor-pointer group"
                >
                  <div className="relative shrink-0">
                    <Avatar className="h-12 w-12 rounded-2xl border border-slate-200/70 dark:border-white/[0.08]">
                      <AvatarImage src={thread.shopLogo} className="object-cover" />
                      <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-sm font-bold rounded-2xl">
                        {thread.shopName?.substring(0, 1) || "T"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#00AA5B] border-2 border-white dark:border-[#111111]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center gap-2 mb-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-[13.5px] font-bold text-slate-900 dark:text-white truncate">
                          {thread.shopName}
                        </span>
                        {thread.shopSlug === "marketpoint" && (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/assets/badge/verified.png?v=3" alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/assets/badge/officials.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                          </>
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-[10.5px] shrink-0 tabular-nums",
                          unread > 0
                            ? "text-[#00AA5B] font-bold"
                            : "text-slate-400 dark:text-slate-500"
                        )}
                      >
                        {timeDisplay}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "text-xs truncate leading-relaxed",
                          unread > 0
                            ? "text-slate-900 dark:text-slate-100 font-semibold"
                            : "text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {thread.lastMessage || "Mulai percakapan..."}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {unread > 0 && (
                          <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#00AA5B] flex items-center justify-center shrink-0 text-[10px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setThreadToDelete(thread);
                          }}
                          title="Hapus chat"
                          aria-label="Hapus chat"
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 md:opacity-0 md:group-hover:opacity-100 transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Empty State (Desktop) */}
      <section className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center bg-[#F4F6F8] dark:bg-[#0A0A0A]">
        <div className="max-w-sm flex flex-col items-center">
          <div className="w-20 h-20 bg-white dark:bg-[#141414] rounded-3xl flex items-center justify-center mb-5 shadow-sm border border-slate-200/80 dark:border-white/[0.08]">
            <MessageCircle className="w-9 h-9 text-[#00AA5B]" />
          </div>
          <h2 className="text-lg font-bold font-headline text-slate-900 dark:text-white">
            Selamat Datang di Chat MarketPointID
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Pilih salah satu percakapan di sebelah kiri untuk mulai berinteraksi langsung dengan penjual toko.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/70 dark:border-white/[0.07] text-[11px] text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#00AA5B] shrink-0" />
            <span>Selalu bertransaksi di dalam MarketPointID agar terlindungi rekber</span>
          </div>
        </div>
      </section>
      {/* Delete Chat Confirmation Dialog */}
      <Dialog open={!!threadToDelete} onOpenChange={(open) => !open && !deletingThread && setThreadToDelete(null)}>
        <DialogContent className="sm:max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-2">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-bold">Hapus Percakapan?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Percakapan dengan <span className="font-semibold text-foreground">{threadToDelete?.shopName}</span> akan dihapus dari daftar Anda. Riwayat di sisi penjual tidak akan terhapus.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 mt-4">
            <Button
              type="button"
              variant="outline"
              disabled={deletingThread}
              onClick={() => setThreadToDelete(null)}
              className="flex-1 h-9 rounded-xl text-xs font-bold"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={deletingThread}
              onClick={handleConfirmDeleteThread}
              className="flex-1 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              {deletingThread ? "Menghapus..." : "Hapus Chat"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
