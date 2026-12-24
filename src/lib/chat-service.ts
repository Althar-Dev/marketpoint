import {
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  getDoc,
  getDocs,
  updateDoc,
  Firestore,
  increment,
  limit,
  where,
} from "firebase/firestore";

export interface ChatProductPreview {
  id: string;
  title: string;
  price: number;
  imageUrl?: string;
  slug?: string;
  category?: string;
}

export interface ChatReplyPreview {
  messageId: string;
  senderName: string;
  senderRole: "BUYER" | "SELLER";
  text: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderRole: "BUYER" | "SELLER";
  senderName: string;
  senderAvatar?: string;
  text: string;
  productPreview?: ChatProductPreview | null;
  replyTo?: ChatReplyPreview | null;
  isRead?: boolean;
  isDeleted?: boolean;
  createdAt: any;
}

export interface ChatThread {
  id: string;
  shopId: string;
  shopSlug: string;
  shopName: string;
  shopLogo?: string;
  buyerId: string;
  buyerName: string;
  buyerAvatar?: string;
  lastMessage: string;
  lastSenderRole?: "BUYER" | "SELLER";
  lastMessageAt?: any;
  unreadByShop?: number;
  unreadByBuyer?: number;
  typingByBuyerAt?: number | null;
  typingByShopAt?: number | null;
  hiddenByBuyer?: boolean;
  hiddenByShop?: boolean;
  deletedByBuyerAt?: any;
  deletedByShopAt?: any;
  createdAt?: any;
}

function getTimestampMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  if (typeof ts === "number") return ts;
  const parsed = new Date(ts).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

export const QUICK_TEMPLATES = [
  "Halo, apakah stok ini masih tersedia?",
  "Bisa diproses dan dikirim hari ini?",
  "Apakah produk ini bergaransi?",
  "Apakah support konsultasi cara pakai?",
];

