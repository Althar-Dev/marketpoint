"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
} from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import {
  ChatMessage,
  getChatId,
  markChatReadByBuyer,
  sendChatMessage,
  subscribeToChatMessages,
} from "@/lib/chat-service";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export const OFFICIAL_SUPPORT_SHOP_ID = "marketpoint_support";
export const OFFICIAL_SUPPORT_SHOP_SLUG = "marketpoint-support";
export const OFFICIAL_SUPPORT_SHOP_NAME = "MarketPointID Official";
export const OFFICIAL_SUPPORT_SHOP_LOGO = "/assets/img/icon.png";

const QUICK_HELP_CHIPS = [
  "Kendala pembayaran",
  "Cek status pesanan",
  "Garansi & refund",
  "Cara belanja",
];

function formatMsgTime(ts: any): string {
  if (!ts) return "";
  const d = ts?.toDate
    ? ts.toDate()
    : ts?.seconds
    ? new Date(ts.seconds * 1000)
    : new Date(ts);
  if (isNaN(d.getTime())) return "";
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
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset fullscreen state when closed
  useEffect(() => {
    if (!open) {
      setIsExpanded(false);
    }
  }, [open]);

  // Subscribe to real-time support messages with MarketPointID Official Admin
  useEffect(() => {
    if (!open || !user?.uid || !db) return;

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
      }
    );

    return () => unsub();
  }, [open, user?.uid, db]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open, isExpanded]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? inputText).trim();
    if (!text || !user?.uid || !db || sending) return;

    setSending(true);
    if (!customText) setInputText("");

    try {
      await sendChatMessage(db, {
        shopId: OFFICIAL_SUPPORT_SHOP_ID,
        shopSlug: OFFICIAL_SUPPORT_SHOP_SLUG,
        shopName: OFFICIAL_SUPPORT_SHOP_NAME,
        shopLogo: OFFICIAL_SUPPORT_SHOP_LOGO,
        buyerId: user.uid,
        buyerName: buyerName || user.displayName || user.email || "Pembeli",
        buyerAvatar: buyerAvatar || "",
        senderId: user.uid,
        senderRole: "BUYER",
        senderName: buyerName || user.displayName || user.email || "Pembeli",
        senderAvatar: buyerAvatar || "",
        text,
      });
    } catch {
      if (!customText) setInputText(text);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Chat MarketPointID Official"
      aria-hidden={!open}
      className={cn(
        "lg:hidden fixed inset-x-0 bottom-0 z-[46] bg-white dark:bg-[#141414] shadow-[0_-12px_40px_rgba(15,23,42,0.2)] transition-all duration-300 ease-out will-change-transform flex flex-col",
        isExpanded
          ? "top-0 h-[100dvh] max-h-[100dvh] rounded-none border-t-0"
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
                className="w-4 h-4 object-contain shrink-0"
              />
            </div>
            <p className="text-[11px] text-[#00AA5B] font-medium leading-tight mt-0.5 truncate">
              Live Chat · Siap membantu Anda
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
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3 min-h-[260px]">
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
        ) : loadingMessages && messages.length === 0 ? (
          <div className="py-8 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-[#00AA5B]" />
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
          <div className="space-y-2.5">
            {messages.map((msg) => {
              const isMe = msg.senderRole === "BUYER" || msg.senderId === user.uid;
              return (
                <div
                  key={msg.id}
                  className={cn("flex flex-col", isMe ? "items-end" : "items-start")}
                >
                  <div
                    className={cn(
                      "max-w-[82%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed break-words whitespace-pre-wrap",
                      isMe
                        ? "bg-[#00AA5B] text-white rounded-br-md"
                        : "bg-slate-100 dark:bg-[#1F1F1F] text-slate-800 dark:text-neutral-100 rounded-bl-md"
                    )}
                  >
                    {msg.text}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 px-1 text-[10px] text-slate-400 dark:text-neutral-500">
                    <span>{formatMsgTime(msg.createdAt)}</span>
                    {isMe &&
                      (msg.isRead ? (
                        <CheckCheck className="w-3 h-3 text-[#00AA5B]" />
                      ) : (
                        <Check className="w-3 h-3" />
                      ))}
                  </div>
                </div>
              );
            })}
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
          className="px-4 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-neutral-800/80 bg-white dark:bg-[#141414] shrink-0"
        >
          <div className="flex items-center gap-2 rounded-full bg-slate-100 dark:bg-[#1E1E1E] border border-slate-200/80 dark:border-neutral-700/80 pl-4 pr-1.5 py-1.5 focus-within:border-[#00AA5B] transition-colors">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tulis pesan ke MarketPointID..."
              className="flex-1 bg-transparent text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 outline-none"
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
