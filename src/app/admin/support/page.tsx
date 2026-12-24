"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Headset,
  Search,
  Send,
  Check,
  CheckCheck,
  ChevronLeft,
  ArrowLeft,
  MessageSquare,
  Trash2,
  Loader2,
  User as UserIcon,
  CheckCircle2,
  RotateCcw,
  MoreVertical,
  Copy,
  MailOpen,
  Reply,
  X,
  Ban,
} from "lucide-react";
import { Timestamp, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useUser, useFirestore } from "@/firebase";
import {
  ChatMessage,
  ChatReplyPreview,
  ChatThread,
  softDeleteChatMessage,
  setChatTypingStatus,
  deleteChatThread,
  markChatReadByShop,
  markChatUnreadByShop,
  sendChatMessage,
  subscribeToChatMessages,
  subscribeToShopChats,
} from "@/lib/chat-service";
import {
  OFFICIAL_SUPPORT_SHOP_ID,
  OFFICIAL_SUPPORT_SHOP_LOGO,
  OFFICIAL_SUPPORT_SHOP_NAME,
  OFFICIAL_SUPPORT_SHOP_SLUG,
  SUPPORT_AUTO_CLOSE_MS,
} from "@/components/mobile-official-chat-sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ChatEmojiPicker } from "@/components/chat-emoji-picker";
import { ChatRichMessage, ChatPreviewSnippet } from "@/components/chat-rich-message";
import { cn } from "@/lib/utils";

interface SupportThread extends ChatThread {
  supportStatus?: "OPEN" | "CLOSED";
  closedAt?: any;
  closedBy?: string;
}

const ADMIN_QUICK_REPLIES = [
  "Halo! Ada yang bisa tim MarketPointID bantu hari ini?",
  "Mohon informasikan nomor invoice atau ID pesanan Anda agar kami bantu cek.",
  "Baik, kendala Anda sedang kami proses. Mohon tunggu sebentar ya.",
  "Terima kasih telah menghubungi MarketPointID Official!",
];

function toDateObj(ts: any): Date | null {
  if (!ts) return null;
  const d = ts?.toDate
    ? ts.toDate()
    : ts?.seconds
    ? new Date(ts.seconds * 1000)
    : new Date(ts);
  return isNaN(d.getTime()) ? null : d;
}

