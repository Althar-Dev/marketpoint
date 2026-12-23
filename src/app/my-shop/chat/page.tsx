"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { useUser, useFirestore } from "@/firebase";
import { useMerchantShop } from "@/context/merchant-context";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { Icon } from "@iconify/react";
import {
  Search,
  Send,
  MoreVertical,
  Check,
  CheckCheck,
  ChevronLeft,
  ExternalLink,
  ShoppingBag,
  Reply,
  X,
  Trash2,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  PanelRight,
  PackagePlus,
  MailWarning,
  LayoutDashboard,
  Package,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ChatThread,
  ChatMessage,
  ChatProductPreview,
  ChatReplyPreview,
  subscribeToShopChats,
  subscribeToChatMessages,
  sendChatMessage,
  markChatReadByShop,
  markChatUnreadByShop,
  deleteChatMessage,
  deleteChatThread,
} from "@/lib/chat-service";
import { ChatEmojiPicker } from "@/components/chat-emoji-picker";

const SELLER_QUICK_TEMPLATES = [
  "Halo kak, stok ready siap diproses!",
  "Pesanan sedang kami proses ya kak.",
  "Ada yang bisa kami bantu lagi kak?",
  "Terima kasih sudah berbelanja di toko kami!",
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
  if (!date) return "Baru saja";
  const now = new Date();
  if (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  ) {
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return "Kemarin";
  }
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function formatDateSeparator(date: Date): string {
  const now = new Date();
  if (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  ) {
    return "Hari Ini";
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return "Kemarin";
  }
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getProductImg(p: any): string {
  if (Array.isArray(p?.images) && p.images.length > 0) {
    const first = p.images[0];
    return typeof first === "string" ? first : first?.imageUrl || first?.url || "";
  }
  return p?.imageUrl || p?.image_url || "";
}

export default function MerchantChatPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { shop: currentShop, shopId: currentShopId, loading: merchantLoading } = useMerchantShop();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [realChats, setRealChats] = useState<ChatThread[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [threadFilter, setThreadFilter] = useState<"all" | "unread">("all");
  const [showDetailOnMobile, setShowDetailOpenMobile] = useState(false);
  const [showContextPanel, setShowContextPanel] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatReplyPreview | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);

  // Shop products picker (Send Product Card)
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [shopProducts, setShopProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productSearch, setProductSearch] = useState("");

  // Buyer order history at this shop (Right Context Panel)
  const [buyerOrders, setBuyerOrders] = useState<any[]>([]);
  const [loadingBuyerOrders, setLoadingBuyerOrders] = useState(false);

  // Delete & menu states
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<ChatMessage | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [threadToDelete, setThreadToDelete] = useState<ChatThread | null>(null);
  const [deletingThread, setDeletingThread] = useState(false);

  const suppressAutoReadForIdRef = useRef<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Guard against Radix DropdownMenu + Dialog leaving body pointer-events locked
  useEffect(() => {
    if (!messageToDelete && !threadToDelete && !headerMenuOpen && !isProductPickerOpen) {
      const timer = setTimeout(() => {
        if (document.body.style.pointerEvents === "none") {
          document.body.style.pointerEvents = "";
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [messageToDelete, threadToDelete, headerMenuOpen, isProductPickerOpen]);

  useEffect(() => {
    return () => {
      document.body.style.pointerEvents = "";
    };
  }, []);

  // Auto-resize multiline textarea composer
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [newMessage]);

  // Fetch shop products when picker opens
  useEffect(() => {
    if (!isProductPickerOpen || shopProducts.length > 0) return;
    const shopIdentifier = currentShopId || currentShop?.slug;
    if (!shopIdentifier) return;

    let cancelled = false;
    setLoadingProducts(true);
    fetch(`/api/products?shopId=${encodeURIComponent(shopIdentifier)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success && Array.isArray(data.products)) {
          setShopProducts(data.products);
        }
      })
      .catch((err) => console.warn("Gagal memuat produk toko:", err))
      .finally(() => {
        if (!cancelled) setLoadingProducts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isProductPickerOpen, shopProducts.length, currentShopId, currentShop?.slug]);

  // Fetch buyer's order history strictly from THIS shop (same source as /my-shop/orders)
  useEffect(() => {
    const buyerId = selectedChat?.buyerId;
    if (!buyerId || !currentShopId) {
      setBuyerOrders([]);
      return;
    }

    let cancelled = false;
    setLoadingBuyerOrders(true);
    fetch(`/api/transactions?shopId=${encodeURIComponent(currentShopId)}&limit=100`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success && Array.isArray(data.transactions)) {
          const filtered = data.transactions.filter((t: any) => {
            const txUserId = String(t.userId || t.user_id || "");
            const txShopId = String(t.shopId || t.shop_id || "");
            const rawCat = String(t.paymentCategory || t.payment_category || "").toUpperCase();
            if (rawCat === "MANUAL_TRANSFER") return false;
            return txUserId === buyerId && txShopId === currentShopId;
          });
          setBuyerOrders(filtered);
        }
      })
      .catch(() => {
        if (!cancelled) setBuyerOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingBuyerOrders(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedChat?.buyerId, currentShopId]);

  const handleInitiateReply = (msg: ChatMessage) => {
    const senderTitle =
      msg.senderRole === "SELLER"
        ? msg.senderName || currentShop?.name || "Penjual"
        : msg.senderName || selectedChat?.buyerName || "Pembeli";
    setReplyingTo({
      messageId: msg.id,
      senderName: senderTitle,
      senderRole: msg.senderRole,
      text: msg.text,
    });
    setTimeout(() => {
      inputRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      inputRef.current?.focus();
    }, 60);
  };

  const scrollToMessage = (msgId: string) => {
    const el = document.getElementById(`merchant-msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(msgId);
      setTimeout(() => {
        setHighlightedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1500);
    }
  };

  const handleTouchStart = (msgId: string, e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    setSwipingId(msgId);
    setSwipeOffset(0);
  };

  const handleTouchMove = (msg: ChatMessage, e: React.TouchEvent) => {
    if (!touchStartRef.current || swipingId !== msg.id) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 6) {
      const clamped = Math.sign(deltaX) * Math.min(Math.abs(deltaX), 65);
      setSwipeOffset(clamped);
    }
  };

  const handleTouchEnd = (msg: ChatMessage) => {
    if (swipingId === msg.id && Math.abs(swipeOffset) >= 30) {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(30);
        } catch {}
      }
      handleInitiateReply(msg);
    }
    setSwipingId(null);
    setSwipeOffset(0);
    touchStartRef.current = null;
  };

  const handleSelectChat = useCallback(
    (chat: ChatThread) => {
      suppressAutoReadForIdRef.current = null;
      setSelectedChat(chat);
      setReplyingTo(null);
      setShowDetailOpenMobile(true);
      if (db) {
        markChatReadByShop(db, chat.id);
      }
    },
    [db]
  );

  const sendMessageNow = async (customText?: string, productPreview?: ChatProductPreview | null) => {
    const text = (customText ?? newMessage).trim();
    if ((!text && !productPreview) || !selectedChat || isSending || !db) return;

    if (!customText) setNewMessage("");

    try {
      setIsSending(true);
      suppressAutoReadForIdRef.current = null;
      await sendChatMessage(db, {
        shopId: selectedChat.shopId || currentShopId || "shop",
        shopSlug: selectedChat.shopSlug || currentShop?.slug || "shop",
        shopName: selectedChat.shopName || currentShop?.name || "Penjual",
        shopLogo: selectedChat.shopLogo || currentShop?.logoUrl || "",
        buyerId: selectedChat.buyerId,
        buyerName: selectedChat.buyerName || "Pembeli",
        buyerAvatar: selectedChat.buyerAvatar || "",
        senderId: user?.uid || "seller",
        senderRole: "SELLER",
        senderName: currentShop?.name || user?.displayName || "Penjual",
        senderAvatar: currentShop?.logoUrl || user?.photoURL || "",
        text: text || (productPreview ? `Silakan cek produk "${productPreview.title}" ini kak.` : ""),
        productPreview: productPreview || null,
        replyTo: replyingTo || null,
      });
      setReplyingTo(null);
    } catch (err: any) {
      console.error("Gagal mengirim balasan penjual:", err);
      toast({
        variant: "destructive",
        title: "Gagal Mengirim",
        description: err.message || "Terjadi kesalahan saat mengirim balasan.",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageNow();
  };

  const handleSendProductCard = async (prod: any) => {
    const preview: ChatProductPreview = {
      id: String(prod.id),
      title: prod.title || prod.name || "Produk",
      price: Number(prod.price || 0),
      imageUrl: getProductImg(prod),
      slug: prod.slug || prod.id,
      category: prod.categoryName || prod.category,
    };
    setIsProductPickerOpen(false);
    document.body.style.pointerEvents = "";
    await sendMessageNow(`Rekomendasi produk: ${preview.title}`, preview);
  };

  const handleMarkUnread = async (chat: ChatThread) => {
    if (!db) return;
    suppressAutoReadForIdRef.current = chat.id;
    await markChatUnreadByShop(db, chat.id);
    toast({
      title: "Ditandai Belum Dibaca",
      description: `Percakapan dengan ${chat.buyerName || "Pembeli"} ditandai belum dibaca.`,
    });
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;

    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart ?? newMessage.length;
      const end = target.selectionEnd ?? newMessage.length;
      const nextValue = newMessage.slice(0, start) + "\n" + newMessage.slice(end);
      setNewMessage(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 1;
      });
      return;
    }

    if (e.shiftKey) return;

    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 768;
    if (isDesktop) {
      e.preventDefault();
      if (newMessage.trim() && !isSending) {
        sendMessageNow();
      }
    }
  };

  const handleConfirmDeleteMessage = async () => {
    if (!db || !selectedChat?.id || !messageToDelete) return;
    setDeletingMessage(true);
    try {
      await deleteChatMessage(db, selectedChat.id, messageToDelete.id);
      if (replyingTo?.messageId === messageToDelete.id) {
        setReplyingTo(null);
      }
      setMessageToDelete(null);
      document.body.style.pointerEvents = "";
      toast({
        title: "Pesan Dihapus",
        description: "Pesan berhasil dihapus dari percakapan.",
      });
    } catch (err: any) {
      console.error("Error deleting message:", err);
      toast({
        variant: "destructive",
        title: "Gagal Menghapus Pesan",
        description: err.message || "Terjadi kesalahan saat menghapus pesan.",
      });
    } finally {
      setDeletingMessage(false);
    }
  };

  const handleConfirmDeleteThread = async () => {
    if (!db || !threadToDelete) return;
    const target = threadToDelete;
    setDeletingThread(true);
    try {
      await deleteChatThread(db, target.id, "SELLER");
      setThreadToDelete(null);
      document.body.style.pointerEvents = "";

      if (selectedChat?.id === target.id) {
        const remaining = realChats.filter((c) => c.id !== target.id);
        setMessages([]);
        setReplyingTo(null);
        if (typeof window !== "undefined" && window.innerWidth >= 768 && remaining.length > 0) {
          setSelectedChat(remaining[0]);
        } else {
          setSelectedChat(null);
          setShowDetailOpenMobile(false);
        }
      }

      toast({
        title: "Percakapan Dihapus",
        description: `Obrolan dengan ${target.buyerName || "Pembeli"} telah dihapus.`,
      });
    } catch (err: any) {
      console.error("Error deleting shop chat:", err);
      toast({
        variant: "destructive",
        title: "Gagal Menghapus Chat",
        description: err.message || "Tidak dapat menghapus percakapan saat ini.",
      });
    } finally {
      setDeletingThread(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  // Subscribe to real chat threads for current active shop
  useEffect(() => {
    if (!db || !currentShopId) return;

    const unsub = subscribeToShopChats(db, currentShopId, (threads) => {
      setRealChats(threads);
    });

    return () => unsub();
  }, [db, currentShopId]);

  const totalUnread = useMemo(
    () => realChats.reduce((acc, c) => acc + (c.unreadByShop || 0), 0),
    [realChats]
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return realChats.filter((c) => {
      if (threadFilter === "unread" && !(c.unreadByShop && c.unreadByShop > 0)) {
        return false;
      }
      if (!q) return true;
      const name = (c.buyerName || "").toLowerCase();
      const msg = (c.lastMessage || "").toLowerCase();
      return name.includes(q) || msg.includes(q);
    });
  }, [realChats, searchQuery, threadFilter]);

  const filteredShopProducts = useMemo(() => {
    const q = productSearch.toLowerCase().trim();
    if (!q) return shopProducts;
    return shopProducts.filter((p) =>
      String(p.title || p.name || "").toLowerCase().includes(q)
    );
  }, [shopProducts, productSearch]);

  const latestAskedProduct = useMemo(() => {
    const found = [...messages].reverse().find((m) => m.productPreview);
    return found?.productPreview || null;
  }, [messages]);

  const buyerTotalSpent = useMemo(() => {
    return buyerOrders.reduce((acc, o) => {
      const st = String(o.status || "").toUpperCase();
      if (["PAID", "SETTLED", "SUCCESS", "COMPLETED", "DELIVERED"].includes(st)) {
        return acc + Number(o.totalAmount || o.total_amount || 0);
      }
      return acc;
    }, 0);
  }, [buyerOrders]);

  // Select initial chat on desktop if available, and keep selectedChat metadata synced
  useEffect(() => {
    if (!selectedChat && realChats.length > 0) {
      if (typeof window !== "undefined" && window.innerWidth >= 768) {
        setSelectedChat(realChats[0]);
      }
    } else if (selectedChat) {
      const updated = realChats.find((c) => c.id === selectedChat.id);
      if (updated) {
        if (
          updated.lastMessage !== selectedChat.lastMessage ||
          updated.unreadByShop !== selectedChat.unreadByShop ||
          updated.buyerName !== selectedChat.buyerName
        ) {
          setSelectedChat((prev) => (prev ? { ...prev, ...updated } : updated));
        }
      } else {
        setSelectedChat(null);
      }
    }
  }, [realChats, selectedChat]);

  // Auto-mark read by shop when opening chat OR when new buyer messages arrive while viewing
  useEffect(() => {
    if (!db || !selectedChat?.id) return;
    if (suppressAutoReadForIdRef.current === selectedChat.id) return;
    const isViewingDetail =
      showDetailOnMobile || (typeof window !== "undefined" && window.innerWidth >= 768);
    if (!isViewingDetail) return;

    if ((selectedChat.unreadByShop || 0) > 0) {
      markChatReadByShop(db, selectedChat.id);
    }
  }, [db, selectedChat?.id, selectedChat?.unreadByShop, showDetailOnMobile]);

  // Subscribe to messages of selected chat
  useEffect(() => {
    if (!selectedChat?.id || !db) {
      setMessages([]);
      return;
    }

    const unsub = subscribeToChatMessages(
      db,
      selectedChat.id,
      (msgs) => {
        setMessages(msgs);
      },
      undefined,
      selectedChat.deletedByShopAt
    );

    return () => unsub();
  }, [db, selectedChat?.id, selectedChat?.deletedByShopAt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  if (!mounted || authLoading || merchantLoading) {
    return (
      <div className="flex h-[100dvh] bg-[#F4F6F8] dark:bg-[#0A0A0A]">
        <div className="hidden md:flex w-[320px] lg:w-[340px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex-col">
          <div className="p-4 space-y-3 border-b border-slate-100 dark:border-white/[0.06]">
            <Skeleton className="h-6 w-32 rounded-lg" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <div className="flex-1 p-3 space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 p-1.5">
                <Skeleton className="h-11 w-11 rounded-2xl shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex-1 flex flex-col">
          <Skeleton className="h-16 w-full rounded-none" />
          <div className="flex-1 p-6 flex flex-col justify-end space-y-4">
            <Skeleton className="h-12 w-1/2 rounded-2xl" />
            <Skeleton className="h-12 w-1/3 rounded-2xl self-end" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="h-[100dvh] flex overflow-hidden bg-white dark:bg-[#0A0A0A] relative font-body text-[#212121] dark:text-slate-100">
      {/* 1. LEFT PANE: Buyer Thread List */}
      <aside
        className={cn(
          "w-full md:w-[320px] lg:w-[340px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex flex-col shrink-0 transition-transform duration-300 md:translate-x-0",
          showDetailOnMobile
            ? "-translate-x-full md:translate-x-0 absolute inset-0 md:relative z-0"
            : "translate-x-0 relative z-10"
        )}
      >
        <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/70 dark:border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="h-8 w-8 -ml-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 shrink-0"
                title="Kembali ke Dashboard Toko"
              >
                <Link href="/my-shop">
                  <ChevronLeft className="w-5 h-5" />
                </Link>
              </Button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[16px] font-bold font-headline text-slate-900 dark:text-white tracking-tight truncate">
                    Chat Toko
                  </h1>
                  {totalUnread > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#00AA5B] text-white text-[10px] font-bold leading-none">
                      {totalUnread}
                    </span>
                  )}
                </div>
                {currentShop?.name && (
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {currentShop.name}
                  </p>
                )}
              </div>
            </div>

            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 px-2.5 rounded-xl border-slate-200/80 dark:border-white/[0.09] text-[11px] font-semibold gap-1.5 shrink-0"
            >
              <Link href="/my-shop">
                <LayoutDashboard className="w-3.5 h-3.5 text-[#00AA5B]" />
                <span>Dashboard</span>
              </Link>
            </Button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <Input
              placeholder="Cari pembeli atau isi pesan..."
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
              Semua ({realChats.length})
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
          {filteredChats.length === 0 ? (
            <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center mb-3.5 text-slate-400">
                <MessageCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                {searchQuery
                  ? "Pembeli tidak ditemukan"
                  : threadFilter === "unread"
                  ? "Semua pesan sudah dibaca"
                  : "Belum ada pesan masuk"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[230px] leading-relaxed">
                {searchQuery
                  ? `Tidak ada obrolan yang cocok dengan "${searchQuery}".`
                  : "Pesan dari calon pembeli akan muncul di sini secara real-time."}
              </p>
            </div>
          ) : (
            filteredChats.map((chat) => {
              const buyerName = chat.buyerName || "Pembeli";
              const buyerAvatar = chat.buyerAvatar || "";
              const unread = chat.unreadByShop ?? 0;
              const isSelected = selectedChat?.id === chat.id;
              const timeDisplay = formatThreadTime(chat.lastMessageAt);

              return (
                <div
                  key={chat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectChat(chat)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectChat(chat);
                    }
                  }}
                  className={cn(
                    "w-full px-4 py-3.5 flex items-center gap-3 transition-colors relative text-left cursor-pointer group",
                    isSelected
                      ? "bg-emerald-50/70 dark:bg-[#00AA5B]/10 after:absolute after:left-0 after:top-2 after:bottom-2 after:w-1 after:rounded-r-full after:bg-[#00AA5B]"
                      : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  )}
                >
                  <div className="relative shrink-0">
                    <Avatar className="h-11 w-11 rounded-2xl border border-slate-200/70 dark:border-white/[0.08]">
                      <AvatarImage src={buyerAvatar} className="object-cover" />
                      <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-xs font-bold rounded-2xl">
                        {buyerName.substring(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center gap-2 mb-0.5">
                      <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                        {buyerName}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] shrink-0 tabular-nums",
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
                          "text-[11.5px] truncate leading-relaxed",
                          unread > 0
                            ? "text-slate-900 dark:text-slate-100 font-semibold"
                            : "text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {chat.lastMessage || "Mulai percakapan..."}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        {unread > 0 && (
                          <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#00AA5B] flex items-center justify-center shrink-0 text-[10px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setThreadToDelete(chat);
                          }}
                          title="Hapus chat"
                          aria-label="Hapus chat"
                          className="h-6 w-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 md:opacity-0 md:group-hover:opacity-100 transition-all"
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

      {/* 2. CENTER PANE: Active Chat View */}
      <section
        className={cn(
          "flex-1 flex flex-col bg-[#F4F6F8] dark:bg-[#0A0A0A] relative transition-transform duration-300 md:translate-x-0 overflow-hidden min-w-0",
          showDetailOnMobile
            ? "translate-x-0 relative z-10"
            : "translate-x-full md:translate-x-0 absolute inset-0 md:relative z-0"
        )}
      >
        {selectedChat ? (
          <>
            {/* Chat Header */}
            <header className="h-16 px-3.5 sm:px-5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between bg-white/95 dark:bg-[#111111]/95 backdrop-blur-md sticky top-0 z-10 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowDetailOpenMobile(false)}
                  className="md:hidden h-8 w-8 -ml-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 shrink-0"
                  aria-label="Daftar Chat"
                >
                  <ChevronLeft className="w-5 h-5" />
                </Button>
                <div className="relative shrink-0">
                  <Avatar className="h-10 w-10 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
                    <AvatarImage src={selectedChat.buyerAvatar} className="object-cover" />
                    <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-xs font-bold rounded-2xl">
                      {(selectedChat.buyerName || "P").substring(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#111111] bg-[#00AA5B]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[14px] font-bold text-slate-900 dark:text-white truncate">
                    {selectedChat.buyerName || "Pembeli"}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                    <span>Pelanggan Toko</span>
                    {buyerOrders.length > 0 && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span className="text-[#00AA5B] font-semibold">
                          {buyerOrders.length} pesanan
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowContextPanel((prev) => !prev)}
                  className={cn(
                    "hidden lg:inline-flex h-8 px-2.5 rounded-xl text-xs font-semibold gap-1.5",
                    showContextPanel
                      ? "bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B]"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  )}
                  title={showContextPanel ? "Sembunyikan Info Pembeli" : "Tampilkan Info Pembeli"}
                >
                  <PanelRight className="w-4 h-4" />
                  <span>Info Pembeli</span>
                </Button>

                <DropdownMenu open={headerMenuOpen} onOpenChange={setHeaderMenuOpen}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label="Menu percakapan"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 rounded-xl">
                    <DropdownMenuItem
                      onClick={() => setShowDetailOpenMobile(false)}
                      className="text-xs cursor-pointer md:hidden flex items-center gap-2"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Semua Percakapan
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setShowContextPanel((prev) => !prev)}
                      className="text-xs cursor-pointer flex items-center gap-2"
                    >
                      <PanelRight className="w-3.5 h-3.5 text-slate-500" />
                      {showContextPanel ? "Sembunyikan Info Pembeli" : "Lihat Info Pembeli"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setHeaderMenuOpen(false);
                        setTimeout(() => setIsProductPickerOpen(true), 50);
                      }}
                      className="text-xs cursor-pointer flex items-center gap-2"
                    >
                      <PackagePlus className="w-3.5 h-3.5 text-[#00AA5B]" />
                      Kirim Kartu Produk
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleMarkUnread(selectedChat)}
                      className="text-xs cursor-pointer flex items-center gap-2"
                    >
                      <MailWarning className="w-3.5 h-3.5 text-amber-500" />
                      Tandai Belum Dibaca
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setHeaderMenuOpen(false);
                        setTimeout(() => setThreadToDelete(selectedChat), 50);
                      }}
                      className="text-xs cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-500/10 flex items-center gap-2 font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Chat
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>

            {/* Message Area */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 sm:py-5 no-scrollbar"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            >
              <div className="flex justify-center mb-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-[#161616] text-[10.5px] text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/[0.07]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                  <span>Percakapan resmi dengan {selectedChat.buyerName || "Pembeli"}</span>
                </div>
              </div>

              {messages.map((msg: any, index: number) => {
                const isSeller = msg.senderRole === "SELLER" || msg.sender === "merchant";
                const curDate = toDateObj(msg.createdAt);
                const prevMsg = index > 0 ? messages[index - 1] : null;
                const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;
                const prevDate = prevMsg ? toDateObj(prevMsg.createdAt) : null;
                const nextDate = nextMsg ? toDateObj(nextMsg.createdAt) : null;

                const showDateDivider =
                  curDate &&
                  (!prevDate ||
                    curDate.getDate() !== prevDate.getDate() ||
                    curDate.getMonth() !== prevDate.getMonth() ||
                    curDate.getFullYear() !== prevDate.getFullYear());

                const isSameSender = (a: any, b: any) =>
                  (a?.senderRole === "SELLER" || a?.sender === "merchant") ===
                  (b?.senderRole === "SELLER" || b?.sender === "merchant");

                const sameMinute = (d1: Date | null, d2: Date | null) =>
                  Boolean(
                    d1 &&
                      d2 &&
                      d1.getFullYear() === d2.getFullYear() &&
                      d1.getMonth() === d2.getMonth() &&
                      d1.getDate() === d2.getDate() &&
                      d1.getHours() === d2.getHours() &&
                      d1.getMinutes() === d2.getMinutes()
                  );

                const groupedWithPrev = Boolean(
                  !showDateDivider &&
                    prevMsg &&
                    isSameSender(prevMsg, msg) &&
                    !msg.productPreview &&
                    sameMinute(prevDate, curDate)
                );
                const groupedWithNext = Boolean(
                  nextMsg &&
                    isSameSender(msg, nextMsg) &&
                    !nextMsg.productPreview &&
                    sameMinute(curDate, nextDate)
                );

                const bubbleCornerClass = isSeller
                  ? groupedWithPrev && groupedWithNext
                    ? "rounded-2xl rounded-r-md"
                    : groupedWithPrev
                    ? "rounded-2xl rounded-tr-md rounded-br-sm"
                    : groupedWithNext
                    ? "rounded-2xl rounded-br-md"
                    : "rounded-2xl rounded-br-sm"
                  : groupedWithPrev && groupedWithNext
                  ? "rounded-2xl rounded-l-md"
                  : groupedWithPrev
                  ? "rounded-2xl rounded-tl-md rounded-bl-sm"
                  : groupedWithNext
                  ? "rounded-2xl rounded-bl-md"
                  : "rounded-2xl rounded-bl-sm";

                const timeStr = curDate
                  ? curDate.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
                  : msg.time || "";

                return (
                  <React.Fragment key={msg.id}>
                    {showDateDivider && curDate && (
                      <div className="flex justify-center py-2.5">
                        <span className="px-3 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/[0.07] text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                          {formatDateSeparator(curDate)}
                        </span>
                      </div>
                    )}

                    <div
                      id={`merchant-msg-${msg.id}`}
                      className={cn(
                        "flex w-full animate-in fade-in slide-in-from-bottom-1 duration-200 transition-colors group relative",
                        isSeller ? "justify-end" : "justify-start",
                        index === 0 || showDateDivider
                          ? ""
                          : groupedWithPrev
                          ? "mt-1"
                          : "mt-3.5",
                        highlightedMsgId === msg.id &&
                          "bg-[#00AA5B]/15 p-1.5 -mx-1.5 rounded-2xl"
                      )}
                    >
                      {/* Swipe Indicator for Mobile Gesture */}
                      {swipingId === msg.id && Math.abs(swipeOffset) > 8 && (
                        <div
                          className={cn(
                            "absolute inset-y-0 flex items-center pointer-events-none md:hidden z-0",
                            swipeOffset > 0 ? "left-2" : "right-2"
                          )}
                          style={{
                            opacity: Math.min(Math.abs(swipeOffset) / 25, 1),
                            transform: `scale(${Math.min(
                              0.7 + Math.abs(swipeOffset) / 50,
                              1.15
                            )})`,
                          }}
                        >
                          <div
                            className={cn(
                              "w-8 h-8 rounded-full flex items-center justify-center transition-colors shadow-xs",
                              Math.abs(swipeOffset) >= 30
                                ? "bg-[#00AA5B] text-white"
                                : "bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                            )}
                          >
                            <Reply
                              className={cn("w-4 h-4", swipeOffset > 0 ? "rotate-180" : "")}
                            />
                          </div>
                        </div>
                      )}

                      <div
                        className={cn(
                          "max-w-[84%] sm:max-w-[74%] lg:max-w-[66%] flex items-end gap-1.5",
                          isSeller ? "flex-row-reverse" : "flex-row"
                        )}
                      >
                        {/* Bubble Content */}
                        <div
                          className={cn(
                            "flex flex-col touch-pan-y transition-transform z-10 min-w-0",
                            isSeller ? "items-end" : "items-start"
                          )}
                          style={{
                            transform:
                              swipingId === msg.id
                                ? `translateX(${swipeOffset}px)`
                                : "translateX(0px)",
                            transition:
                              swipingId === msg.id ? "none" : "transform 0.2s ease-out",
                          }}
                          onTouchStart={(e) => handleTouchStart(msg.id, e)}
                          onTouchMove={(e) => handleTouchMove(msg, e)}
                          onTouchEnd={() => handleTouchEnd(msg)}
                          onDoubleClick={() => handleInitiateReply(msg)}
                        >
                          {/* Attached Product Preview */}
                          {msg.productPreview && (
                            <div className="mb-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#161616] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs flex items-center gap-3 w-full max-w-[320px]">
                              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/[0.06] overflow-hidden shrink-0 border border-slate-200/70 dark:border-white/[0.08]">
                                {msg.productPreview.imageUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={msg.productPreview.imageUrl}
                                    alt={msg.productPreview.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                                    <ShoppingBag className="w-5 h-5" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">
                                  {isSeller ? "Produk direkomendasikan:" : "Menanyakan produk:"}
                                </span>
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {msg.productPreview.title}
                                </p>
                                <p className="text-xs font-extrabold text-[#00AA5B] tabular-nums">
                                  Rp {msg.productPreview.price?.toLocaleString("id-ID")}
                                </p>
                              </div>
                              <Link
                                href={`/products/${msg.productPreview.id}`}
                                target="_blank"
                                className="p-1.5 text-slate-400 hover:text-[#00AA5B] rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </Link>
                            </div>
                          )}

                          <div
                            className={cn(
                              "px-3.5 py-2.5 border text-[13.5px] leading-relaxed break-words whitespace-pre-wrap",
                              bubbleCornerClass,
                              isSeller
                                ? "bg-[#00AA5B] text-white border-[#00AA5B] shadow-xs shadow-[#00AA5B]/15"
                                : "bg-white dark:bg-[#181818] text-slate-800 dark:text-slate-100 border-slate-200/70 dark:border-white/[0.08] shadow-2xs"
                            )}
                          >
                            {/* Quote Box for Reply */}
                            {msg.replyTo && (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToMessage(msg.replyTo!.messageId);
                                }}
                                className={cn(
                                  "mb-2 -mx-1 -mt-0.5 rounded-xl overflow-hidden cursor-pointer transition-colors select-none flex items-stretch border",
                                  isSeller
                                    ? "bg-black/15 hover:bg-black/25 border-white/15 text-white"
                                    : "bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] border-emerald-500/20 text-slate-800 dark:text-slate-200"
                                )}
                                title="Klik untuk melihat pesan asli"
                              >
                                <div
                                  className={cn(
                                    "w-1 shrink-0",
                                    isSeller ? "bg-white/90" : "bg-[#00AA5B]"
                                  )}
                                />
                                <div className="px-2.5 py-1.5 min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-bold leading-none">
                                    <Reply className="w-3 h-3 rotate-180 shrink-0 opacity-80" />
                                    <span
                                      className={cn(
                                        "truncate",
                                        isSeller ? "text-white" : "text-[#00AA5B]"
                                      )}
                                    >
                                      {msg.replyTo.senderRole === "SELLER"
                                        ? "Kamu"
                                        : msg.replyTo.senderName && msg.replyTo.senderName !== "Kamu"
                                        ? msg.replyTo.senderName
                                        : selectedChat.buyerName || "Pembeli"}
                                    </span>
                                  </div>
                                  <p
                                    className={cn(
                                      "text-[11.5px] truncate mt-1 leading-snug font-normal",
                                      isSeller
                                        ? "text-white/85"
                                        : "text-slate-600 dark:text-slate-400"
                                    )}
                                  >
                                    {msg.replyTo.text}
                                  </p>
                                </div>
                              </div>
                            )}

                            <p>{msg.text}</p>
                          </div>

                          {!groupedWithNext && (
                            <div className="flex items-center gap-1.5 mt-1 px-1">
                              {timeStr && (
                                <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                                  {timeStr}
                                </span>
                              )}
                              {isSeller &&
                                (msg.isRead ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#00AA5B]" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                ))}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleInitiateReply(msg);
                                }}
                                title="Balas pesan"
                                className="md:hidden flex items-center gap-0.5 text-[10px] font-medium text-slate-400 hover:text-[#00AA5B] active:scale-95 transition-all ml-1 px-1 py-0.5 rounded"
                              >
                                <Reply className="w-3 h-3 rotate-180" />
                                <span>Balas</span>
                              </button>
                              {isSeller && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMessageToDelete(msg);
                                  }}
                                  title="Hapus pesan"
                                  className="md:hidden flex items-center gap-0.5 text-[10px] font-medium text-slate-400 hover:text-red-500 active:scale-95 transition-all px-1 py-0.5 rounded"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Desktop Hover Actions (Reply & Delete) */}
                        <div
                          className={cn(
                            "hidden md:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-150 shrink-0",
                            groupedWithNext ? "pb-1.5" : "pb-5"
                          )}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInitiateReply(msg);
                            }}
                            title="Balas pesan ini"
                            className="h-7 w-7 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200/80 dark:border-white/[0.1] shadow-xs hover:bg-[#00AA5B] hover:border-[#00AA5B] hover:text-white text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all hover:scale-110 active:scale-95"
                          >
                            <Reply className="w-3.5 h-3.5 rotate-180" />
                          </button>
                          {isSeller && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMessageToDelete(msg);
                              }}
                              title="Hapus pesan ini"
                              className="h-7 w-7 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200/80 dark:border-white/[0.1] shadow-xs hover:bg-red-600 hover:border-red-600 hover:text-white text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all hover:scale-110 active:scale-95"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Seller Quick Reply Templates (fills input, does not auto-send) */}
            <div className="bg-white dark:bg-[#111111] border-t border-slate-200/70 dark:border-white/[0.07] px-3.5 sm:px-5 py-2 shrink-0">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                {SELLER_QUICK_TEMPLATES.map((tmpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setNewMessage(tmpl);
                      inputRef.current?.focus();
                    }}
                    className="text-[11.5px] font-medium bg-slate-100/80 dark:bg-[#1C1C1C] hover:bg-emerald-50 dark:hover:bg-[#00AA5B]/15 hover:text-[#00AA5B] text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/[0.08] px-3 py-1 rounded-full whitespace-nowrap transition-colors shrink-0 cursor-pointer"
                  >
                    {tmpl}
                  </button>
                ))}
              </div>
            </div>

            {/* Modern Multiline Composer Bar + Send Product Button */}
            <div className="px-3.5 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-white/[0.07] bg-white dark:bg-[#111111] sticky bottom-0 z-10 shrink-0">
              {replyingTo && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1A] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-1 self-stretch bg-[#00AA5B] rounded-full shrink-0 min-h-[28px]" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#00AA5B]">
                        <Reply className="w-3 h-3 rotate-180" />
                        <span>
                          Membalas{" "}
                          {replyingTo.senderRole === "SELLER" ? "Kamu" : replyingTo.senderName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {replyingTo.text}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer"
                    title="Batalkan balasan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSendMessage}
                className="flex items-end gap-1.5 bg-slate-100/90 dark:bg-[#1B1B1B] pl-2 pr-1.5 py-1.5 rounded-[22px] border border-slate-200/80 dark:border-white/[0.08] focus-within:border-[#00AA5B]/60 focus-within:bg-white dark:focus-within:bg-[#161616] focus-within:shadow-sm transition-all"
              >
                <div className="flex items-center gap-0.5 shrink-0">
                  <ChatEmojiPicker
                    onSelectEmoji={(emoji) => {
                      setNewMessage((prev) => prev + emoji);
                      inputRef.current?.focus();
                    }}
                    triggerClassName="flex h-8 w-8 rounded-full text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => setIsProductPickerOpen(true)}
                    title="Kirim kartu produk toko"
                    aria-label="Kirim kartu produk toko"
                    className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:text-[#00AA5B] dark:text-slate-400 dark:hover:text-[#00AA5B] hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer"
                  >
                    <PackagePlus className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  ref={inputRef}
                  rows={1}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Tulis balasan untuk pembeli..."
                  disabled={isSending}
                  className="flex-1 min-h-[32px] max-h-32 py-1.5 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 resize-none overflow-y-auto no-scrollbar text-[13.5px] leading-5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 px-1.5 min-w-0"
                />

                <button
                  type="submit"
                  disabled={!newMessage.trim() || isSending}
                  aria-label="Kirim balasan"
                  className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95",
                    newMessage.trim() && !isSending
                      ? "bg-[#00AA5B] hover:bg-[#00924E] text-white shadow-xs cursor-pointer"
                      : "bg-slate-200/80 dark:bg-white/[0.08] text-slate-400 dark:text-slate-500 cursor-not-allowed"
                  )}
                >
                  <Send className="w-3.5 h-3.5 -ml-0.5" />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F4F6F8] dark:bg-[#0A0A0A]">
            <div className="w-20 h-20 bg-white dark:bg-[#141414] rounded-3xl flex items-center justify-center mb-5 shadow-sm border border-slate-200/80 dark:border-white/[0.08]">
              <MessageCircle className="w-9 h-9 text-[#00AA5B]" />
            </div>
            <h3 className="text-base font-bold font-headline text-slate-900 dark:text-white">
              Pilih Percakapan Pembeli
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-xs leading-relaxed">
              Pilih salah satu pesan pembeli di sebelah kiri untuk membalas pertanyaan dan meningkatkan konversi toko Anda.
            </p>
          </div>
        )}
      </section>

      {/* 3. RIGHT PANE: Buyer Context & Orders Panel (Toggleable on all screens) */}
      {selectedChat && showContextPanel && (
        <>
          {/* Mobile/Tablet Backdrop */}
          <div
            onClick={() => setShowContextPanel(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-30 lg:hidden"
          />
          <aside className="fixed right-0 top-0 bottom-0 z-40 lg:static lg:z-auto w-[300px] max-w-[85vw] border-l border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex flex-col shrink-0 overflow-y-auto no-scrollbar shadow-2xl lg:shadow-none animate-in slide-in-from-right duration-200">
            {/* Panel Header with Close Button */}
            <div className="h-16 px-4 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between shrink-0 sticky top-0 bg-white/95 dark:bg-[#111111]/95 backdrop-blur-md z-10">
              <span className="text-sm font-bold font-headline text-slate-900 dark:text-white">
                Info Pembeli
              </span>
              <button
                type="button"
                onClick={() => setShowContextPanel(false)}
                className="h-8 w-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                title="Tutup panel"
                aria-label="Tutup panel info pembeli"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Buyer Profile Header */}
            <div className="p-5 border-b border-slate-100 dark:border-white/[0.06] text-center">
            <Avatar className="h-14 w-14 mx-auto rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
              <AvatarImage src={selectedChat.buyerAvatar} className="object-cover" />
              <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-base font-bold rounded-2xl">
                {(selectedChat.buyerName || "P").substring(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-3 truncate">
              {selectedChat.buyerName || "Pembeli"}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Pelanggan MarketPointID
            </p>

            <div className="grid grid-cols-2 gap-2 mt-4">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06]">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Pesanan</p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {buyerOrders.length}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06]">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Total Belanja</p>
                <p className="text-xs font-extrabold text-[#00AA5B] tabular-nums mt-1 truncate">
                  Rp {buyerTotalSpent.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Seller Actions */}
          <div className="p-4 border-b border-slate-100 dark:border-white/[0.06] space-y-2">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Aksi Cepat
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsProductPickerOpen(true)}
              className="w-full h-9 rounded-xl justify-start text-xs font-semibold gap-2 border-slate-200/80 dark:border-white/[0.08] hover:border-[#00AA5B] hover:text-[#00AA5B]"
            >
              <PackagePlus className="w-4 h-4 text-[#00AA5B]" />
              Kirim Produk Toko
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleMarkUnread(selectedChat)}
              className="w-full h-9 rounded-xl justify-start text-xs font-semibold gap-2 border-slate-200/80 dark:border-white/[0.08]"
            >
              <MailWarning className="w-4 h-4 text-amber-500" />
              Tandai Belum Dibaca
            </Button>
          </div>

          {/* Last Asked Product */}
          {latestAskedProduct && (
            <div className="p-4 border-b border-slate-100 dark:border-white/[0.06] space-y-2.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#00AA5B]" />
                Produk Dibahas
              </p>
              <Link
                href={`/products/${latestAskedProduct.id}`}
                target="_blank"
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06] hover:border-[#00AA5B]/40 transition-colors group"
              >
                <div className="w-11 h-11 rounded-lg bg-slate-200/60 dark:bg-white/[0.06] overflow-hidden shrink-0">
                  {latestAskedProduct.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={latestAskedProduct.imageUrl}
                      alt={latestAskedProduct.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-[#00AA5B]">
                    {latestAskedProduct.title}
                  </p>
                  <p className="text-xs font-extrabold text-[#00AA5B] tabular-nums mt-0.5">
                    Rp {latestAskedProduct.price?.toLocaleString("id-ID")}
                  </p>
                </div>
              </Link>
            </div>
          )}

          {/* Buyer Order History at This Shop */}
          <div className="p-4 space-y-2.5 flex-1">
            <div className="flex items-center justify-between">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <Icon icon="solar:bill-list-bold-duotone" width={16} height={16} className="text-[#00AA5B] shrink-0" />
                Riwayat Pesanan
              </p>
              <Link
                href="/my-shop/orders"
                className="text-[10.5px] font-semibold text-[#00AA5B] hover:underline"
              >
                Semua
              </Link>
            </div>

            {loadingBuyerOrders ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : buyerOrders.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.025] border border-slate-200/60 dark:border-white/[0.06] text-center">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Belum ada pesanan dari pembeli ini di toko Anda.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {buyerOrders.slice(0, 5).map((ord: any) => {
                  const st = String(ord.status || "PENDING").toUpperCase();
                  const isSuccess = ["PAID", "SETTLED", "SUCCESS", "COMPLETED", "DELIVERED"].includes(st);
                  const isFailed = ["FAILED", "EXPIRED", "CANCELLED", "REJECTED"].includes(st);
                  return (
                    <div
                      key={ord.id || ord.invoiceNumber}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {ord.invoiceNumber || ord.invoice_number}
                        </span>
                        <span
                          className={cn(
                            "text-[9px] font-bold px-1.5 py-0.5 rounded leading-none shrink-0",
                            isSuccess
                              ? "bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              : isFailed
                              ? "bg-red-100/80 dark:bg-red-500/15 text-red-700 dark:text-red-400"
                              : "bg-amber-100/80 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                          )}
                        >
                          {st}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {ord.productTitle || ord.product_title || "Produk"}
                      </p>
                      <p className="text-[11px] font-extrabold text-[#00AA5B] tabular-nums">
                        Rp {Number(ord.totalAmount || ord.total_amount || 0).toLocaleString("id-ID")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
        </>
      )}

      {/* Product Picker Dialog (Send Shop Product Card) */}
      <Dialog open={isProductPickerOpen} onOpenChange={setIsProductPickerOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-[#00AA5B]" />
              Kirim Kartu Produk Toko
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih produk dari toko Anda untuk direkomendasikan langsung ke pembeli.
            </DialogDescription>
          </DialogHeader>

          <div className="relative mt-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Cari produk toko Anda..."
              className="h-9 pl-9 text-xs rounded-xl"
            />
          </div>

          <div className="max-h-72 overflow-y-auto no-scrollbar divide-y divide-slate-100 dark:divide-white/[0.06] border border-slate-200/70 dark:border-white/[0.08] rounded-xl mt-2">
            {loadingProducts ? (
              <div className="p-4 space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : filteredShopProducts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Produk tidak ditemukan.
              </div>
            ) : (
              filteredShopProducts.map((prod) => {
                const thumb = getProductImg(prod);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => handleSendProductCard(prod)}
                    className="w-full p-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-white/[0.06] overflow-hidden shrink-0 border border-slate-200/70 dark:border-white/[0.08]">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={thumb} alt={prod.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <ShoppingBag className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {prod.title || prod.name}
                      </p>
                      <p className="text-xs font-extrabold text-[#00AA5B] tabular-nums mt-0.5">
                        Rp {Number(prod.price || 0).toLocaleString("id-ID")}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#00AA5B] px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 shrink-0">
                      Kirim
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Message Confirmation Dialog */}
      <Dialog
        open={!!messageToDelete}
        onOpenChange={(open) => !open && !deletingMessage && setMessageToDelete(null)}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-2">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-bold">Hapus Pesan Ini?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Pesan yang dihapus tidak dapat dikembalikan lagi.
            </DialogDescription>
          </DialogHeader>
          {messageToDelete?.text && (
            <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] text-xs text-slate-700 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
              {messageToDelete.text}
            </div>
          )}
          <div className="flex items-center gap-2 mt-4">
            <Button
              type="button"
              variant="outline"
              disabled={deletingMessage}
              onClick={() => setMessageToDelete(null)}
              className="flex-1 h-9 rounded-xl text-xs font-bold"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={deletingMessage}
              onClick={handleConfirmDeleteMessage}
              className="flex-1 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              {deletingMessage ? "Menghapus..." : "Hapus Pesan"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Chat Thread Confirmation Dialog */}
      <Dialog
        open={!!threadToDelete}
        onOpenChange={(open) => !open && !deletingThread && setThreadToDelete(null)}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-2">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-bold">Hapus Percakapan?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Percakapan dengan{" "}
              <span className="font-semibold text-foreground">
                {threadToDelete?.buyerName || "Pembeli"}
              </span>{" "}
              akan dihapus dari daftar Anda. Riwayat di sisi pembeli tidak akan terhapus.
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