export function getChatId(shopId: string, buyerId: string): string {
  // Sanitize IDs to avoid path issues
  const s = String(shopId || "shop").replace(/[^a-zA-Z0-9_-]/g, "_");
  const b = String(buyerId || "buyer").replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${s}__${b}`;
}

export async function sendChatMessage(
  db: Firestore,
  params: {
    shopId: string;
    shopSlug: string;
    shopName: string;
    shopLogo?: string;
    buyerId: string;
    buyerName: string;
    buyerAvatar?: string;
    senderId: string;
    senderRole: "BUYER" | "SELLER";
    senderName: string;
    senderAvatar?: string;
    text: string;
    productPreview?: ChatProductPreview | null;
    replyTo?: ChatReplyPreview | null;
  }
) {
  const chatId = getChatId(params.shopId, params.buyerId);
  const chatRef = doc(db, "chats", chatId);
  const messagesRef = collection(db, "chats", chatId, "messages");

  // 1. Create or update chat thread metadata
  await setDoc(
    chatRef,
    {
      id: chatId,
      shopId: params.shopId,
      shopSlug: params.shopSlug,
      shopName: params.shopName,
      shopLogo: params.shopLogo || "",
      buyerId: params.buyerId,
      buyerName: params.buyerName,
      buyerAvatar: params.buyerAvatar || "",
      lastMessage: params.text,
      lastSenderRole: params.senderRole,
      lastMessageAt: serverTimestamp(),
      unreadByShop: params.senderRole === "BUYER" ? increment(1) : 0,
      unreadByBuyer: params.senderRole === "SELLER" ? increment(1) : 0,
      ...(params.senderRole === "BUYER" ? { typingByBuyerAt: null } : { typingByShopAt: null }),
      hiddenByBuyer: false,
      hiddenByShop: false,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

    const sanitizedReplyTo = params.replyTo
      ? {
          messageId: String(params.replyTo.messageId || ""),
          senderName: String(params.replyTo.senderName || "Pengguna"),
          senderRole: (params.replyTo.senderRole || "BUYER") as "BUYER" | "SELLER",
          text: String(params.replyTo.text || ""),
        }
      : null;

    // 2. Add message to messages subcollection
    const msgDoc = await addDoc(messagesRef, {
      chatId,
      senderId: params.senderId,
      senderRole: params.senderRole,
      senderName: params.senderName,
      senderAvatar: params.senderAvatar || "",
      text: params.text,
      productPreview: params.productPreview || null,
      replyTo: sanitizedReplyTo,
      isRead: false,
      createdAt: serverTimestamp(),
    });

    return { chatId, messageId: msgDoc.id };
}

export function subscribeToChatMessages(
  db: Firestore,
  chatId: string,
  onUpdate: (messages: ChatMessage[]) => void,
  onError?: (err: any) => void,
  afterTimestamp?: any
) {
  const messagesRef = collection(db, "chats", chatId, "messages");
  const q = query(messagesRef, orderBy("createdAt", "asc"), limit(100));
  const cutoffMs = getTimestampMs(afterTimestamp);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((d) => {
        const msg = { id: d.id, ...d.data() } as ChatMessage;
        if (cutoffMs > 0) {
          const msgMs = getTimestampMs(msg.createdAt);
          // Keep newly pending local messages (msgMs === 0) and messages strictly after cutoff
          if (msgMs > 0 && msgMs <= cutoffMs) return;
        }
        list.push(msg);
      });
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn("subscribeToChatMessages error:", err);
    }
  );
}

export function subscribeToShopChats(
  db: Firestore,
  shopId: string,
  onUpdate: (threads: ChatThread[]) => void
) {
  const chatsRef = collection(db, "chats");
  const q = query(chatsRef, where("shopId", "==", shopId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatThread[] = [];
      snapshot.forEach((d) => {
        const thread = { id: d.id, ...d.data() } as ChatThread;
        if (thread.hiddenByShop) return;
        list.push(thread);
      });
      list.sort((a, b) => getTimestampMs(b.lastMessageAt) - getTimestampMs(a.lastMessageAt));
      onUpdate(list);
    },
    (err) => {
      console.warn("subscribeToShopChats error:", err);
    }
  );
}

export async function markChatReadByShop(db: Firestore, chatId: string) {
  try {
    const chatRef = doc(db, "chats", chatId);
    const snapDoc = await getDoc(chatRef);
    if (!snapDoc.exists()) return;
    await updateDoc(chatRef, { unreadByShop: 0 });

    // Mark unread messages sent by BUYER as read
    const messagesRef = collection(db, "chats", chatId, "messages");
    const q = query(messagesRef, where("senderRole", "==", "BUYER"), where("isRead", "==", false));
    const snap = await getDocs(q);
    const batchUpdates = snap.docs.map((d) => updateDoc(d.ref, { isRead: true }));
    await Promise.all(batchUpdates);
  } catch (err) {
    console.warn("markChatReadByShop error:", err);
  }
}

export async function markChatUnreadByShop(db: Firestore, chatId: string) {
  try {
    const chatRef = doc(db, "chats", chatId);
    const snapDoc = await getDoc(chatRef);
    if (!snapDoc.exists()) return;
    await updateDoc(chatRef, { unreadByShop: 1 });
  } catch (err) {
    console.warn("markChatUnreadByShop error:", err);
  }
}

export function subscribeToBuyerChats(
  db: Firestore,
  buyerId: string,
  onUpdate: (threads: ChatThread[]) => void
) {
  const chatsRef = collection(db, "chats");
  const q = query(chatsRef, where("buyerId", "==", buyerId));

  return onSnapshot(
    q,
    (snapshot) => {
      const rawList: ChatThread[] = [];
      snapshot.forEach((d) => {
        const thread = { id: d.id, ...d.data() } as ChatThread;
        if (thread.hiddenByBuyer) return;
        rawList.push(thread);
      });
      rawList.sort((a, b) => getTimestampMs(b.lastMessageAt) - getTimestampMs(a.lastMessageAt));

      // Deduplicate by shopSlug (or shopId) so transferred/legacy shop chats never appear twice
      const seenShops = new Set<string>();
      const deduped: ChatThread[] = [];
      for (const thread of rawList) {
        const shopKey = String(thread.shopSlug || thread.shopId || thread.id)
          .trim()
          .toLowerCase();
        if (seenShops.has(shopKey)) continue;
        seenShops.add(shopKey);
        deduped.push(thread);
      }

      onUpdate(deduped);
    },
    (err) => {
      console.warn("subscribeToBuyerChats error:", err);
    }
  );
}

export async function markChatReadByBuyer(db: Firestore, chatId: string) {
  try {
    const chatRef = doc(db, "chats", chatId);
    const snapDoc = await getDoc(chatRef);
    if (!snapDoc.exists()) return;
    await updateDoc(chatRef, { unreadByBuyer: 0 });

    // Mark unread messages sent by SELLER as read
    const messagesRef = collection(db, "chats", chatId, "messages");
    const q = query(messagesRef, where("senderRole", "==", "SELLER"), where("isRead", "==", false));
    const snap = await getDocs(q);
    const batchUpdates = snap.docs.map((d) => updateDoc(d.ref, { isRead: true }));
    await Promise.all(batchUpdates);
  } catch (err) {
    console.warn("markChatReadByBuyer error:", err);
  }
}

export async function setChatTypingStatus(
  db: Firestore,
  chatId: string,
  role: "BUYER" | "SELLER",
  isTyping: boolean
) {
  try {
    const chatRef = doc(db, "chats", chatId);
    const field = role === "BUYER" ? "typingByBuyerAt" : "typingByShopAt";
    await updateDoc(chatRef, {
      [field]: isTyping ? Date.now() : null,
    });
  } catch {
    // Ignore if chat doc does not exist yet
  }
}

export async function softDeleteChatMessage(
  db: Firestore,
  chatId: string,
  messageId: string
) {
  const msgRef = doc(db, "chats", chatId, "messages", messageId);
  await updateDoc(msgRef, {
    isDeleted: true,
    text: "Pesan dihapus",
    replyTo: null,
    deletedAt: serverTimestamp(),
  });

  // Sync parent thread's lastMessage if this was the latest message
  try {
    const chatRef = doc(db, "chats", chatId);
    const messagesRef = collection(db, "chats", chatId, "messages");
    const latestSnap = await getDocs(
      query(messagesRef, orderBy("createdAt", "desc"), limit(1))
    );

    if (!latestSnap.empty && latestSnap.docs[0].id === messageId) {
      await updateDoc(chatRef, {
        lastMessage: "Pesan dihapus",
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("softDeleteChatMessage sync error:", err);
  }
}

export async function deleteChatMessage(
  db: Firestore,
  chatId: string,
  messageId: string
) {
  const msgRef = doc(db, "chats", chatId, "messages", messageId);
  await deleteDoc(msgRef);

  // Sync parent thread's lastMessage with the newest remaining message
  try {
    const chatRef = doc(db, "chats", chatId);
    const messagesRef = collection(db, "chats", chatId, "messages");
    const latestSnap = await getDocs(
      query(messagesRef, orderBy("createdAt", "desc"), limit(1))
    );

    if (!latestSnap.empty) {
      const latest = latestSnap.docs[0].data();
      await updateDoc(chatRef, {
        lastMessage: latest.text || "",
        lastMessageAt: latest.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(chatRef, {
        lastMessage: "",
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("deleteChatMessage sync error:", err);
  }
}

export async function deleteChatThread(
  db: Firestore,
  chatId: string,
  role?: "BUYER" | "SELLER"
) {
  const chatRef = doc(db, "chats", chatId);

  // Per-side soft delete (like WhatsApp/Tokopedia): only hides & clears history for the deleting party
  if (role === "BUYER") {
    const snap = await getDoc(chatRef);
    if (!snap.exists()) return;
    await updateDoc(chatRef, {
      hiddenByBuyer: true,
      deletedByBuyerAt: Timestamp.now(),
      unreadByBuyer: 0,
    });
    return;
  }

  if (role === "SELLER") {
    const snap = await getDoc(chatRef);
    if (!snap.exists()) return;
    await updateDoc(chatRef, {
      hiddenByShop: true,
      deletedByShopAt: Timestamp.now(),
      unreadByShop: 0,
    });
    return;
  }

  // Fallback hard delete if no role specified
  const messagesRef = collection(db, "chats", chatId, "messages");
  const snap = await getDocs(messagesRef);

  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 450) {
    const batch = writeBatch(db);
    docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }

  await deleteDoc(chatRef);
}



