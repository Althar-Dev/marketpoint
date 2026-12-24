"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useUser, useFirestore } from "@/firebase";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  writeBatch,
  Firestore,
} from "firebase/firestore";

export interface CartItem {
  key: string; // `${productId}__${sanitizedVariant}`
  productId: string;
  title: string;
  slug: string;
  imageUrl: string;
  price: number; // Effective unit price (flash sale or base price)
  originalPrice?: number | null; // Normal/strikethrough price if discounted
  quantity: number;
  variantName?: string;
  stockType: "REUSABLE" | "SINGLE_USE";
  stockCount: number;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopLogoUrl?: string;
  shopIsVerified?: boolean;
  shopIsOfficial?: boolean;
  selected: boolean;
  addedAt: number;
}

export type AddCartItemInput = Omit<CartItem, "key" | "selected" | "addedAt">;

export const CART_STORAGE_KEY = "mp_cart_v1";
export const CART_EVENT_NAME = "mp-cart-change";

export function getCartKey(productId: string | number, variantName?: string): string {
  const pid = String(productId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  const variant = String(variantName || "default")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
  return `${pid}__${variant || "default"}`;
}

export function loadCartItems(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.productId && item.key);
  } catch {
    return [];
  }
}

export function saveCartItems(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CART_EVENT_NAME, { detail: items }));
  } catch {
    // ignore storage quota errors
  }
}

function clampQuantity(qty: number, stockType: "REUSABLE" | "SINGLE_USE", stockCount: number): number {
  const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
  if (stockType === "REUSABLE") return Math.min(999, safeQty);
  const maxStock = Math.max(1, Number(stockCount) || 1);
  return Math.min(maxStock, safeQty);
}

/**
 * Adds an item to cart (localStorage immediately + optional Firestore sync if user & db provided).
 * Merges quantity if same productId + variantName already exists.
 */
export function addCartItem(
  input: AddCartItemInput,
  options?: { userId?: string | null; db?: Firestore | null }
): CartItem[] {
  const key = getCartKey(input.productId, input.variantName);
  const current = loadCartItems();
  const existingIdx = current.findIndex((i) => i.key === key);

  let nextItems: CartItem[];
  let upserted: CartItem;

  if (existingIdx >= 0) {
    const existing = current[existingIdx];
    const nextQty = clampQuantity(
      existing.quantity + (Number(input.quantity) || 1),
      input.stockType || existing.stockType,
      input.stockCount ?? existing.stockCount
    );
    upserted = {
      ...existing,
      ...input,
      key,
      quantity: nextQty,
      selected: true,
      addedAt: Date.now(),
    };
    nextItems = [...current];
    nextItems[existingIdx] = upserted;
  } else {
    upserted = {
      ...input,
      key,
      quantity: clampQuantity(input.quantity, input.stockType, input.stockCount),
      selected: true,
      addedAt: Date.now(),
    };
    nextItems = [upserted, ...current];
  }

  saveCartItems(nextItems);

  // Best-effort Firestore sync (silently ignored if rules not yet published or offline)
  if (options?.userId && options?.db) {
    setDoc(doc(options.db, "users", options.userId, "cart", key), {
      ...upserted,
      originalPrice: upserted.originalPrice ?? null,
      variantName: upserted.variantName ?? "",
      shopLogoUrl: upserted.shopLogoUrl ?? "",
    }).catch(() => {});
  }

  return nextItems;
}