function formatThreadTime(ts: any): string {
  const date = toDateObj(ts);
  if (!date) return "";
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isToday) {
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function formatMessageTime(ts: any): string {
  const date = toDateObj(ts);
  if (!date) return "";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDateSeparator(date: Date): string {
  const now = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();
  if (isSameDay(date, now)) return "Hari Ini";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, yesterday)) return "Kemarin";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ThreadListSkeleton() {
  return (
    <div className="divide-y divide-slate-100 dark:divide-neutral-800/70">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="px-3.5 py-3 flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-28 rounded" />
              <Skeleton className="h-3 w-10 rounded" />
            </div>
            <Skeleton className="h-3 w-4/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="space-y-3 p-4">
      <div className="flex justify-start">
        <Skeleton className="h-11 w-56 rounded-2xl rounded-bl-md" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-14 w-64 rounded-2xl rounded-br-md" />
      </div>
      <div className="flex justify-start">
        <Skeleton className="h-10 w-44 rounded-2xl rounded-bl-md" />
      </div>
    </div>
  );
}

export default function AdminSupportPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<"open" | "unread" | "closed" | "all">("open");
  const [searchQuery, setSearchQuery] = useState("");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatReplyPreview | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [iosVvStyle, setIosVvStyle] = useState<React.CSSProperties | undefined>(undefined);

  // Keep /admin/support pinned cleanly above keyboard on iOS Safari too
  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const syncVv = () => {
      if (Math.abs(window.innerHeight - vv.height) > 50) {
        setIosVvStyle({
          top: `${Math.round(vv.offsetTop)}px`,
          height: `${Math.round(vv.height)}px`,
          bottom: "auto",
        });
      } else {
        setIosVvStyle(undefined);
      }
    };
    syncVv();
    vv.addEventListener("resize", syncVv);
    vv.addEventListener("scroll", syncVv);
    return () => {
      vv.removeEventListener("resize", syncVv);
      vv.removeEventListener("scroll", syncVv);
    };
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastTypingSentRef = useRef<number>(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Periodic tick so stale typing indicators expire smoothly after 6s
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 2000);
    return () => clearInterval(id);
  }, []);

  const isThreadBuyerTyping = (t?: SupportThread | null) =>
    Boolean(t?.typingByBuyerAt && nowTick - Number(t.typingByBuyerAt) < 6500);

  const notifyAdminTyping = (textVal: string) => {
    if (!db || !selectedId) return;
    if (!textVal.trim()) {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      lastTypingSentRef.current = 0;
      setChatTypingStatus(db, selectedId, "SELLER", false);
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentRef.current > 2500) {
      lastTypingSentRef.current = now;
      setChatTypingStatus(db, selectedId, "SELLER", true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      lastTypingSentRef.current = 0;
      if (db && selectedId) {
        setChatTypingStatus(db, selectedId, "SELLER", false);
      }
    }, 3000);
  };

  // Clear typing status when switching thread or unmounting
  useEffect(() => {
    const currentId = selectedId;
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      lastTypingSentRef.current = 0;
      if (db && currentId) {
        setChatTypingStatus(db, currentId, "SELLER", false);
      }
    };
  }, [db, selectedId]);

  // Auto-resize multiline composer textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [replyText]);

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;

    // On mobile screens, Enter inserts a newline (like WhatsApp); user taps Send button
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      return;
    }

    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart ?? replyText.length;
      const end = target.selectionEnd ?? replyText.length;
      const nextValue = replyText.slice(0, start) + "\n" + replyText.slice(end);
      setReplyText(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 1;
      });
      return;
    }

    if (e.shiftKey) return;

    e.preventDefault();
    if (replyText.trim() && !sending) {
      handleSendReply();
    }
  };

  // Subscribe to all live chat support threads & auto-close any open session idle >= 24h
  useEffect(() => {
    if (!db) return;
    setLoadingThreads(true);
    const unsub = subscribeToShopChats(db, OFFICIAL_SUPPORT_SHOP_ID, (list) => {
      const typed = list as SupportThread[];
      setThreads(typed);
      setLoadingThreads(false);

      const nowMs = Date.now();
      for (const t of typed) {
        if (t.supportStatus === "CLOSED") continue;
        const lastDate = toDateObj(t.lastMessageAt);
        if (lastDate && nowMs - lastDate.getTime() >= SUPPORT_AUTO_CLOSE_MS) {
          updateDoc(doc(db, "chats", t.id), {
            supportStatus: "CLOSED",
            closedAt: serverTimestamp(),
            buyerClearedAt: Timestamp.now(),
            closedBy: "AUTO_24H",
            unreadByShop: 0,
            unreadByBuyer: 0,
          }).catch(() => {});
        }
      }
    });
    return () => unsub();
  }, [db]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedId) || null,
    [threads, selectedId]
  );

  const isSelectedClosed = selectedThread?.supportStatus === "CLOSED";

  const stats = useMemo(() => {
    let openCount = 0;
    let closedCount = 0;
    let unreadThreads = 0;
    for (const t of threads) {
      if (t.supportStatus === "CLOSED") closedCount++;
      else openCount++;
      if (Number(t.unreadByShop) > 0) unreadThreads++;
    }
    return { openCount, closedCount, unreadThreads };
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      const isClosed = t.supportStatus === "CLOSED";
      if (filterTab === "open" && isClosed) return false;
      if (filterTab === "closed" && !isClosed) return false;
      if (filterTab === "unread" && !(Number(t.unreadByShop) > 0)) return false;
      if (!q) return true;
      return (
        (t.buyerName || "").toLowerCase().includes(q) ||
        (t.buyerId || "").toLowerCase().includes(q) ||
        (t.lastMessage || "").toLowerCase().includes(q)
      );
    });
  }, [threads, filterTab, searchQuery]);

  // Subscribe to messages for the active support thread
  useEffect(() => {
    setReplyingTo(null);
    if (!db || !selectedId) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    const unsub = subscribeToChatMessages(
      db,
      selectedId,
      (list) => {
        setMessages(list);
        setLoadingMessages(false);
        markChatReadByShop(db, selectedId).catch(() => {});
      },
      () => {
        setLoadingMessages(false);
      }
    );

    return () => unsub();
  }, [db, selectedId]);

    const isBuyerTyping = isThreadBuyerTyping(selectedThread);
    useEffect(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages.length, selectedId, isBuyerTyping]);

  const handleSendReply = async (customText?: string) => {
    const text = (customText ?? replyText).trim();
    if (!text || !db || !user || !selectedThread || sending) return;

    const currentReply = replyingTo;
    setSending(true);
    if (!customText) setReplyText("");
    setReplyingTo(null);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    lastTypingSentRef.current = 0;

    try {
      await sendChatMessage(db, {
        shopId: OFFICIAL_SUPPORT_SHOP_ID,
        shopSlug: OFFICIAL_SUPPORT_SHOP_SLUG,
        shopName: OFFICIAL_SUPPORT_SHOP_NAME,
        shopLogo: OFFICIAL_SUPPORT_SHOP_LOGO,
        buyerId: selectedThread.buyerId,
        buyerName: selectedThread.buyerName || "Pengguna",
        buyerAvatar: selectedThread.buyerAvatar || "",
        senderId: user.uid,
        senderRole: "SELLER",
        senderName: OFFICIAL_SUPPORT_SHOP_NAME,
        senderAvatar: OFFICIAL_SUPPORT_SHOP_LOGO,
        text,
        replyTo: currentReply,
      });

      if (selectedThread.supportStatus === "CLOSED") {
        await updateDoc(doc(db, "chats", selectedThread.id), {
          supportStatus: "OPEN",
        }).catch(() => {});
      }
    } catch {
      if (!customText) setReplyText(text);
      setReplyingTo(currentReply);
      toast({
        title: "Gagal mengirim balasan",
        description: "Silakan coba lagi beberapa saat.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const scrollToMessage = (messageId: string) => {
    if (!messageId) return;
    const el = document.getElementById(`admin-support-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(messageId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1600);
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!db || !selectedThread || deletingMsgId) return;
    setDeletingMsgId(msgId);
    try {
      await softDeleteChatMessage(db, selectedThread.id, msgId);
      if (replyingTo?.messageId === msgId) setReplyingTo(null);
      toast({ title: "Pesan dihapus" });
    } catch {
      toast({
        title: "Gagal menghapus pesan",
        variant: "destructive",
      });
    } finally {
      setDeletingMsgId(null);
    }
  };

  const handleCloseConversation = async () => {
    if (!db || !user || !selectedThread || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await updateDoc(doc(db, "chats", selectedThread.id), {
        supportStatus: "CLOSED",
        closedAt: serverTimestamp(),
        buyerClearedAt: Timestamp.now(),
        closedBy: user.uid,
        unreadByShop: 0,
        unreadByBuyer: 0,
      });

      setConfirmCloseOpen(false);
      setReplyingTo(null);
      toast({
        title: "Sesi bantuan ditutup",
        description: `Chat di sisi ${selectedThread.buyerName || "Pengguna"} telah direset ke tampilan awal.`,
      });
    } catch {
      toast({
        title: "Gagal menutup percakapan",
        description: "Periksa koneksi lalu coba lagi.",
        variant: "destructive",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReopenConversation = async () => {
    if (!db || !selectedThread || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await updateDoc(doc(db, "chats", selectedThread.id), {
        supportStatus: "OPEN",
      });
      toast({
        title: "Percakapan dibuka kembali",
        description: `Anda dapat melanjutkan balasan untuk ${selectedThread.buyerName || "Pengguna"}.`,
      });
    } catch {
      toast({
        title: "Gagal membuka percakapan",
        variant: "destructive",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleMarkUnread = async () => {
    if (!db || !selectedThread) return;
    await markChatUnreadByShop(db, selectedThread.id);
    setSelectedId(null);
    toast({ title: "Ditandai belum dibaca" });
  };

  const handleCopyUid = () => {
    if (!selectedThread?.buyerId) return;
    navigator.clipboard?.writeText(selectedThread.buyerId).then(() => {
      toast({ title: "UID pengguna disalin" });
    });
  };

  const handleDeleteThread = async () => {
    if (!db || !selectedThread || deleting) return;
    setDeleting(true);
    try {
      // Permanent hard delete of all messages + parent chat document
      await deleteChatThread(db, selectedThread.id);
      setConfirmDeleteOpen(false);
      setSelectedId(null);
      setMessages([]);
      setReplyingTo(null);
      toast({
        title: "Percakapan dihapus permanen",
        description: `Seluruh riwayat chat ${selectedThread.buyerName || "Pengguna"} telah dihapus bersih.`,
      });
    } catch {
      toast({
        title: "Gagal menghapus percakapan",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      style={iosVvStyle}
      className="fixed inset-0 w-full flex flex-col overflow-hidden bg-white dark:bg-[#0A0A0A]"
    >
      {/* Full-Screen Standalone Split Workspace */}
      <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Panel: Support Thread List */}
        <div
          className={cn(
            "lg:col-span-4 xl:col-span-3 lg:border-r border-slate-200 dark:border-neutral-800/80 flex flex-col min-h-0 bg-white dark:bg-[#0F0F0F]",
            selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {/* Compact Top Bar + Search & Filter Tabs */}
          <div className="p-3 border-b border-slate-100 dark:border-neutral-800/80 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link
                  href="/admin"
                  aria-label="Kembali ke Admin"
                  title="Kembali ke Dashboard Admin"
                  className="w-8 h-8 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-[#171717] flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:text-[#00AA5B] hover:border-[#00AA5B]/40 transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <div className="min-w-0">
                  <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                    Live Chat Support
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-tight truncate">
                    MarketPointID Official
                  </p>
                </div>
              </div>
              {stats.unreadThreads > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#00AA5B] text-white text-[10px] font-bold shrink-0 tabular-nums">
                  {stats.unreadThreads} baru
                </span>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, UID, atau pesan..."
                className="h-9 pl-8 text-xs rounded-xl bg-slate-50 dark:bg-[#171717] border-slate-200 dark:border-neutral-800"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 bg-slate-100/80 dark:bg-[#171717] p-1 rounded-xl">
              {[
                { id: "open" as const, label: "Aktif", count: stats.openCount },
                { id: "unread" as const, label: "Baru", count: stats.unreadThreads },
                { id: "closed" as const, label: "Tutup", count: stats.closedCount },
                { id: "all" as const, label: "Semua", count: threads.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={cn(
                    "h-7 rounded-lg text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1",
                    filterTab === tab.id
                      ? "bg-white dark:bg-[#242424] text-[#00AA5B] shadow-2xs"
                      : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      className={cn(
                        "text-[9.5px] font-bold px-1 rounded-full leading-tight tabular-nums",
                        filterTab === tab.id
                          ? "bg-[#00AA5B]/15 text-[#00AA5B]"
                          : "bg-slate-200/80 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400"
                      )}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Threads Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/70">
            {loadingThreads ? (
              <ThreadListSkeleton />
            ) : filteredThreads.length === 0 ? (
              <div className="py-14 px-5 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#1E1E1E] text-slate-400 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                  Tidak ada percakapan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
                  {filterTab === "closed"
                    ? "Belum ada sesi bantuan yang ditutup."
                    : filterTab === "unread"
                    ? "Semua pesan bantuan sudah dibaca."
                    : "Pesan dari Live Chat Bantuan pengguna akan langsung masuk di sini."}
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = t.id === selectedId;
                const unread = Number(t.unreadByShop) || 0;
                const isClosed = t.supportStatus === "CLOSED";
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer relative",
                      isSelected
                        ? "bg-[#00AA5B]/[0.08] dark:bg-[#00AA5B]/[0.14]"
                        : "hover:bg-slate-50 dark:hover:bg-neutral-800/50"
                    )}
                  >
                    {isSelected && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#00AA5B]" />
                    )}
                    <div className="relative shrink-0">
                      <Avatar className="w-10 h-10 rounded-full border border-slate-200 dark:border-neutral-700">
                        {t.buyerAvatar && (
                          <AvatarImage src={t.buyerAvatar} className="object-cover" />
                        )}
                        <AvatarFallback className="bg-[#00AA5B]/15 text-[#00AA5B] text-xs font-bold">
                          {(t.buyerName || "U").slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span
                        className={cn(
                          "absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#141414]",
                          isClosed ? "bg-slate-400" : "bg-[#00AA5B]"
                        )}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {t.buyerName || "Pengguna"}
                          </p>
                          {isClosed && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400 shrink-0">
                              Selesai
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 dark:text-neutral-500 shrink-0 tabular-nums">
                          {formatThreadTime(t.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={cn(
                            "text-[11.5px] truncate flex items-center gap-1",
                            isThreadBuyerTyping(t)
                              ? "text-[#00AA5B] font-medium italic"
                              : unread > 0
                              ? "font-semibold text-slate-800 dark:text-neutral-200"
                              : "text-slate-500 dark:text-neutral-400"
                          )}
                        >
                          {isThreadBuyerTyping(t) ? (
                            <span>sedang mengetik...</span>
                          ) : (
                            <>
                              {t.lastSenderRole === "SELLER" && t.lastMessage && (
                                <span className="shrink-0 font-medium text-slate-400 dark:text-neutral-500">
                                  Anda:
                                </span>
                              )}
                              <ChatPreviewSnippet text={t.lastMessage} fallback="Memulai percakapan" />
                            </>
                          )}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#00AA5B] text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: Active Chat Room */}
        <div
          className={cn(
            "lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-slate-50/50 dark:bg-[#0F0F0F]",
            !selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {!selectedThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center">
                <Headset className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Live Chat Support MarketPointID
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                  Pilih salah satu percakapan di sebelah kiri untuk membaca, membalas, atau menutup sesi bantuan pengguna secara real-time.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Chat Room Header */}
              <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-white dark:bg-[#141414] border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setSelectedId(null)}
                    aria-label="Kembali ke daftar"
                    className="lg:hidden h-8 w-8 rounded-xl shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Avatar className="w-9 h-9 rounded-full border border-slate-200 dark:border-neutral-700 shrink-0">
                    {selectedThread.buyerAvatar && (
                      <AvatarImage src={selectedThread.buyerAvatar} className="object-cover" />
                    )}
                    <AvatarFallback className="bg-[#00AA5B]/15 text-[#00AA5B] text-xs font-bold">
                      <UserIcon className="w-4 h-4" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                        {selectedThread.buyerName || "Pengguna"}
                      </p>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0",
                          isSelectedClosed
                            ? "bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300"
                            : "bg-[#00AA5B]/10 text-[#00AA5B]"
                        )}
                      >
                        {isSelectedClosed ? "Ditutup" : "Aktif"}
                      </span>
                    </div>
                    {isBuyerTyping ? (
                      <p className="text-[11px] text-[#00AA5B] font-medium truncate mt-0.5 animate-pulse">
                        sedang mengetik...
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate mt-0.5 font-mono">
                        UID: {selectedThread.buyerId}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isSelectedClosed ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updatingStatus}
                      onClick={handleReopenConversation}
                      className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold border-[#00AA5B]/40 text-[#00AA5B] hover:bg-[#00AA5B]/10 gap-1.5 cursor-pointer"
                    >
                      {updatingStatus ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Buka Kembali</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updatingStatus}
                      onClick={() => setConfirmCloseOpen(true)}
                      className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 hover:border-[#00AA5B] hover:text-[#00AA5B] gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Tutup</span>
                    </Button>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Opsi percakapan"
                        className="h-8 w-8 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48 rounded-xl">
                      <DropdownMenuItem onClick={handleMarkUnread} className="gap-2 text-xs cursor-pointer">
                        <MailOpen className="w-3.5 h-3.5" />
                        <span>Tandai Belum Dibaca</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleCopyUid} className="gap-2 text-xs cursor-pointer">
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin UID Pengguna</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="gap-2 text-xs text-red-600 focus:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Permanen</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 flex flex-col">
                {loadingMessages && messages.length === 0 ? (
                  <MessagesSkeleton />
                ) : (
                  messages.map((msg, idx) => {
                    const isAdminMsg = msg.senderRole === "SELLER";
                    const curDate = toDateObj(msg.createdAt);
                    const prevMsg = idx > 0 ? messages[idx - 1] : null;
                    const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
                    const prevDate = prevMsg ? toDateObj(prevMsg.createdAt) : null;
                    const nextDate = nextMsg ? toDateObj(nextMsg.createdAt) : null;

                    const isSameDay = (a: Date | null, b: Date | null) =>
                      Boolean(
                        a &&
                          b &&
                          a.getDate() === b.getDate() &&
                          a.getMonth() === b.getMonth() &&
                          a.getFullYear() === b.getFullYear()
                      );

                    const isSameMinute = (a: Date | null, b: Date | null) =>
                      Boolean(
                        isSameDay(a, b) &&
                          a!.getHours() === b!.getHours() &&
                          a!.getMinutes() === b!.getMinutes()
                      );

                    const showDateDivider = Boolean(curDate && !isSameDay(curDate, prevDate));
                    const sameAsPrev =
                      !showDateDivider &&
                      Boolean(
                        prevMsg &&
                          (prevMsg.senderRole === "SELLER") === isAdminMsg &&
                          isSameMinute(curDate, prevDate)
                      );
                    const sameAsNext = Boolean(
                      nextMsg &&
                        (nextMsg.senderRole === "SELLER") === isAdminMsg &&
                        isSameMinute(curDate, nextDate)
                    );

                    const bubbleRadius = isAdminMsg
                      ? sameAsPrev && sameAsNext
                        ? "rounded-2xl rounded-tr-md rounded-br-md"
                        : sameAsPrev
                        ? "rounded-2xl rounded-tr-md"
                        : "rounded-2xl rounded-br-md"
                      : sameAsPrev && sameAsNext
                      ? "rounded-2xl rounded-tl-md rounded-bl-md"
                      : sameAsPrev
                      ? "rounded-2xl rounded-tl-md"
                      : "rounded-2xl rounded-bl-md";

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateDivider && curDate && (
                          <div className="flex justify-center py-2">
                            <span className="px-3 py-1 rounded-full text-[10.5px] font-semibold bg-white dark:bg-[#1B1B1B] border border-slate-200/80 dark:border-neutral-800 text-slate-500 dark:text-neutral-400">
                              {formatDateSeparator(curDate)}
                            </span>
                          </div>
                        )}
                        <div
                          id={`admin-support-msg-${msg.id}`}
                          className={cn(
                            "group flex flex-col",
                            isAdminMsg ? "items-end" : "items-start",
                            idx > 0 && !showDateDivider && (sameAsPrev ? "mt-0.5" : "mt-2.5")
                          )}
                        >
                          <div
                            className={cn(
                              "flex items-center gap-1.5 max-w-[92%] sm:max-w-[78%]",
                              isAdminMsg ? "flex-row-reverse" : "flex-row"
                            )}
                          >
                            <div
                              className={cn(
                                "px-3.5 py-2 text-[13px] leading-relaxed break-words whitespace-pre-wrap shadow-2xs transition-all duration-300",
                                bubbleRadius,
                                highlightedMsgId === msg.id &&
                                  "ring-2 ring-[#00AA5B] ring-offset-2 ring-offset-white dark:ring-offset-[#0F0F0F]",
                                msg.isDeleted
                                  ? isAdminMsg
                                    ? "bg-[#00AA5B]/75 text-white/85 italic"
                                    : "bg-slate-100/80 dark:bg-[#181818] border border-slate-200/80 dark:border-neutral-800 text-slate-400 dark:text-neutral-500 italic"
                                  : isAdminMsg
                                  ? "bg-[#00AA5B] text-white"
                                  : "bg-white dark:bg-[#1B1B1B] border border-slate-200/80 dark:border-neutral-800 text-slate-800 dark:text-neutral-100"
                              )}
                            >
                              {msg.isDeleted ? (
                                <span className="inline-flex items-center gap-1.5 text-[12px]">
                                  <Ban className="w-3.5 h-3.5 shrink-0 opacity-80" />
                                  <span>Pesan dihapus</span>
                                </span>
                              ) : (
                                <>
                                  {msg.replyTo && (
                                    <button
                                      type="button"
                                      onClick={() => scrollToMessage(msg.replyTo!.messageId)}
                                      className={cn(
                                        "w-full text-left mb-1.5 pl-2.5 pr-2 py-1 rounded-lg border-l-2 text-[11px] transition-opacity hover:opacity-90 cursor-pointer",
                                        isAdminMsg
                                          ? "bg-white/15 border-white/70 text-white/95"
                                          : "bg-slate-100 dark:bg-neutral-800 border-[#00AA5B] text-slate-600 dark:text-neutral-300"
                                      )}
                                    >
                                      <p className="font-bold leading-tight truncate">
                                        {msg.replyTo.senderName}
                                      </p>
                                      <p className="line-clamp-1 opacity-90 mt-0.5 flex items-center">
                                        <ChatPreviewSnippet text={msg.replyTo.text} />
                                      </p>
                                    </button>
                                  )}
                                  <ChatRichMessage text={msg.text} isOutgoing={isAdminMsg} />
                                </>
                              )}
                            </div>

                            {!msg.isDeleted && (!isSelectedClosed || isAdminMsg) && (
                              <>
                                {/* Mobile: 3-dots Dropdown Menu */}
                                <div className="sm:hidden shrink-0">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label="Opsi pesan"
                                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 hover:bg-slate-200/70 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                                      >
                                        {deletingMsgId === msg.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AA5B]" />
                                        ) : (
                                          <MoreVertical className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                      align={isAdminMsg ? "end" : "start"}
                                      sideOffset={4}
                                      className="w-36 rounded-xl p-1"
                                    >
                                      {!isSelectedClosed && (
                                        <DropdownMenuItem
                                          onClick={() => {
                                            setReplyingTo({
                                              messageId: msg.id,
                                              senderName: isAdminMsg
                                                ? OFFICIAL_SUPPORT_SHOP_NAME
                                                : selectedThread.buyerName || "Pengguna",
                                              senderRole: msg.senderRole,
                                              text: msg.text,
                                            });
                                            inputRef.current?.focus();
                                          }}
                                          className="gap-2 text-xs rounded-lg cursor-pointer"
                                        >
                                          <Reply className="w-3.5 h-3.5 text-[#00AA5B]" />
                                          <span>Balas</span>
                                        </DropdownMenuItem>
                                      )}
                                      {isAdminMsg && (
                                        <DropdownMenuItem
                                          disabled={deletingMsgId === msg.id}
                                          onClick={() => handleDeleteMessage(msg.id)}
                                          className="gap-2 text-xs rounded-lg text-red-600 focus:text-red-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          <span>Hapus</span>
                                        </DropdownMenuItem>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>

                                {/* Desktop: Inline Hover Reply & Delete Actions */}
                                <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                  {!isSelectedClosed && (
                                    <button
                                      type="button"
                                      title="Balas pesan"
                                      aria-label="Balas pesan"
                                      onClick={() => {
                                        setReplyingTo({
                                          messageId: msg.id,
                                          senderName: isAdminMsg
                                            ? OFFICIAL_SUPPORT_SHOP_NAME
                                            : selectedThread.buyerName || "Pengguna",
                                          senderRole: msg.senderRole,
                                          text: msg.text,
                                        });
                                        inputRef.current?.focus();
                                      }}
                                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-[#00AA5B] hover:bg-slate-200/70 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                                    >
                                      <Reply className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {isAdminMsg && (
                                    <button
                                      type="button"
                                      title="Hapus pesan"
                                      aria-label="Hapus pesan"
                                      disabled={deletingMsgId === msg.id}
                                      onClick={() => handleDeleteMessage(msg.id)}
                                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                                    >
                                      {deletingMsgId === msg.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Trash2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {!sameAsNext && (
                            <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-400 dark:text-neutral-500">
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              {isAdminMsg &&
                                (msg.isRead ? (
                                  <CheckCheck className="w-3 h-3 text-[#00AA5B]" />
                                ) : (
                                  <Check className="w-3 h-3" />
                                ))}
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                {isBuyerTyping && (
                  <div className="flex items-start mt-2.5">
                    <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-white dark:bg-[#1B1B1B] border border-slate-200/80 dark:border-neutral-800 shadow-2xs inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Closed Banner or Quick Replies + Composer */}
              {isSelectedClosed ? (
                <div className="p-3.5 bg-white dark:bg-[#141414] border-t border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-neutral-300">
                    <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />
                    <span>Sesi bantuan ini sudah ditutup. Buka kembali untuk mengirim balasan.</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={updatingStatus}
                    onClick={handleReopenConversation}
                    className="h-8 px-3.5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-semibold gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Buka Kembali</span>
                  </Button>
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-[#141414] border-t border-slate-200 dark:border-neutral-800 space-y-2.5 shrink-0">
                  {replyingTo && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1B1B1B] border-l-2 border-[#00AA5B] border border-slate-200/80 dark:border-neutral-800">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#00AA5B] leading-tight">
                          Membalas {replyingTo.senderName}
                        </p>
                        <p className="text-[11.5px] text-slate-600 dark:text-neutral-300 truncate mt-0.5 flex items-center">
                          <ChatPreviewSnippet text={replyingTo.text} />
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Batal balas"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    {ADMIN_QUICK_REPLIES.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        disabled={sending}
                        onClick={() => handleSendReply(tpl)}
                        className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-[#1B1B1B] text-[11px] font-medium text-slate-600 dark:text-neutral-300 hover:border-[#00AA5B] hover:text-[#00AA5B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendReply();
                    }}
                    className="flex items-end gap-2"
                  >
                    <div className="hidden sm:block shrink-0">
                      <ChatEmojiPicker
                        align="start"
                        triggerClassName="h-10 w-10 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-[#1B1B1B]"
                        onSelectEmoji={(emoji) => {
                          const inputEl = inputRef.current;
                          if (inputEl) {
                            const start = inputEl.selectionStart ?? replyText.length;
                            const end = inputEl.selectionEnd ?? replyText.length;
                            const next = replyText.slice(0, start) + emoji + replyText.slice(end);
                            setReplyText(next);
                            requestAnimationFrame(() => {
                              inputEl.focus();
                              const pos = start + emoji.length;
                              inputEl.setSelectionRange(pos, pos);
                            });
                          } else {
                            setReplyText((prev) => prev + emoji);
                          }
                        }}
                      />
                    </div>
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={replyText}
                      onChange={(e) => {
                        setReplyText(e.target.value);
                        notifyAdminTyping(e.target.value);
                      }}
                      onKeyDown={handleComposerKeyDown}
                      placeholder="Tulis balasan sebagai MarketPointID Official..."
                      className="flex-1 min-h-[40px] max-h-[120px] resize-none overflow-y-auto rounded-xl bg-slate-50 dark:bg-[#1B1B1B] border border-slate-200 dark:border-neutral-800 px-3.5 py-2.5 text-sm leading-snug text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 outline-none focus:border-[#00AA5B] transition-colors"
                    />
                    <Button
                      type="submit"
                      disabled={!replyText.trim() || sending}
                      className="h-10 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-semibold gap-1.5 shrink-0 cursor-pointer"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Kirim</span>
                    </Button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Confirm Close Dialog */}
      <Dialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Tutup Sesi Bantuan?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Percakapan dengan <span className="font-semibold text-foreground">{selectedThread?.buyerName || "Pengguna"}</span> akan ditandai selesai dan tampilan chat di sisi pengguna akan di-clear seperti awal lagi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmCloseOpen(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={updatingStatus}
              onClick={handleCloseConversation}
              className="rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {updatingStatus ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>Ya, Tutup Sesi</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Permanent Delete Dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Hapus Permanen Percakapan?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Seluruh riwayat pesan dengan <span className="font-semibold text-foreground">{selectedThread?.buyerName || "Pengguna"}</span> akan dihapus permanen dari database dan mulai dari awal lagi. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleDeleteThread}
              className="rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>Hapus Permanen</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
