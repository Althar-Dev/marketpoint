"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ShoppingCart, MessageCircleMore, Store, ArrowRight, Trash2 } from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import { collection, query, where, limit, onSnapshot } from "firebase/firestore";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCart } from "@/lib/cart";
import { useCurrency } from "@/lib/locale-currency";
import { ChatPreviewSnippet } from "@/components/chat-rich-message";
import { cn } from "@/lib/utils";

function useHoverMenu(enabled: boolean, onOpenChangeExternal?: (open: boolean) => void) {
  const [open, setOpenState] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChangeExternal?.(next);
  };

  const onMouseEnter = () => {
    if (!enabled) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setOpen(true);
  };

  const onMouseLeave = () => {
    if (!enabled) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      onOpenChangeExternal?.(false);
    };
  }, []);

  return { open, setOpen, onMouseEnter, onMouseLeave };
}

export function HeaderCartMenu({
  openOnHover = true,
  className,
  onOpenChangeExternal,
}: {
  openOnHover?: boolean;
  className?: string;
  onOpenChangeExternal?: (open: boolean) => void;
}) {
  const { open, setOpen, onMouseEnter, onMouseLeave } = useHoverMenu(openOnHover, onOpenChangeExternal);
  const { items, itemCount, cartSubtotal, removeItem } = useCart();
  const { formatPrice } = useCurrency();

  const previewItems = items.slice(0, 5);

  return (
    <div onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} className="inline-flex">
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            asChild
            size="icon"
            variant="ghost"
            className={cn(
              "relative rounded-xl h-10 w-10 text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-800 transition-all duration-150 hover:scale-105 active:scale-95 [&_svg]:size-5",
              open && "bg-slate-100 text-slate-900 dark:bg-neutral-800 dark:text-white",
              className
            )}
          >
            <Link href="/cart" aria-label="Keranjang">
              <ShoppingCart className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF385C] text-white text-[10px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A] tabular-nums">
                  {itemCount > 99 ? "99+" : itemCount}
                </span>
              )}
            </Link>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="center"
          collisionPadding={12}
          sideOffset={11}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          className="header-dropdown-roll w-[330px] sm:w-[360px] rounded-t-none rounded-b-2xl border border-t-0 border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-0 shadow-[0_14px_38px_rgba(15,23,42,0.14)] overflow-hidden origin-top"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-neutral-800 bg-slate-50/70 dark:bg-[#101010]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Keranjang
              </span>
              {itemCount > 0 && (
                <span className="text-[10.5px] font-bold text-[#00AA5B] bg-[#00AA5B]/10 px-1.5 py-0.5 rounded-md tabular-nums">
                  {itemCount} item
                </span>
              )}
            </div>
            <Link
              href="/cart"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00AA5B] hover:text-[#00944F] transition-colors"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {items.length === 0 ? (
            <div className="py-9 px-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-neutral-800 text-slate-400 dark:text-neutral-500 flex items-center justify-center mx-auto">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                  Keranjang belanja kosong
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
                  Temukan produk digital terbaik, software original, dan promo menarik di MarketPointID.
                </p>
              </div>
              <div className="pt-1">
                <Button
                  asChild
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="h-8 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold"
                >
                  <Link href="/deals">Mulai Belanja</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/80">
                {previewItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-neutral-800/50 transition-colors"
                  >
                    <Link
                      href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.productId}`}
                      onClick={() => setOpen(false)}
                      className="relative w-11 h-11 rounded-lg overflow-hidden bg-slate-100 dark:bg-neutral-800 border border-slate-200/70 dark:border-neutral-700 shrink-0"
                    >
                      <Image
                        src={item.imageUrl || "/assets/img/icon.png"}
                        alt={item.title}
                        fill
                        className="object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.productId}`}
                        onClick={() => setOpen(false)}
                        className="text-xs font-semibold text-slate-900 dark:text-white hover:text-[#00AA5B] transition-colors line-clamp-1 block"
                      >
                        {item.title}
                      </Link>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate mt-0.5 tabular-nums notranslate">
                        {item.quantity} ×{" "}
                        <span className="font-bold text-slate-800 dark:text-neutral-100">
                          {formatPrice(item.price)}
                        </span>
                        {item.variantName ? ` · ${item.variantName}` : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeItem(item.key);
                      }}
                      title="Hapus"
                      aria-label={`Hapus ${item.title}`}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {items.length > 5 && (
                <div className="px-4 py-1.5 text-center text-[10.5px] font-medium text-slate-500 dark:text-neutral-400 border-t border-slate-100 dark:border-neutral-800/80 bg-slate-50/40 dark:bg-[#101010]">
                  +{items.length - 5} produk lainnya di keranjang
                </div>
              )}

              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-neutral-400 leading-none">
                    Subtotal
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate mt-0.5 notranslate">
                    {formatPrice(cartSubtotal)}
                  </p>
                </div>
                <Button
                  asChild
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold shrink-0"
                >
                  <Link href="/cart">Lihat Keranjang</Link>
                </Button>
              </div>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

