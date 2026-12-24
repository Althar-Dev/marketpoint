"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Timestamp, doc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import {
  X,
  Send,
  Check,
  CheckCheck,
  Maximize2,
  Minimize2,
  LogIn,
  HelpCircle,
  Loader2,
  Reply,
  Trash2,
  MoreVertical,
  Ban,
} from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import {
  ChatMessage,
  ChatReplyPreview,
  softDeleteChatMessage,
  setChatTypingStatus,
  getChatId,
  markChatReadByBuyer,
  sendChatMessage,
  subscribeToChatMessages,
} from "@/lib/chat-service";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ChatRichMessage, ChatPreviewSnippet } from "@/components/chat-rich-message";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export const OFFICIAL_SUPPORT_SHOP_ID = "marketpoint_support";
export const OFFICIAL_SUPPORT_SHOP_SLUG = "marketpoint-support";
export const OFFICIAL_SUPPORT_SHOP_NAME = "MarketPointID Official";
export const OFFICIAL_SUPPORT_SHOP_LOGO = "/assets/img/icon.png";
export const SUPPORT_AUTO_CLOSE_MS = 24 * 60 * 60 * 1000; // 24 jam

const QUICK_HELP_CHIPS = [
  "Kendala pembayaran",
  "Cek status pesanan",
  "Garansi & refund",
  "Cara belanja",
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

function formatMsgTime(ts: any): string {
  const d = toDateObj(ts);
  if (!d) return "";
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

interface MobileOfficialChatSheetProps {
  open: boolean;
  onClose: () => void;
  buyerName: string;
  buyerAvatar?: string;
}

export function MobileOfficialChatSheet({
  open,
  onClose,
  buyerName,
  buyerAvatar,
}: MobileOfficialChatSheetProps) {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [isExpanded, setIsExpanded] = useState(false);
  const [vvMetrics, setVvMetrics] = useState<{ height: number; offsetTop: number; keyboardOffset: number } | null>(null);
  const [supportStatus, setSupportStatus] = useState<"OPEN" | "CLOSED">("OPEN");
  const [buyerClearedAt, setBuyerClearedAt] = useState<any>(null);
  const [adminTypingAt, setAdminTypingAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputText, setInputText] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatReplyPreview | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastTypingSentRef = useRef<number>(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAdminTyping = Boolean(
    open && supportStatus !== "CLOSED" && adminTypingAt && nowTick - adminTypingAt < 6500
  );

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNowTick(Date.now()), 2000);
    return () => clearInterval(id);
  }, [open]);

  const notifyBuyerTyping = (textVal: string) => {
    if (!db || !user?.uid) return;
    const chatId = getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid);
    if (!textVal.trim()) {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      lastTypingSentRef.current = 0;
      setChatTypingStatus(db, chatId, "BUYER", false);
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentRef.current > 2500) {
      lastTypingSentRef.current = now;
      setChatTypingStatus(db, chatId, "BUYER", true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      lastTypingSentRef.current = 0;
      setChatTypingStatus(db, chatId, "BUYER", false);
    }, 3000);
  };

  // Auto-resize multiline composer textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [inputText]);

  // Reset fullscreen & reply state when closed, and flag open state for compact mobile toasts
  useEffect(() => {
    if (open) {
      document.body.setAttribute("data-support-chat-open", "true");
    } else {
      document.body.removeAttribute("data-support-chat-open");
      setIsExpanded(false);
      setReplyingTo(null);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      lastTypingSentRef.current = 0;
      if (db && user?.uid) {
        setChatTypingStatus(db, getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid), "BUYER", false);
      }
    }
    return () => {
      document.body.removeAttribute("data-support-chat-open");
    };
  }, [open, db, user?.uid]);

  // Listen to parent chat thread metadata (supportStatus & buyerClearedAt)
  useEffect(() => {
    if (!open || !user?.uid || !db) return;

    setMetaLoaded(false);
    const chatId = getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid);
    const unsub = onSnapshot(
      doc(db, "chats", chatId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          const rawStatus = data.supportStatus === "CLOSED" ? "CLOSED" : "OPEN";

          // Auto-close support session if last activity is older than 24 hours
          const lastActDate = toDateObj(data.lastMessageAt || data.updatedAt || data.sessionStartedAt);
          const isExpired24h =
            rawStatus !== "CLOSED" &&
            Boolean(lastActDate && Date.now() - lastActDate.getTime() >= SUPPORT_AUTO_CLOSE_MS);

          if (isExpired24h) {
            const clearedNow = Timestamp.now();
            setSupportStatus("CLOSED");
            setBuyerClearedAt(clearedNow);
            setAdminTypingAt(null);
            setReplyingTo(null);
            updateDoc(doc(db, "chats", chatId), {
              supportStatus: "CLOSED",
              closedAt: serverTimestamp(),
              buyerClearedAt: clearedNow,
              closedBy: "AUTO_24H",
              unreadByShop: 0,
              unreadByBuyer: 0,
            }).catch(() => {});
          } else {
            setSupportStatus(rawStatus);
            setBuyerClearedAt(data.buyerClearedAt || data.closedAt || null);
            setAdminTypingAt(typeof data.typingByShopAt === "number" ? data.typingByShopAt : null);
            if (rawStatus === "CLOSED") {
              setReplyingTo(null);
            }
          }
        } else {
          setSupportStatus("OPEN");
          setBuyerClearedAt(null);
          setAdminTypingAt(null);
        }
        setMetaLoaded(true);
      },
      () => {
        setMetaLoaded(true);
      }
    );

    return () => unsub();
  }, [open, user?.uid, db]);

  // Subscribe to real-time messages after buyerClearedAt (clears automatically when admin closes session)
  useEffect(() => {
    if (!open || !user?.uid || !db || !metaLoaded) return;

    if (supportStatus === "CLOSED") {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    setLoadingMessages(true);
    const chatId = getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid);
    const unsub = subscribeToChatMessages(
      db,
      chatId,
      (list) => {
        setMessages(list);
        setLoadingMessages(false);
        markChatReadByBuyer(db, chatId).catch(() => {});
      },
      () => {
        setLoadingMessages(false);
      },
      buyerClearedAt
    );

    return () => unsub();
  }, [open, user?.uid, db, metaLoaded, supportStatus, buyerClearedAt]);

  // Track mobile virtual keyboard via visualViewport ONLY when the browser
  // does not shrink layout viewport (i.e. iOS Safari where innerHeight - vv.height > 50).
  // On Android Chrome, fixed inset-0 / bottom-0 already adapts natively with zero gap.
  useEffect(() => {
    if (!open || typeof window === "undefined") {
      setVvMetrics(null);
      return;
    }

    const vv = window.visualViewport;
    if (!vv) return;

    const updateViewport = () => {
      const keyboardOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const hasLayoutMismatch = Math.abs(window.innerHeight - vv.height) > 50;
      if (!hasLayoutMismatch) {
        setVvMetrics(null);
        return;
      }
      setVvMetrics({
        height: Math.round(vv.height),
        offsetTop: Math.round(vv.offsetTop),
        keyboardOffset,
      });
    };

    updateViewport();
    vv.addEventListener("resize", updateViewport);
    vv.addEventListener("scroll", updateViewport);
    return () => {
      vv.removeEventListener("resize", updateViewport);
      vv.removeEventListener("scroll", updateViewport);
    };
  }, [open]);

  // Auto-scroll to latest message or typing bubble
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open, isExpanded, isAdminTyping, vvMetrics?.height]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? inputText).trim();
    if (!text || !user?.uid || !db || sending) return;

    const isFirstMessageInSession = supportStatus === "CLOSED" || messages.length === 0;
    const currentReply = replyingTo;
    setSending(true);
    if (!customText) setInputText("");
    setReplyingTo(null);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    lastTypingSentRef.current = 0;

    try {
      const displayBuyerName = buyerName || user.displayName || user.email || "Pembeli";
      await sendChatMessage(db, {
        shopId: OFFICIAL_SUPPORT_SHOP_ID,
        shopSlug: OFFICIAL_SUPPORT_SHOP_SLUG,
        shopName: OFFICIAL_SUPPORT_SHOP_NAME,
        shopLogo: OFFICIAL_SUPPORT_SHOP_LOGO,
        buyerId: user.uid,
        buyerName: displayBuyerName,
        buyerAvatar: buyerAvatar || "",
        senderId: user.uid,
        senderRole: "BUYER",
        senderName: displayBuyerName,
        senderAvatar: buyerAvatar || "",
        text,
        replyTo: currentReply,
      });

      const chatId = getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid);
      await updateDoc(doc(db, "chats", chatId), {
        supportStatus: "OPEN",
        ...(isFirstMessageInSession ? { sessionStartedAt: serverTimestamp() } : {}),
      }).catch(() => {});

      // Notify Admin WhatsApp on first message of a fresh/reopened (24h) support session
      if (isFirstMessageInSession) {
        fetch("/api/wa-bot/support-alert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            buyerName: displayBuyerName,
            buyerEmail: user.email || "",
            buyerId: user.uid,
            message: text,
            chatId,
          }),
        }).catch(() => {});
      }
    } catch {
      if (!customText) setInputText(text);
      setReplyingTo(currentReply);
      toast({
        title: "Gagal mengirim pesan",
        description: "Periksa koneksi internet Anda lalu coba lagi.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const scrollToMessage = (messageId: string) => {
    if (!messageId) return;
    const el = document.getElementById(`mobile-support-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(messageId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1600);
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!user?.uid || !db || deletingMsgId) return;
    setDeletingMsgId(msgId);
    try {
      const chatId = getChatId(OFFICIAL_SUPPORT_SHOP_ID, user.uid);
      await softDeleteChatMessage(db, chatId, msgId);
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

  const isLoadingView = (!metaLoaded || loadingMessages) && messages.length === 0;

  const sheetStyle: React.CSSProperties | undefined =
    open && vvMetrics
      ? isExpanded
        ? {
            top: `${vvMetrics.offsetTop}px`,
            height: `${vvMetrics.height}px`,
            maxHeight: `${vvMetrics.height}px`,
            bottom: "auto",
          }
        : {
            bottom: `${vvMetrics.keyboardOffset}px`,
            maxHeight: `${Math.max(220, Math.min(vvMetrics.height - 16, Math.round(window.innerHeight * 0.82)))}px`,
          }
      : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Chat MarketPointID Official"
      aria-hidden={!open}
      style={sheetStyle}
      className={cn(
        "lg:hidden fixed inset-x-0 bottom-0 z-[46] bg-white dark:bg-[#141414] shadow-[0_-12px_40px_rgba(15,23,42,0.2)] transition-transform duration-300 ease-out will-change-transform flex flex-col",
        isExpanded
          ? "top-0 rounded-none border-t-0"
          : "max-h-[82dvh] rounded-t-3xl border-t border-slate-200/80 dark:border-neutral-800",
        open ? "translate-y-0 pointer-events-auto" : "translate-y-full pointer-events-none"
      )}
    >
      {/* Top Grab Handle (hidden when fullscreen) */}
      {!isExpanded && (
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-1 rounded-full bg-slate-200 dark:bg-neutral-700 cursor-pointer"
          />
        </div>
      )}

      {/* Sheet Header */}
      <div
        className={cn(
          "px-4 pb-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-neutral-800/80 shrink-0",
          isExpanded ? "pt-[calc(0.875rem+env(safe-area-inset-top))]" : "pt-1.5"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-10 h-10 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/img/icon.png"
              alt="MarketPointID Official"
              title="MarketPointID Official"
              className="w-10 h-10 rounded-full object-cover"
            />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#00AA5B] ring-2 ring-white dark:ring-[#141414]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h3 className="text-[14.5px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                MarketPointID Official
              </h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/badge/officials.png"
                alt="Official"
                title="Official Store MarketPointID"
                className="w-4 h-4 object-contain shrink-0"
              />
            </div>
            <p className="text-[11px] text-[#00AA5B] font-medium leading-tight mt-0.5 truncate">
              {isAdminTyping ? (
                <span className="animate-pulse">sedang mengetik...</span>
              ) : (
                "Live Chat · Siap membantu Anda"
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? "Perkecil tampilan" : "Perbesar tampilan"}
            title={isExpanded ? "Perkecil" : "Perbesar"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup live chat"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3">
        {/* Official Welcome Card */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#1B1B1B] border border-slate-200/70 dark:border-neutral-800 p-3.5 text-[12.5px] text-slate-700 dark:text-neutral-200 leading-relaxed">
          Halo! Tim <span className="font-semibold text-slate-900 dark:text-white">MarketPointID Official</span> siap membantu kendala pembayaran, status pesanan, garansi produk, maupun pertanyaan lainnya.
        </div>

        {!user ? (
          <div className="pt-2 space-y-2.5 text-center">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Masuk ke akun Anda untuk memulai percakapan langsung dengan tim kami.
            </p>
            <div className="flex items-center justify-center gap-2">
              <Link
                href="/login"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk Sekarang</span>
              </Link>
              <Link
                href="/support"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#1A1A1A] text-slate-700 dark:text-neutral-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-neutral-800 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Pusat Bantuan</span>
              </Link>
            </div>
          </div>
        ) : isLoadingView ? (
          <div className="space-y-2.5 pt-1">
            <Skeleton className="h-3.5 w-20 rounded-md" />
            <div className="flex flex-wrap gap-1.5">
              <Skeleton className="h-8 w-36 rounded-full" />
              <Skeleton className="h-8 w-32 rounded-full" />
              <Skeleton className="h-8 w-28 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
              Topik cepat
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_HELP_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(chip)}
                  className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#1A1A1A] text-[12px] font-medium text-slate-700 dark:text-neutral-200 hover:border-[#00AA5B] hover:text-[#00AA5B] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col">
            {messages.map((msg, idx) => {
              const isMe = msg.senderRole === "BUYER" || msg.senderId === user.uid;
              const curDate = toDateObj(msg.createdAt);
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
              const prevDate = prevMsg ? toDateObj(prevMsg.createdAt) : null;
              const nextDate = nextMsg ? toDateObj(nextMsg.createdAt) : null;

              const isSameMinute = (a: Date | null, b: Date | null) =>
                Boolean(
                  a &&
                    b &&
                    a.getFullYear() === b.getFullYear() &&
                    a.getMonth() === b.getMonth() &&
                    a.getDate() === b.getDate() &&
                    a.getHours() === b.getHours() &&
                    a.getMinutes() === b.getMinutes()
                );

              const prevIsMe = prevMsg
                ? prevMsg.senderRole === "BUYER" || prevMsg.senderId === user.uid
                : false;
              const nextIsMe = nextMsg
                ? nextMsg.senderRole === "BUYER" || nextMsg.senderId === user.uid
                : false;

              const sameAsPrev = Boolean(prevMsg && prevIsMe === isMe && isSameMinute(curDate, prevDate));
              const sameAsNext = Boolean(nextMsg && nextIsMe === isMe && isSameMinute(curDate, nextDate));

              const bubbleRadius = isMe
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
                <div
                  key={msg.id}
                  id={`mobile-support-msg-${msg.id}`}
                  className={cn(
                    "flex flex-col",
                    isMe ? "items-end" : "items-start",
                    idx > 0 && (sameAsPrev ? "mt-0.5" : "mt-2.5")
                  )}
                >
                  <div
                    className={cn(
                      "flex items-center gap-1 max-w-[92%]",
                      isMe ? "flex-row-reverse" : "flex-row"
                    )}
                  >
                    <div
                      className={cn(
                        "px-3.5 py-2 text-[13px] leading-relaxed break-words whitespace-pre-wrap transition-all duration-300",
                        bubbleRadius,
                        highlightedMsgId === msg.id &&
                          "ring-2 ring-[#00AA5B] ring-offset-2 ring-offset-white dark:ring-offset-[#141414]",
                        msg.isDeleted
                          ? isMe
                            ? "bg-[#00AA5B]/75 text-white/85 italic"
                            : "bg-slate-100/80 dark:bg-[#1A1A1A] text-slate-400 dark:text-neutral-500 italic"
                          : isMe
                          ? "bg-[#00AA5B] text-white"
                          : "bg-slate-100 dark:bg-[#1F1F1F] text-slate-800 dark:text-neutral-100"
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
                                isMe
                                  ? "bg-white/15 border-white/70 text-white/95"
                                  : "bg-white/80 dark:bg-neutral-800 border-[#00AA5B] text-slate-600 dark:text-neutral-300"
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
                          <ChatRichMessage text={msg.text} isOutgoing={isMe} />
                        </>
                      )}
                    </div>

                    {/* Mobile 3-dots Action Menu */}
                    {!msg.isDeleted && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Opsi pesan"
                            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer"
                          >
                            {deletingMsgId === msg.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AA5B]" />
                            ) : (
                              <MoreVertical className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align={isMe ? "end" : "start"}
                          sideOffset={4}
                          className="z-[60] w-36 rounded-xl p-1"
                        >
                          <DropdownMenuItem
                            onClick={() => {
                              setReplyingTo({
                                messageId: msg.id,
                                senderName: isMe ? "Anda" : OFFICIAL_SUPPORT_SHOP_NAME,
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
                          {isMe && (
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
                    )}
                  </div>

                  {!sameAsNext && (
                    <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-400 dark:text-neutral-500">
                      <span>{formatMsgTime(msg.createdAt)}</span>
                      {isMe &&
                        (msg.isRead ? (
                          <CheckCheck className="w-3 h-3 text-[#00AA5B]" />
                        ) : (
                          <Check className="w-3 h-3" />
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
            {isAdminTyping && (
              <div className="flex items-start mt-2.5">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-slate-100 dark:bg-[#1F1F1F] inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-neutral-400 animate-bounce" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      {user && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="px-4 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-neutral-800/80 bg-white dark:bg-[#141414] space-y-2 shrink-0"
        >
          {replyingTo && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1B1B1B] border-l-2 border-[#00AA5B] border border-slate-200/80 dark:border-neutral-800">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold text-[#00AA5B] leading-tight">
                  Membalas {replyingTo.senderName}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-neutral-300 truncate mt-0.5 flex items-center">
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

          <div className="flex items-end gap-2 rounded-2xl bg-slate-100 dark:bg-[#1E1E1E] border border-slate-200/80 dark:border-neutral-700/80 pl-4 pr-1.5 py-1.5 focus-within:border-[#00AA5B] transition-colors">
            <textarea
              ref={inputRef}
              rows={1}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                notifyBuyerTyping(e.target.value);
              }}
              placeholder="Tulis pesan ke MarketPointID..."
              className="flex-1 min-h-[32px] max-h-[108px] resize-none overflow-y-auto bg-transparent py-1.5 text-[13px] leading-snug text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 outline-none"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || sending}
              aria-label="Kirim pesan"
              className="w-8 h-8 rounded-full bg-[#00AA5B] hover:bg-[#00944F] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