export function useCart() {
  const { user } = useUser();
  const db = useFirestore();
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  // Load initial localStorage cart + listen to in-tab & cross-tab updates
  useEffect(() => {
    setItems(loadCartItems());
    setReady(true);

    const handleLocalUpdate = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        setItems(detail);
      } else {
        setItems(loadCartItems());
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === CART_STORAGE_KEY) {
        setItems(loadCartItems());
      }
    };

    window.addEventListener(CART_EVENT_NAME, handleLocalUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(CART_EVENT_NAME, handleLocalUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Optional real-time Firestore sync when logged in (falls back seamlessly to localStorage if rules deny)
  useEffect(() => {
    if (!user?.uid || !db) return;

    const unsub = onSnapshot(
      collection(db, "users", user.uid, "cart"),
      (snap) => {
        if (snap.empty) {
          // If Firestore is empty but localStorage has items, push local items up (guest -> login merge)
          const local = loadCartItems();
          if (local.length > 0) {
            const batch = writeBatch(db);
            local.forEach((item) => {
              batch.set(doc(db, "users", user.uid, "cart", item.key), {
                ...item,
                originalPrice: item.originalPrice ?? null,
                variantName: item.variantName ?? "",
                shopLogoUrl: item.shopLogoUrl ?? "",
              });
            });
            batch.commit().catch(() => {});
          }
          return;
        }

        const remoteItems: CartItem[] = snap.docs
          .map((d) => {
            const data = d.data() as CartItem;
            return {
              ...data,
              key: d.id,
              quantity: clampQuantity(
                data.quantity,
                data.stockType || "REUSABLE",
                Number(data.stockCount || 0)
              ),
              selected: data.selected !== false,
            };
          })
          .sort((a, b) => Number(b.addedAt || 0) - Number(a.addedAt || 0));

        setItems(remoteItems);
        saveCartItems(remoteItems);
      },
      () => {
        // Silently ignore permission errors before firestore.rules is published
      }
    );

    return () => unsub();
  }, [user?.uid, db]);

  const syncUpsert = useCallback(
    (item: CartItem) => {
      if (!user?.uid || !db) return;
      setDoc(doc(db, "users", user.uid, "cart", item.key), {
        ...item,
        originalPrice: item.originalPrice ?? null,
        variantName: item.variantName ?? "",
        shopLogoUrl: item.shopLogoUrl ?? "",
      }).catch(() => {});
    },
    [user?.uid, db]
  );

  const syncDelete = useCallback(
    (keys: string[]) => {
      if (!user?.uid || !db || keys.length === 0) return;
      if (keys.length === 1) {
        deleteDoc(doc(db, "users", user.uid, "cart", keys[0])).catch(() => {});
        return;
      }
      const batch = writeBatch(db);
      keys.forEach((k) => batch.delete(doc(db, "users", user.uid, "cart", k)));
      batch.commit().catch(() => {});
    },
    [user?.uid, db]
  );

  const addItem = useCallback(
    (input: AddCartItemInput) => {
      const next = addCartItem(input, { userId: user?.uid, db });
      setItems(next);
      return next;
    },
    [user?.uid, db]
  );

  const updateQuantity = useCallback(
    (key: string, quantity: number) => {
      const current = loadCartItems();
      const idx = current.findIndex((i) => i.key === key);
      if (idx < 0) return;
      const target = current[idx];
      const nextQty = clampQuantity(quantity, target.stockType, target.stockCount);
      const updated: CartItem = { ...target, quantity: nextQty };
      const next = [...current];
      next[idx] = updated;
      setItems(next);
      saveCartItems(next);
      syncUpsert(updated);
    },
    [syncUpsert]
  );

  const removeItem = useCallback(
    (key: string) => {
      const next = loadCartItems().filter((i) => i.key !== key);
      setItems(next);
      saveCartItems(next);
      syncDelete([key]);
    },
    [syncDelete]
  );

  const removeSelected = useCallback(() => {
    const current = loadCartItems();
    const removedKeys = current.filter((i) => i.selected).map((i) => i.key);
    const next = current.filter((i) => !i.selected);
    setItems(next);
    saveCartItems(next);
    syncDelete(removedKeys);
  }, [syncDelete]);

  const toggleSelect = useCallback(
    (key: string) => {
      const current = loadCartItems();
      const idx = current.findIndex((i) => i.key === key);
      if (idx < 0) return;
      const updated: CartItem = { ...current[idx], selected: !current[idx].selected };
      const next = [...current];
      next[idx] = updated;
      setItems(next);
      saveCartItems(next);
      syncUpsert(updated);
    },
    [syncUpsert]
  );

  const toggleSelectShop = useCallback(
    (shopKey: string, selected: boolean) => {
      const current = loadCartItems();
      const changed: CartItem[] = [];
      const next = current.map((i) => {
        const key = String(i.shopSlug || i.shopId).toLowerCase();
        if (key === shopKey.toLowerCase()) {
          const updated = { ...i, selected };
          changed.push(updated);
          return updated;
        }
        return i;
      });
      setItems(next);
      saveCartItems(next);
      changed.forEach(syncUpsert);
    },
    [syncUpsert]
  );

  const toggleSelectAll = useCallback(
    (selected: boolean) => {
      const current = loadCartItems();
      const next = current.map((i) => ({ ...i, selected }));
      setItems(next);
      saveCartItems(next);
      next.forEach(syncUpsert);
    },
    [syncUpsert]
  );

  const clearCart = useCallback(() => {
    const keys = loadCartItems().map((i) => i.key);
    setItems([]);
    saveCartItems([]);
    syncDelete(keys);
  }, [syncDelete]);

  const derived = useMemo(() => {
    const itemCount = items.length;
    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
    const selectedItems = items.filter((i) => i.selected);
    const selectedQuantity = selectedItems.reduce((sum, i) => sum + i.quantity, 0);
    const selectedSubtotal = selectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const selectedOriginalTotal = selectedItems.reduce((sum, i) => {
      const orig = i.originalPrice && i.originalPrice > i.price ? i.originalPrice : i.price;
      return sum + orig * i.quantity;
    }, 0);
    const selectedSavings = Math.max(0, selectedOriginalTotal - selectedSubtotal);
    const allSelected = items.length > 0 && selectedItems.length === items.length;
    const cartSubtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    return {
      itemCount,
      totalQuantity,
      selectedItems,
      selectedQuantity,
      selectedSubtotal,
      selectedOriginalTotal,
      selectedSavings,
      allSelected,
      cartSubtotal,
    };
  }, [items]);

  return {
    items,
    ready,
    ...derived,
    addItem,
    updateQuantity,
    removeItem,
    removeSelected,
    toggleSelect,
    toggleSelectShop,
    toggleSelectAll,
    clearCart,
  };
}