interface ChatPreviewItem {
  id: string;
  shopName: string;
  shopLogo?: string;
  lastMessage: string;
  lastSenderRole?: "BUYER" | "SELLER";
  unread: boolean;
}

export function HeaderChatMenu({
  openOnHover = true,
  className,
  onOpenChangeExternal,
}: {
  openOnHover?: boolean;
  className?: string;
  onOpenChangeExternal?: (open: boolean) => void;
}) {
  const { user } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const { open, setOpen, onMouseEnter, onMouseLeave } = useHoverMenu(openOnHover, onOpenChangeExternal);
  const [chats, setChats] = useState<ChatPreviewItem[]>([]);

  useEffect(() => {
    if (!user?.uid || !db) {
      setChats([]);
      return;
    }

    const q = query(
      collection(db, "chats"),
      where("buyerId", "==", user.uid),
      limit(8)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const raw = snap.docs
          .map((d) => {
            const data = d.data();
            if (data.hiddenByBuyer) return null;
            const updatedMs =
              typeof data.updatedAt?.toMillis === "function"
                ? data.updatedAt.toMillis()
                : typeof data.lastMessageAt?.toMillis === "function"
                ? data.lastMessageAt.toMillis()
                : 0;
            return {
              id: d.id,
              shopKey: String(data.shopSlug || data.shopId || d.id).trim().toLowerCase(),
              shopName: data.shopName || data.sellerName || "Penjual",
              shopLogo: data.shopLogo || data.shopLogoUrl || "",
              lastMessage: data.lastMessage || "Klik untuk melihat percakapan",
              lastSenderRole: data.lastSenderRole,
              unread: Number(data.unreadByBuyer || data.unreadBuyerCount || 0) > 0,
              _updatedMs: updatedMs,
            };
          })
          .filter(Boolean) as Array<ChatPreviewItem & { shopKey: string; _updatedMs: number }>;

        raw.sort((a, b) => b._updatedMs - a._updatedMs);

        const seen = new Set<string>();
        const items: ChatPreviewItem[] = [];
        for (const item of raw) {
          if (seen.has(item.shopKey)) continue;
          seen.add(item.shopKey);
          items.push({
            id: item.id,
            shopName: item.shopName,
            shopLogo: item.shopLogo,
            lastMessage: item.lastMessage,
            lastSenderRole: item.lastSenderRole,
            unread: item.unread,
          });
        }
        setChats(items);
      },
      () => {}
    );

    return () => unsub();
  }, [user?.uid, db]);

  const unreadCount = chats.filter((c) => c.unread).length;

  return (
    <div onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} className="inline-flex">
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            asChild
            size="icon"
            variant="ghost"
            className={cn(
              "relative rounded-xl h-10 w-10 text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-800 transition-all duration-150 hover:scale-105 active:scale-95 [&_svg]:size-5",
              open && "bg-slate-100 text-slate-900 dark:bg-neutral-800 dark:text-white",
              className
            )}
          >
            <Link href="/chat" aria-label="Chat">
              <MessageCircleMore className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#00AA5B] text-white text-[10px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A] tabular-nums">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="center"
          collisionPadding={12}
          sideOffset={11}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          className="header-dropdown-roll w-[330px] sm:w-[360px] rounded-t-none rounded-b-2xl border border-t-0 border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-0 shadow-[0_14px_38px_rgba(15,23,42,0.14)] overflow-hidden origin-top"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-neutral-800 bg-slate-50/70 dark:bg-[#101010]">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Pesan &amp; Chat
            </span>
            <Link
              href="/chat"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00AA5B] hover:text-[#00944F] transition-colors"
            >
              <span>Buka Chat</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/80">
            {chats.length === 0 ? (
              <div className="py-9 px-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-neutral-800 text-slate-400 dark:text-neutral-500 flex items-center justify-center mx-auto">
                  <MessageCircleMore className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                  Belum ada percakapan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
                  Chat dengan penjual untuk menanyakan detail produk atau status pesanan Anda.
                </p>
              </div>
            ) : (
              chats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push(`/chat?chatId=${encodeURIComponent(chat.id)}`);
                  }}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <Avatar className="h-9 w-9 rounded-xl border border-slate-200 dark:border-neutral-700 shrink-0">
                    {chat.shopLogo && <AvatarImage src={chat.shopLogo} className="object-cover" />}
                    <AvatarFallback className="rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                      <Store className="w-4 h-4" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {chat.shopName}
                      </p>
                      {chat.unread && (
                        <span className="w-2 h-2 rounded-full bg-[#00AA5B] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate mt-0.5 flex items-center gap-1">
                      {chat.lastSenderRole === "BUYER" && chat.lastMessage && (
                        <span className="shrink-0 font-medium text-slate-400 dark:text-neutral-500">
                          Anda:
                        </span>
                      )}
                      <ChatPreviewSnippet text={chat.lastMessage} />
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
