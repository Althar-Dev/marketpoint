"use client";

import React, { useState, useEffect, useRef, useMemo, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useUser, useFirestore } from "@/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import {
  ChatProductPreview,
  ChatReplyPreview,
  ChatMessage,
  ChatThread,
  QUICK_TEMPLATES,
  getChatId,
  sendChatMessage,
  subscribeToChatMessages,
  subscribeToBuyerChats,
  markChatReadByBuyer,
  deleteChatMessage,
  deleteChatThread,
} from "@/lib/chat-service";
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
import {
  ChevronLeft,
  Send,
  ShoppingBag,
  Check,
  CheckCheck,
  Store,
  LogIn,
  Search,
  MoreVertical,
  ExternalLink,
  Reply,
  X,
  Home,
  MessageSquare,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ChatEmojiPicker } from "@/components/chat-emoji-picker";
import { ChatRichMessage, ChatPreviewSnippet } from "@/components/chat-rich-message";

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
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isToday) {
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

function ShopChatContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const slugParam = (params?.slug as string) || "";
  const productIdParam = searchParams.get("productId") || "";

  const [mounted, setMounted] = useState(false);
  const [shop, setShop] = useState<any>(null);
  const [shopLoading, setShopLoading] = useState(true);
  const [product, setProduct] = useState<ChatProductPreview | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [buyerThreads, setBuyerThreads] = useState<ChatThread[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [threadFilter, setThreadFilter] = useState<"all" | "unread">("all");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [hasSentProductCard, setHasSentProductCard] = useState(false);
  const [showDetailOnMobile, setShowDetailOnMobile] = useState(true);
  const [replyingTo, setReplyingTo] = useState<ChatReplyPreview | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  const [messageToDelete, setMessageToDelete] = useState<ChatMessage | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [threadToDelete, setThreadToDelete] = useState<{
    id: string;
    shopName: string;
    isCurrent: boolean;
  } | null>(null);
  const [deletingThread, setDeletingThread] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Guard against Radix DropdownMenu + Dialog leaving document.body pointer-events locked
  useEffect(() => {
    if (!messageToDelete && !threadToDelete && !headerMenuOpen) {
      const timer = setTimeout(() => {
        if (document.body.style.pointerEvents === "none") {
          document.body.style.pointerEvents = "";
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [messageToDelete, threadToDelete, headerMenuOpen]);

  useEffect(() => {
    return () => {
      document.body.style.pointerEvents = "";
    };
  }, []);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-resize multiline textarea composer
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [inputText]);

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;

    // Ctrl+Enter or Cmd+Enter -> insert newline at cursor
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart ?? inputText.length;
      const end = target.selectionEnd ?? inputText.length;
      const nextValue = inputText.slice(0, start) + "\n" + inputText.slice(end);
      setInputText(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 1;
      });
      return;
    }

    // Shift+Enter -> browser naturally inserts newline
    if (e.shiftKey) return;

    // Plain Enter on desktop -> send message (on mobile, Enter inserts newline)
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 768;
    if (isDesktop) {
      e.preventDefault();
      if (inputText.trim() && !sending) {
        handleSend();
      }
    }
  };

  const handleInitiateReply = (msg: ChatMessage) => {
    const senderTitle =
      msg.senderRole === "BUYER"
        ? msg.senderName || user?.displayName || user?.email?.split("@")[0] || "Pembeli"
        : msg.senderName || shop?.name || "Penjual";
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
    const el = document.getElementById(`msg-${msgId}`);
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

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Fetch Shop details by slug or document ID
  useEffect(() => {
    if (!slugParam || !db) return;

    let isMounted = true;
    async function fetchShop() {
      try {
        setShopLoading(true);
        const directSnap = await getDocs(
          query(collection(db, "shops"), where("slug", "==", slugParam))
        );

        if (!directSnap.empty) {
          const docItem = directSnap.docs[0];
          if (isMounted) setShop({ id: docItem.id, ...docItem.data() });
        } else {
          const allDocs = await getDocs(collection(db, "shops"));
          const match = allDocs.docs.find(
            (d) => d.id === slugParam || d.data().slug === slugParam
          );
          if (match && isMounted) {
            setShop({ id: match.id, ...match.data() });
          }
        }
      } catch (err) {
        console.error("Error fetching shop for chat:", err);
      } finally {
        if (isMounted) setShopLoading(false);
      }
    }

    fetchShop();
    return () => {
      isMounted = false;
    };
  }, [slugParam, db]);

  // 2. Fetch Attached Product if productIdParam exists
  useEffect(() => {
    let isMounted = true;
    async function fetchProduct() {
      if (!productIdParam) return;
      try {
        let res = await fetch(`/api/products?id=${encodeURIComponent(productIdParam)}`);
        if (!res.ok) {
          res = await fetch(`/api/products/${encodeURIComponent(productIdParam)}`);
        }

        if (res.ok) {
          const data = await res.json();
          const prod = data.product || data;
          if (prod && isMounted) {
            const rawImages = prod.images;
            let imgUrl = "";
            if (Array.isArray(rawImages) && rawImages.length > 0) {
              imgUrl =
                typeof rawImages[0] === "string"
                  ? rawImages[0]
                  : rawImages[0]?.imageUrl || rawImages[0]?.url;
            } else if (prod.imageUrl) {
              imgUrl = prod.imageUrl;
            }

            setProduct({
              id: prod.id,
              title: prod.title || prod.name || "Produk",
              price: Number(prod.price || 0),
              imageUrl: imgUrl || "https://picsum.photos/seed/placeholder/200/200",
              slug: prod.slug || prod.id,
              category: prod.categoryName || prod.category,
            });
            return;
          }
        }
      } catch (err) {
        console.warn("Could not fetch product preview for chat:", err);
      }
    }

    fetchProduct();
    return () => {
      isMounted = false;
    };
  }, [productIdParam]);

  // Fallback: If no productId in URL, but conversation has a message with productPreview
  useEffect(() => {
    if (!product && messages.length > 0) {
      const msgWithProduct = [...messages].reverse().find((m) => m.productPreview);
      if (msgWithProduct?.productPreview) {
        setProduct(msgWithProduct.productPreview);
      }
    }
  }, [product, messages]);

  // 3. Subscribe to all buyer threads for sidebar
  useEffect(() => {
    if (!user || !db) return;

    const unsub = subscribeToBuyerChats(db, user.uid, (threads) => {
      setBuyerThreads(threads);
    });

    return () => unsub();
  }, [user, db]);

  const shopId = shop?.id || slugParam;
  const shopSlug = shop?.slug || slugParam;
  const shopName = shop?.name || shop?.shopName || "Toko Penjual";
  const shopLogo = shop?.logoUrl || "";

  const isVerified = Boolean(
    shop?.isVerified ??
      shop?.verified ??
      shop?.is_verified ??
      (shop?.slug === "marketpoint" || shopSlug === "marketpoint" || shopId === "marketpoint")
  );

  const isOfficial = Boolean(
    shop?.isOfficial ??
      shop?.official ??
      shop?.is_official ??
      shop?.isOfficialStore ??
      (shop?.slug === "marketpoint" || shopSlug === "marketpoint" || shopId === "marketpoint")
  );

  const defaultChatId = user && shopId ? getChatId(shopId, user.uid) : "";
  const activeThread = useMemo(() => {
    if (defaultChatId) {
      const exact = buyerThreads.find((t) => t.id === defaultChatId);
      if (exact) return exact;
    }
    const byShopId = buyerThreads.find((t) => t.shopId === shopId);
    if (byShopId) return byShopId;
    return buyerThreads.find((t) => t.shopSlug === slugParam) || null;
  }, [buyerThreads, slugParam, shopId, defaultChatId]);
  const chatId = activeThread?.id || defaultChatId;

  // 4. Mark chat read by buyer when opening active chat OR when new seller messages arrive while viewing
  useEffect(() => {
    if (!db || !activeThread?.id) return;
    const isViewingDetail =
      showDetailOnMobile || (typeof window !== "undefined" && window.innerWidth >= 768);
    if (!isViewingDetail) return;

    if ((activeThread.unreadByBuyer || 0) > 0) {
      markChatReadByBuyer(db, activeThread.id);
    }
  }, [db, activeThread?.id, activeThread?.unreadByBuyer, showDetailOnMobile]);

  // 5. Subscribe to real-time chat messages ONLY once the parent chat document exists
  // (avoids Firestore terminating the onSnapshot listener with permission-denied on brand-new chats)
  useEffect(() => {
    if (!user || !db || !activeThread?.id) {
      setMessages([]);
      return;
    }

    const unsubscribe = subscribeToChatMessages(
      db,
      activeThread.id,
      (msgs) => {
        setMessages(msgs);
        if (product) {
          const alreadySent = msgs.some(
            (m) => m.productPreview && m.productPreview.id === product.id
          );
          setHasSentProductCard(alreadySent);
        }
      },
      undefined,
      activeThread.deletedByBuyerAt
    );

    return () => unsubscribe();
  }, [user, db, activeThread?.id, activeThread?.deletedByBuyerAt, product]);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Combined Sidebar Threads
  const allSidebarThreads = useMemo(() => {
    const list = [...buyerThreads];
    const exists = list.some(
      (t) => t.shopSlug === shopSlug || t.shopId === shopId
    );

    if (!exists && shop) {
      list.unshift({
        id: chatId || `temp-${shopId}`,
        shopId: shopId,
        shopSlug: shopSlug,
        shopName: shopName,
        shopLogo: shopLogo,
        buyerId: user?.uid || "",
        buyerName: user?.displayName || "Pembeli",
        lastMessage: product ? `Tanya tentang ${product.title}` : "Mulai percakapan...",
        lastMessageAt: null,
        unreadByBuyer: 0,
      });
    }

    return list;
  }, [buyerThreads, shopSlug, shopId, shop, shopName, shopLogo, chatId, user, product]);

  const totalUnread = useMemo(
    () => allSidebarThreads.reduce((acc, t) => acc + (t.unreadByBuyer || 0), 0),
    [allSidebarThreads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allSidebarThreads.filter((t) => {
      if (threadFilter === "unread" && !(t.unreadByBuyer && t.unreadByBuyer > 0)) {
        return false;
      }
      if (!q) return true;
      return (
        (t.shopName || "").toLowerCase().includes(q) ||
        (t.lastMessage || "").toLowerCase().includes(q)
      );
    });
  }, [allSidebarThreads, searchQuery, threadFilter]);

  // Handle send message
  const handleSend = async (customText?: string, attachProduct?: boolean) => {
    const textToSend = (customText || inputText).trim();
    if (!textToSend && !attachProduct) return;

    if (!user) {
      toast({
        title: "Login Diperlukan",
        description: "Silakan masuk ke akun Anda terlebih dahulu untuk memulai chat.",
      });
      router.push(
        `/login?redirect=/chat/${slugParam}${productIdParam ? `?productId=${productIdParam}` : ""}`
      );
      return;
    }

    if (!db) return;

    setSending(true);
    try {
      const willAttachProduct =
        (attachProduct && product) ||
        (product && !hasSentProductCard && messages.length === 0);

      await sendChatMessage(db, {
        shopId,
        shopSlug,
        shopName,
        shopLogo,
        buyerId: user.uid,
        buyerName: user.displayName || user.email?.split("@")[0] || "Pembeli",
        buyerAvatar: user.photoURL || "",
        senderId: user.uid,
        senderRole: "BUYER",
        senderName: user.displayName || user.email?.split("@")[0] || "Pembeli",
        senderAvatar: user.photoURL || "",
        text:
          textToSend ||
          (product
            ? `Halo, saya ingin menanyakan produk "${product.title}"`
            : "Halo kak"),
        productPreview: willAttachProduct ? product : null,
        replyTo: replyingTo || null,
      });

      setReplyingTo(null);

      if (!customText) {
        setInputText("");
      }
      if (product) {
        setHasSentProductCard(true);
      }
    } catch (err: any) {
      console.error("Error sending message:", err);
      toast({
        variant: "destructive",
        title: "Gagal Mengirim",
        description: err.message || "Terjadi kesalahan saat mengirim pesan.",
      });
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDeleteMessage = async () => {
    if (!db || !chatId || !messageToDelete) return;
    setDeletingMessage(true);
    try {
      await deleteChatMessage(db, chatId, messageToDelete.id);
      if (replyingTo?.messageId === messageToDelete.id) {
        setReplyingTo(null);
      }
      toast({
        title: "Pesan Dihapus",
        description: "Pesan berhasil dihapus dari percakapan.",
      });
      setMessageToDelete(null);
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
      if (!target.id.startsWith("temp-")) {
        await deleteChatThread(db, target.id, "BUYER");
      }
      setThreadToDelete(null);
      document.body.style.pointerEvents = "";

      toast({
        title: "Percakapan Dihapus",
        description: `Obrolan dengan ${target.shopName} telah dihapus.`,
      });

      if (target.isCurrent) {
        setMessages([]);
        setReplyingTo(null);
        const remaining = buyerThreads.filter((t) => t.id !== target.id && t.shopSlug);
        // Wait a tick so Radix Dialog portal finishes tearing down cleanly before route change
        setTimeout(() => {
          document.body.style.pointerEvents = "";
          if (typeof window !== "undefined" && window.innerWidth >= 768 && remaining.length > 0) {
            router.replace(`/chat/${remaining[0].shopSlug}`);
          } else {
            router.replace("/chat");
          }
        }, 80);
      }
    } catch (err: any) {
      console.error("Error deleting chat thread:", err);
      toast({
        variant: "destructive",
        title: "Gagal Menghapus Chat",
        description: err.message || "Tidak dapat menghapus percakapan saat ini.",
      });
    } finally {
      setDeletingThread(false);
    }
  };

  if (!mounted || authLoading || shopLoading) {
    return (
      <div className="flex h-[100dvh] bg-[#F4F6F8] dark:bg-[#0A0A0A]">
        <div className="hidden md:flex w-[320px] lg:w-[360px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex-col">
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
      {/* 1. Left Sidebar: Chat List */}
      <aside
        className={cn(
          "w-full md:w-[320px] lg:w-[360px] border-r border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111111] flex flex-col shrink-0 transition-transform duration-300 md:translate-x-0",
          showDetailOnMobile
            ? "-translate-x-full md:translate-x-0 absolute inset-0 md:relative z-0"
            : "translate-x-0 relative z-10"
        )}
      >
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
              <h2 className="text-[16px] font-bold font-headline text-slate-900 dark:text-white tracking-tight truncate">
                Pesan Masuk
              </h2>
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
              title="Kembali ke Beranda"
            >
              <Home className="w-4 h-4" />
            </Button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <Input
              placeholder="Cari toko atau pesan..."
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
              Semua ({allSidebarThreads.length})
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

        <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-100 dark:divide-white/[0.05]">
          {filteredThreads.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {searchQuery ? "Percakapan tidak ditemukan" : "Belum ada percakapan"}
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const isSelected = Boolean(chatId && thread.id === chatId);
              const unread = thread.unreadByBuyer || 0;
              const timeDisplay = formatThreadTime(thread.lastMessageAt);

              return (
                <div
                  key={thread.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (thread.shopSlug && thread.shopSlug !== slugParam) {
                      router.push(`/chat/${thread.shopSlug}`);
                    }
                    setShowDetailOnMobile(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (thread.shopSlug && thread.shopSlug !== slugParam) {
                        router.push(`/chat/${thread.shopSlug}`);
                      }
                      setShowDetailOnMobile(true);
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
                      <AvatarImage src={thread.shopLogo} className="object-cover" />
                      <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-xs font-bold rounded-2xl">
                        {thread.shopName?.substring(0, 1) || "T"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#00AA5B] border-2 border-white dark:border-[#111111]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center gap-2 mb-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                          {thread.shopName}
                        </span>
                        {((isSelected && isVerified) || thread.shopSlug === "marketpoint") && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src="/assets/badge/verified.png?v=3" alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                        )}
                        {((isSelected && isOfficial) || thread.shopSlug === "marketpoint") && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src="/assets/badge/officials.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                        )}
                      </div>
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
                          "text-[11.5px] truncate leading-relaxed flex items-center gap-1",
                          unread > 0
                            ? "text-slate-900 dark:text-slate-100 font-semibold"
                            : "text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {thread.lastSenderRole === "BUYER" && thread.lastMessage && (
                          <span className="shrink-0 font-medium text-slate-400 dark:text-slate-500">
                            Anda:
                          </span>
                        )}
                        <ChatPreviewSnippet text={thread.lastMessage} fallback="Mulai percakapan..." />
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        {unread > 0 && (
                          <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#00AA5B] flex items-center justify-center shrink-0 text-[10px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                        {!thread.id.startsWith("temp-") && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setThreadToDelete({
                                id: thread.id,
                                shopName: thread.shopName,
                                isCurrent: isSelected,
                              });
                            }}
                            title="Hapus chat"
                            aria-label="Hapus chat"
                            className="h-6 w-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 md:opacity-0 md:group-hover:opacity-100 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* 2. Main Content: Active Chat View */}
      <section
        className={cn(
          "flex-1 flex flex-col bg-[#F4F6F8] dark:bg-[#0A0A0A] relative transition-transform duration-300 md:translate-x-0 overflow-hidden",
          showDetailOnMobile
            ? "translate-x-0 relative z-10"
            : "translate-x-full md:translate-x-0 absolute inset-0 md:relative z-0"
        )}
      >
        {/* Header Bar */}
        <header className="h-16 px-3.5 sm:px-5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between bg-white/95 dark:bg-[#111111]/95 backdrop-blur-md sticky top-0 z-10 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowDetailOnMobile(false)}
              className="md:hidden h-8 w-8 -ml-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 shrink-0"
              aria-label="Daftar Pesan"
            >
              <ChevronLeft className="w-5 h-5" />
            </Button>

            <Link
              href={shopSlug ? `/${shopSlug}` : "#"}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 group"
            >
              <div className="relative shrink-0">
                <Avatar className="h-10 w-10 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
                  <AvatarImage src={shopLogo} className="object-cover" />
                  <AvatarFallback className="bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-xs font-bold rounded-2xl">
                    {shopName.substring(0, 1)}
                  </AvatarFallback>
                </Avatar>
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#111111] bg-[#00AA5B]" />
              </div>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-bold text-slate-900 dark:text-white group-hover:text-[#00AA5B] transition-colors truncate max-w-[165px] sm:max-w-xs">
                    {shopName}
                  </span>
                  {isVerified && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/assets/badge/verified.png?v=3"
                      alt="Verified"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                  {isOfficial && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/assets/badge/officials.png"
                      alt="Official Store"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#00AA5B]" />
                  Online • Membalas cepat
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {shopSlug && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 px-2.5 sm:px-3 rounded-xl border-slate-200/80 dark:border-white/[0.1] hover:border-[#00AA5B] hover:text-[#00AA5B] text-xs font-semibold shrink-0"
              >
                <Link href={`/${shopSlug}`} className="flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Kunjungi Toko</span>
                </Link>
              </Button>
            )}
            <DropdownMenu open={headerMenuOpen} onOpenChange={setHeaderMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  aria-label="Menu lainnya"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-xl">
                {shopSlug && (
                  <DropdownMenuItem asChild className="text-xs cursor-pointer">
                    <Link href={`/${shopSlug}`} className="flex items-center gap-2">
                      <Store className="w-3.5 h-3.5" />
                      Lihat Profil Toko
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={() => setShowDetailOnMobile(false)}
                  className="text-xs cursor-pointer md:hidden flex items-center gap-2"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Semua Percakapan
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="text-xs cursor-pointer">
                  <Link href="/" className="flex items-center gap-2">
                    <Home className="w-3.5 h-3.5" />
                    Kembali ke Beranda
                  </Link>
                </DropdownMenuItem>
                {user && chatId && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setHeaderMenuOpen(false);
                        setTimeout(() => {
                          setThreadToDelete({
                            id: chatId,
                            shopName,
                            isCurrent: true,
                          });
                        }, 50);
                      }}
                      className="text-xs cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-500/10 flex items-center gap-2 font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Chat
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Pinned Attached Product Card */}
        {product && (
          <div className="bg-white/95 dark:bg-[#141414]/95 border-b border-slate-200/70 dark:border-white/[0.07] px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-11 w-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.08] overflow-hidden shrink-0">
                {product.imageUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={product.imageUrl}
                    alt={product.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate leading-snug">
                  {product.title}
                </p>
                <p className="text-xs sm:text-[13px] font-extrabold text-[#00AA5B] mt-0.5 tabular-nums">
                  Rp {product.price?.toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!hasSentProductCard && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleSend("Tanya tentang produk ini", true)}
                  className="h-8 px-2.5 text-[11px] font-bold rounded-lg border-[#00AA5B]/40 text-[#00AA5B] hover:bg-[#00AA5B]/10 cursor-pointer"
                >
                  Lampirkan
                </Button>
              )}
              <Button
                asChild
                size="sm"
                className="h-8 px-3 text-[11px] font-bold rounded-lg bg-[#00AA5B] hover:bg-[#00924E] text-white cursor-pointer"
              >
                <Link href={`/checkout?productId=${product.id}&quantity=1`}>
                  Beli Langsung
                </Link>
              </Button>
            </div>
          </div>
        )}

        {/* Message Feed Area */}
        <div
          className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 sm:py-5 no-scrollbar"
          style={{
            backgroundImage:
              "radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          {/* Trust / Start Pill */}
          <div className="flex justify-center mb-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-[#161616] text-[10.5px] text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/[0.07]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
              <span>Percakapan aman dengan {shopName}</span>
            </div>
          </div>

          {messages.length === 0 ? (
            <div className="h-[65%] flex flex-col items-center justify-center text-center p-6 my-auto">
              <div className="w-16 h-16 bg-white dark:bg-[#141414] rounded-3xl flex items-center justify-center mb-4 shadow-xs border border-slate-200/70 dark:border-white/[0.08]">
                <Store className="w-7 h-7 text-[#00AA5B]" />
              </div>
              <h3 className="text-sm font-bold font-headline text-slate-900 dark:text-white">
                Mulai Obrolan dengan {shopName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-xs leading-relaxed">
                Kirim pertanyaan Anda langsung ke penjual atau pilih pesan cepat di bawah.
              </p>
            </div>
          ) : (
            messages.map((msg, index) => {
              const isBuyer = msg.senderRole === "BUYER";
              const msgDate = toDateObj(msg.createdAt);
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;
              const prevDate = prevMsg ? toDateObj(prevMsg.createdAt) : null;
              const nextDate = nextMsg ? toDateObj(nextMsg.createdAt) : null;

              const showDateDivider =
                msgDate &&
                (!prevDate ||
                  msgDate.getDate() !== prevDate.getDate() ||
                  msgDate.getMonth() !== prevDate.getMonth() ||
                  msgDate.getFullYear() !== prevDate.getFullYear());

              const isSameMinute = (d1: Date | null, d2: Date | null) =>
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
                  prevMsg.senderRole === msg.senderRole &&
                  !msg.productPreview &&
                  isSameMinute(prevDate, msgDate)
              );

              const groupedWithNext = Boolean(
                nextMsg &&
                  nextMsg.senderRole === msg.senderRole &&
                  !nextMsg.productPreview &&
                  isSameMinute(msgDate, nextDate)
              );

              const timeStr = msgDate
                ? msgDate.toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Baru saja";

              const bubbleCornerClass = isBuyer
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

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && msgDate && (
                    <div className="flex justify-center py-2.5">
                      <span className="px-3 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/[0.07] text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                        {formatDateSeparator(msgDate)}
                      </span>
                    </div>
                  )}

                  <div
                    id={`msg-${msg.id}`}
                    className={cn(
                      "flex w-full animate-in fade-in slide-in-from-bottom-1 duration-200 transition-colors group relative",
                      isBuyer ? "justify-end" : "justify-start",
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
                        "max-w-[84%] sm:max-w-[70%] lg:max-w-[58%] flex items-end gap-1.5",
                        isBuyer ? "flex-row-reverse" : "flex-row"
                      )}
                    >
                      {/* Bubble Content with Touch Handlers */}
                      <div
                        className={cn(
                          "flex flex-col touch-pan-y transition-transform z-10 min-w-0",
                          isBuyer ? "items-end" : "items-start"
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
                        {/* Attached Product Card Inside Message */}
                        {msg.productPreview && (
                          <div className="mb-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#161616] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs flex items-center gap-3 w-full max-w-[320px]">
                            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/[0.06] overflow-hidden shrink-0 border border-slate-200/70 dark:border-white/[0.08] relative">
                              <Image
                                src={
                                  msg.productPreview.imageUrl ||
                                  "https://picsum.photos/seed/placeholder/200/200"
                                }
                                alt={msg.productPreview.title}
                                fill
                                className="object-cover"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">
                                Menanyakan produk:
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
                            isBuyer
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
                                isBuyer
                                  ? "bg-black/15 hover:bg-black/25 border-white/15 text-white"
                                  : "bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] border-emerald-500/20 text-slate-800 dark:text-slate-200"
                              )}
                              title="Klik untuk melihat pesan asli"
                            >
                              <div
                                className={cn(
                                  "w-1 shrink-0",
                                  isBuyer ? "bg-white/90" : "bg-[#00AA5B]"
                                )}
                              />
                              <div className="px-2.5 py-1.5 min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold leading-none">
                                  <Reply className="w-3 h-3 rotate-180 shrink-0 opacity-80" />
                                  <span
                                    className={cn(
                                      "truncate",
                                      isBuyer ? "text-white" : "text-[#00AA5B]"
                                    )}
                                  >
                                    {msg.replyTo.senderRole === "BUYER"
                                      ? "Kamu"
                                      : msg.replyTo.senderName && msg.replyTo.senderName !== "Kamu"
                                      ? msg.replyTo.senderName
                                      : shopName || "Penjual"}
                                  </span>
                                </div>
                                <p
                                  className={cn(
                                    "text-[11.5px] truncate mt-1 leading-snug font-normal",
                                    isBuyer
                                      ? "text-white/85"
                                      : "text-slate-600 dark:text-slate-400"
                                  )}
                                >
                                  <ChatPreviewSnippet text={msg.replyTo.text} />
                                </p>
                              </div>
                            </div>
                          )}

                          <ChatRichMessage text={msg.text} isOutgoing={isBuyer} />
                        </div>

                        {!groupedWithNext && (
                          <div className="flex items-center gap-1.5 mt-1 px-1">
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {timeStr}
                            </span>
                            {isBuyer &&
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
                            {isBuyer && (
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

                      {/* Desktop Hover Actions (Reply & Delete) — sits on left of buyer bubble, right of seller bubble */}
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
                        {isBuyer && (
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
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick Message Templates Bar */}
        <div className="bg-white dark:bg-[#111111] border-t border-slate-200/70 dark:border-white/[0.07] px-3.5 sm:px-5 py-2 shrink-0">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {QUICK_TEMPLATES.map((tmpl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInputText(tmpl);
                  inputRef.current?.focus();
                }}
                className="text-[11.5px] font-medium bg-slate-100/80 dark:bg-[#1C1C1C] hover:bg-emerald-50 dark:hover:bg-[#00AA5B]/15 hover:text-[#00AA5B] text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/[0.08] px-3 py-1 rounded-full whitespace-nowrap transition-colors shrink-0 cursor-pointer"
              >
                {tmpl}
              </button>
            ))}
          </div>
        </div>

        {/* Message Input Composer Bar */}
        <div className="px-3.5 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-white/[0.07] bg-white dark:bg-[#111111] sticky bottom-0 z-10 shrink-0">
          {!user ? (
            <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25">
              <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                Anda perlu masuk akun terlebih dahulu untuk mengirim pesan.
              </span>
              <Button
                size="sm"
                onClick={() =>
                  router.push(
                    `/login?redirect=/chat/${slugParam}${
                      productIdParam ? `?productId=${productIdParam}` : ""
                    }`
                  )
                }
                className="h-8 px-3 text-xs font-bold rounded-xl bg-[#00AA5B] hover:bg-[#00924E] text-white shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 mr-1" /> Masuk
              </Button>
            </div>
          ) : (
            <div>
              {/* Replying Banner Bar */}
              {replyingTo && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1A] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-1 self-stretch bg-[#00AA5B] rounded-full shrink-0 min-h-[28px]" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#00AA5B]">
                        <Reply className="w-3 h-3 rotate-180" />
                        <span>
                          Membalas{" "}
                          {replyingTo.senderRole === "BUYER" ? "Kamu" : replyingTo.senderName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        <ChatPreviewSnippet text={replyingTo.text} />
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
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-end gap-1.5 bg-slate-100/90 dark:bg-[#1B1B1B] pl-2 pr-1.5 py-1.5 rounded-[22px] border border-slate-200/80 dark:border-white/[0.08] focus-within:border-[#00AA5B]/60 focus-within:bg-white dark:focus-within:bg-[#161616] focus-within:shadow-sm transition-all"
              >
                <ChatEmojiPicker
                  onSelectEmoji={(emoji) => {
                    setInputText((prev) => prev + emoji);
                    inputRef.current?.focus();
                  }}
                  triggerClassName="flex h-8 w-8 rounded-full text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] shrink-0"
                />
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Tulis pesan untuk penjual..."
                  disabled={sending}
                  className="flex-1 min-h-[32px] max-h-32 py-1.5 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 resize-none overflow-y-auto no-scrollbar text-[13.5px] leading-5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 px-1.5 min-w-0"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || sending}
                  aria-label="Kirim pesan"
                  className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95",
                    inputText.trim() && !sending
                      ? "bg-[#00AA5B] hover:bg-[#00924E] text-white shadow-xs cursor-pointer"
                      : "bg-slate-200/80 dark:bg-white/[0.08] text-slate-400 dark:text-slate-500 cursor-not-allowed"
                  )}
                >
                  <Send className="w-3.5 h-3.5 -ml-0.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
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
            <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] text-xs text-slate-700 dark:text-slate-300 line-clamp-3">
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
              <span className="font-semibold text-foreground">{threadToDelete?.shopName}</span>{" "}
              akan dihapus dari daftar Anda. Riwayat di sisi penjual tidak akan terhapus.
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

export default function ShopChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-white dark:bg-[#0A0A0A] flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-[#00AA5B] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ShopChatContent />
    </Suspense>
  );
}
