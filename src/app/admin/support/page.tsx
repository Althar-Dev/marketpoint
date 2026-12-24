"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Headset,
  Search,
  Send,
  Check,
  CheckCheck,
  ChevronLeft,
  MessageSquare,
  Trash2,
  Loader2,
  User as UserIcon,
} from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import {
  ChatMessage,
  ChatThread,
  deleteChatThread,
  markChatReadByShop,
  sendChatMessage,
  subscribeToChatMessages,
  subscribeToShopChats,
} from "@/lib/chat-service";
import {
  OFFICIAL_SUPPORT_SHOP_ID,
  OFFICIAL_SUPPORT_SHOP_LOGO,
  OFFICIAL_SUPPORT_SHOP_NAME,
  OFFICIAL_SUPPORT_SHOP_SLUG,
} from "@/components/mobile-official-chat-sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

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

export default function AdminSupportPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<"all" | "unread">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Subscribe to all live chat support threads
  useEffect(() => {
    if (!db) return;
    setLoadingThreads(true);
    const unsub = subscribeToShopChats(db, OFFICIAL_SUPPORT_SHOP_ID, (list) => {
      setThreads(list);
      setLoadingThreads(false);
    });
    return () => unsub();
  }, [db]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedId) || null,
    [threads, selectedId]
  );

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + (Number(t.unreadByShop) || 0), 0),
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  const handleSendReply = async (customText?: string) => {
    const text = (customText ?? replyText).trim();
    if (!text || !db || !user || !selectedThread || sending) return;

    setSending(true);
    if (!customText) setReplyText("");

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
      });
    } catch {
      if (!customText) setReplyText(text);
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

  const handleDeleteThread = async () => {
    if (!db || !selectedThread || deleting) return;
    setDeleting(true);
    try {
      await deleteChatThread(db, selectedThread.id, "SELLER");
      setSelectedId(null);
      toast({
        title: "Percakapan diarsipkan",
        description: `Chat dari ${selectedThread.buyerName || "Pengguna"} telah dihapus dari daftar.`,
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
    <div className="p-3 sm:p-5 h-[calc(100vh-4rem)] flex flex-col gap-3">
      {/* Main Split Container */}
      <div className="flex-1 min-h-0 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-xs">
        {/* Left Panel: Support Thread List */}
        <div
          className={cn(
            "lg:col-span-4 xl:col-span-3 border-r border-slate-200 dark:border-neutral-800 flex flex-col min-h-0",
            selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {/* List Header */}
          <div className="p-3.5 border-b border-slate-100 dark:border-neutral-800 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                  <Headset className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    Inbox Bantuan
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {threads.length} percakapan{totalUnread > 0 ? ` · ${totalUnread} belum dibaca` : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama user atau pesan..."
                className="h-9 pl-8 text-xs rounded-xl bg-slate-50 dark:bg-[#1B1B1B] border-slate-200 dark:border-neutral-800"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTab("all")}
                className={cn(
                  "flex-1 h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer",
                  filterTab === "all"
                    ? "bg-[#00AA5B] text-white"
                    : "bg-slate-100 dark:bg-[#1E1E1E] text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                Semua ({threads.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab("unread")}
                className={cn(
                  "flex-1 h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer",
                  filterTab === "unread"
                    ? "bg-[#00AA5B] text-white"
                    : "bg-slate-100 dark:bg-[#1E1E1E] text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                Belum Dibaca ({totalUnread})
              </button>
            </div>
          </div>

          {/* Threads Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/70">
            {loadingThreads ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#00AA5B]" />
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="py-14 px-5 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#1E1E1E] text-slate-400 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                  Belum ada pesan bantuan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Pesan dari tombol Live Chat Bantuan pengguna akan langsung muncul di sini.
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = t.id === selectedId;
                const unread = Number(t.unreadByShop) || 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer",
                      isSelected
                        ? "bg-[#00AA5B]/[0.08] dark:bg-[#00AA5B]/[0.14]"
                        : "hover:bg-slate-50 dark:hover:bg-neutral-800/50"
                    )}
                  >
                    <Avatar className="w-10 h-10 rounded-full border border-slate-200 dark:border-neutral-700 shrink-0">
                      {t.buyerAvatar && (
                        <AvatarImage src={t.buyerAvatar} className="object-cover" />
                      )}
                      <AvatarFallback className="bg-[#00AA5B]/15 text-[#00AA5B] text-xs font-bold">
                        {(t.buyerName || "U").slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {t.buyerName || "Pengguna"}
                        </p>
                        <span className="text-[10px] text-slate-400 dark:text-neutral-500 shrink-0">
                          {formatThreadTime(t.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                          {t.lastMessage || "Memulai percakapan"}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#00AA5B] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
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
            "lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-slate-50/40 dark:bg-[#101010]",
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
                  Pilih salah satu percakapan di sebelah kiri untuk membaca dan membalas pesan bantuan pengguna secara real-time.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Chat Room Header */}
              <div className="px-4 py-3 bg-white dark:bg-[#141414] border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setSelectedId(null)}
                    className="lg:hidden h-8 w-8 rounded-lg shrink-0"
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
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                      {selectedThread.buyerName || "Pengguna"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate mt-0.5 font-mono">
                      UID: {selectedThread.buyerId}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={deleting}
                  onClick={handleDeleteThread}
                  className="h-8 px-2.5 rounded-lg text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10 gap-1.5 shrink-0 cursor-pointer"
                >
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">Arsipkan</span>
                </Button>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {loadingMessages && messages.length === 0 ? (
                  <div className="py-12 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#00AA5B]" />
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isAdminMsg = msg.senderRole === "SELLER";
                    return (
                      <div
                        key={msg.id}
                        className={cn("flex flex-col", isAdminMsg ? "items-end" : "items-start")}
                      >
                        <div
                          className={cn(
                            "max-w-[78%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed break-words whitespace-pre-wrap shadow-2xs",
                            isAdminMsg
                              ? "bg-[#00AA5B] text-white rounded-br-md"
                              : "bg-white dark:bg-[#1B1B1B] border border-slate-200/80 dark:border-neutral-800 text-slate-800 dark:text-neutral-100 rounded-bl-md"
                          )}
                        >
                          {msg.text}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 px-1 text-[10px] text-slate-400 dark:text-neutral-500">
                          <span>{formatMessageTime(msg.createdAt)}</span>
                          {isAdminMsg &&
                            (msg.isRead ? (
                              <CheckCheck className="w-3 h-3 text-[#00AA5B]" />
                            ) : (
                              <Check className="w-3 h-3" />
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Replies + Composer */}
              <div className="p-3 bg-white dark:bg-[#141414] border-t border-slate-200 dark:border-neutral-800 space-y-2.5 shrink-0">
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
                  className="flex items-center gap-2"
                >
                  <Input
                    ref={inputRef}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Tulis balasan sebagai MarketPointID Official..."
                    className="h-10 rounded-xl bg-slate-50 dark:bg-[#1B1B1B] border-slate-200 dark:border-neutral-800 text-sm"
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
