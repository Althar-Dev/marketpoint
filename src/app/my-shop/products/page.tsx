"use client";

import { useState, useEffect, useMemo } from "react";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { useMerchantShop } from "@/context/merchant-context";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Icon } from "@iconify/react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Trash2, Globe, FileText, Image as ImageIcon, CheckCircle2, Repeat, Key, Award, Layers, X, Upload, MoreVertical, Pencil, Crown, AlertCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string;
}

interface ProductVariantItem {
  id: string;
  name: string;
  price: number;
  fileUrl?: string;
  stockCount?: number;
  licenseKeys?: string[];
  licenseKeysText?: string;
}

interface ProductItem {
  id: string;
  title: string;
  slug: string;
  categoryId?: number;
  categoryName?: string;
  shortDescription?: string;
  description?: string;
  demoUrl?: string;
  price: number;
  discountPrice?: number | null;
  stockType: "REUSABLE" | "SINGLE_USE";
  stockCount: number;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
  attributes?: {
    variants?: ProductVariantItem[];
    [key: string]: any;
  };
  salesCount: number;
  ratingAvg: number;
  images: Array<{ imageUrl: string }>;
  files: Array<{ fileName: string; fileUrl: string; fileSize?: number }>;
  licenseKeys?: string[];
  createdAt?: string;
}

interface FormImageItem {
  id: string;
  file?: File;
  previewUrl: string;
}

export default function MerchantProductsPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modal State
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showQuotaExceededDialog, setShowQuotaExceededDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [productToDelete, setProductToDelete] = useState<ProductItem | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  // Subscription & Quota State
  const [shopSubscription, setShopSubscription] = useState<{
    planId: "free" | "plus" | "pro" | "prime";
    planName: string;
    maxProducts: number;
    commissionRate?: number;
  } | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formShortDesc, setFormShortDesc] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formStockType, setFormStockType] = useState<"REUSABLE" | "SINGLE_USE">("REUSABLE");
  const [formStockCount, setFormStockCount] = useState("10");
  const [formLicenseKeysText, setFormLicenseKeysText] = useState("");
  const [formDemoUrl, setFormDemoUrl] = useState("");
  const [formImages, setFormImages] = useState<FormImageItem[]>([]);
  const [formVariants, setFormVariants] = useState<ProductVariantItem[]>([
    { id: Math.random().toString(36).substring(7), name: "Default", price: 0, fileUrl: "" }
  ]);

  const handleAddVariant = () => {
    setFormVariants((prev) => [
      ...prev,
      { id: Math.random().toString(36).substring(7), name: "", price: 0, fileUrl: "", licenseKeysText: "" },
    ]);
  };

  const handleUpdateVariant = (index: number, field: "name" | "price" | "fileUrl" | "licenseKeysText", value: any) => {
    setFormVariants((prev) => {
      const updated = [...prev];
      if (field === "price") {
        updated[index] = { ...updated[index], price: Number(value) || 0 };
      } else if (field === "fileUrl") {
        updated[index] = { ...updated[index], fileUrl: String(value || "") };
      } else if (field === "licenseKeysText") {
        updated[index] = { ...updated[index], licenseKeysText: String(value || "") };
      } else {
        updated[index] = { ...updated[index], name: String(value || "") };
      }
      return updated;
    });
  };

  const handleRemoveVariant = (index: number) => {
    setFormVariants((prev) => prev.filter((_, idx) => idx !== index));
  };

  const {
    shopId,
    shop,
    loading: shopLoading,
    isOwner,
    isStaff,
    staffRole,
    staffPermissions,
    isAdmin,
    isFullAdminUnlock,
    effectiveFeatures,
  } = useMerchantShop();
  const activeShopId = shopId || user?.uid;

  const canManageProducts = isOwner || staffRole === "CO_OWNER" || !!staffPermissions?.products;

  const shopRef = useMemoFirebase(() => {
    if (!activeShopId) return null;
    return doc(db, "shops", activeShopId);
  }, [db, activeShopId]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch Categories
  useEffect(() => {
    fetchCategories();
  }, []);

  // Fetch Products & Subscription when activeShopId is available
  useEffect(() => {
    if (activeShopId && user) {
      fetchProducts(activeShopId);
      fetchSubscription(activeShopId);
    }
  }, [activeShopId, user]);

  const fetchSubscription = async (sid: string) => {
    try {
      const res = await fetch(`/api/subscription?shopId=${sid}`);
      const data = await res.json();
      if (res.ok && data.subscription) {
        setShopSubscription(data.subscription);
      }
    } catch (err) {
      console.warn("Gagal mengambil status langganan toko:", err);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch("/api/products?categories=true");
      const data = await res.json();
      if (res.ok && data.categories) {
        const sorted = [...data.categories].sort((a: any, b: any) => {
          if (a.name?.toLowerCase() === "lainnya" || a.slug === "lainnya") return 1;
          if (b.name?.toLowerCase() === "lainnya" || b.slug === "lainnya") return -1;
          return (a.id || 0) - (b.id || 0);
        });
        setCategories(sorted);
        if (sorted.length > 0) {
          setFormCategoryId(String(sorted[0].id));
        }
      }
    } catch (err) {
      console.error("Gagal mengambil kategori:", err);
    }
  };

  const fetchProducts = async (shopId: string) => {
    setIsLoadingProducts(true);
    try {
      const token = user ? await user.getIdToken() : "";
      const res = await fetch(`/api/products?shopId=${shopId}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (res.ok && data.products) {
        setProducts(data.products);
      }
    } catch (err) {
      console.error("Gagal mengambil data produk:", err);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  const normalizeAndCompressImage = async (file: File): Promise<File> => {
    // Always clone into an in-memory File immediately so Android/iOS content:// gallery handles never expire (prevents "Failed to fetch" on mobile)
    const lowerName = (file.name || "photo.jpg").toLowerCase();
    const isGifOrSvg = file.type === "image/gif" || file.type === "image/svg+xml" || lowerName.endsWith(".gif") || lowerName.endsWith(".svg");

    if (isGifOrSvg) {
      const buf = await file.arrayBuffer();
      const ext = lowerName.endsWith(".gif") ? "gif" : "svg";
      return new File([buf], `product_${Date.now()}.${ext}`, { type: file.type || `image/${ext}` });
    }

    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new window.Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("decode_failed"));
          el.src = objectUrl;
        });

        const MAX_DIM = 1600;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no_canvas_ctx");
        ctx.drawImage(img, 0, 0, width, height);

        const usePng = file.type === "image/png" && file.size <= 500 * 1024;
        const mime = usePng ? "image/png" : "image/jpeg";
        const ext = usePng ? "png" : "jpg";

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, mime, usePng ? undefined : 0.85)
        );
        if (!blob) throw new Error("toBlob_failed");

        return new File([blob], `product_${Date.now()}.${ext}`, { type: mime });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fallback: copy raw bytes into memory so file handle stays valid
      const buf = await file.arrayBuffer();
      const mimeToExt: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
      };
      const ext = mimeToExt[file.type] || "jpg";
      return new File([buf], `product_${Date.now()}.${ext}`, { type: file.type || "image/jpeg" });
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (formImages.length >= 3) {
      toast({ variant: "destructive", title: "Batas Foto Tercapai", description: "Maksimal 3 foto produk yang diperbolehkan." });
      return;
    }

    const MAX_RAW_BYTES = 15 * 1024 * 1024; // Accept up to 15MB raw HP camera photo, then compress automatically
    if (file.size > MAX_RAW_BYTES) {
      toast({
        variant: "destructive",
        title: "Ukuran Gambar Terlalu Besar",
        description: `Ukuran file ${(file.size / (1024 * 1024)).toFixed(1)}MB melebihi batas maksimal 15MB.`,
      });
      return;
    }

    try {
      const readyFile = await normalizeAndCompressImage(file);
      const previewUrl = URL.createObjectURL(readyFile);
      const newItem: FormImageItem = {
        id: Math.random().toString(36).substring(7),
        file: readyFile,
        previewUrl,
      };
      setFormImages((prev) => [...prev, newItem]);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal Membaca Foto",
        description: "Format foto tidak didukung atau gagal dibaca. Coba pilih foto JPG/PNG lain.",
      });
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setFormImages((prev) => {
      const itemToRemove = prev[indexToRemove];
      if (itemToRemove && itemToRemove.file && itemToRemove.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(itemToRemove.previewUrl);
      }
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const handleEditProduct = (prod: ProductItem) => {
    setEditingProduct(prod);
    setFormTitle(prod.title || "");
    setFormPrice(String(prod.price || 0));
    setFormShortDesc(prod.shortDescription || "");
    setFormDesc(prod.description || "");
    setFormStockType(prod.stockType || "REUSABLE");
    setFormStockCount(String(prod.stockCount || 10));
    setFormLicenseKeysText(
      Array.isArray(prod.licenseKeys) ? prod.licenseKeys.join("\n") : ""
    );
    setFormDemoUrl(prod.demoUrl || "");
    setFormImages(
      (prod.images || []).map((img) => ({
        id: Math.random().toString(36).substring(7),
        previewUrl: img.imageUrl,
      }))
    );
    if (prod.categoryId) {
      setFormCategoryId(String(prod.categoryId));
    } else if (categories.length > 0) {
      setFormCategoryId(String(categories[0].id));
    }

    if (prod.attributes?.variants && Array.isArray(prod.attributes.variants) && prod.attributes.variants.length > 0) {
      const hasPerVariantKeys = prod.attributes.variants.some(
        (v: any) => Array.isArray(v.licenseKeys) && v.licenseKeys.length > 0
      );
      setFormVariants(
        prod.attributes.variants.map((v: any, idx: number) => ({
          id: v.id || Math.random().toString(36).substring(7),
          name: v.name || "Default",
          price: Number(v.price) || 0,
          fileUrl: v.fileUrl || "",
          stockCount: v.stockCount !== undefined ? Number(v.stockCount) : undefined,
          licenseKeysText: Array.isArray(v.licenseKeys)
            ? v.licenseKeys.join("\n")
            : (!hasPerVariantKeys && idx === 0 && Array.isArray(prod.licenseKeys)
              ? prod.licenseKeys.join("\n")
              : ""),
        }))
      );
    } else {
      setFormVariants([
        {
          id: Math.random().toString(36).substring(7),
          name: "Default",
          price: Number(prod.price) || 0,
          fileUrl: prod.files?.[0]?.fileUrl || "",
          stockCount: prod.stockCount,
          licenseKeysText: Array.isArray(prod.licenseKeys) ? prod.licenseKeys.join("\n") : "",
        },
      ]);
    }

    // Delay opening dialog slightly so Radix DropdownMenu releases pointer-events lock
    setTimeout(() => {
      document.body.style.pointerEvents = "";
      setShowAddDialog(true);
    }, 50);
  };

  const isFormValid = useMemo(() => {
    if (!formTitle.trim() || formTitle.trim().length < 3) return false;
    if (!formCategoryId) return false;
    if (!formDesc.trim() || formDesc.length > 10000) return false;
    if (formImages.length === 0) return false;
    if (formVariants.length === 0) return false;

    for (const v of formVariants) {
      if (!v.name || !v.name.trim()) return false;
      if (
        v.price === undefined ||
        v.price === null ||
        String(v.price).trim() === "" ||
        isNaN(Number(v.price)) ||
        Number(v.price) < 0
      ) return false;
      if (formStockType === "REUSABLE" && (!v.fileUrl || !v.fileUrl.trim())) return false;
    }

    if (formStockType === "SINGLE_USE" && !editingProduct) {
      const totalVariantLines = formVariants.reduce((sum, v) => {
        const lines = (v.licenseKeysText || "")
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        return sum + lines.length;
      }, 0);
      if (totalVariantLines === 0) return false;
    }

    return true;
  }, [
    formTitle,
    formCategoryId,
    formDesc,
    formImages,
    formVariants,
    formStockType,
    editingProduct,
  ]);

  const handleCreateProduct = async () => {
    if (!user) return;

    const isEditMode = Boolean(editingProduct);

    if (!formTitle.trim() || formTitle.trim().length < 3) {
      toast({ variant: "destructive", title: "Judul Produk Wajib Diisi", description: "Masukkan judul produk minimal 3 karakter." });
      return;
    }

    if (!formCategoryId) {
      toast({ variant: "destructive", title: "Pilih Kategori", description: "Pilih kategori produk terlebih dahulu." });
      return;
    }

    if (!formDesc.trim()) {
      toast({
        variant: "destructive",
        title: "Deskripsi Produk Wajib Diisi",
        description: "Tuliskan deskripsi penjelasan produk digital Anda (maksimal 10.000 karakter).",
      });
      return;
    }

    if (formImages.length === 0) {
      toast({
        variant: "destructive",
        title: "Foto Produk Wajib Unggah",
        description: "Unggah setidaknya 1 foto produk digital Anda.",
      });
      return;
    }

    if (formVariants.length === 0) {
      toast({
        variant: "destructive",
        title: "Varian Produk Wajib Diisi",
        description: "Minimal 1 varian produk harus ditambahkan.",
      });
      return;
    }

    for (let i = 0; i < formVariants.length; i++) {
      const v = formVariants[i];
      if (!v.name || !v.name.trim()) {
        toast({
          variant: "destructive",
          title: "Nama Varian Wajib Diisi",
          description: `Masukkan nama varian untuk Varian #${i + 1}.`,
        });
        return;
      }
      if (v.price === undefined || v.price === null || String(v.price).trim() === "" || isNaN(Number(v.price)) || Number(v.price) < 0) {
        toast({
          variant: "destructive",
          title: "Harga Varian Wajib Diisi",
          description: `Masukkan harga yang valid untuk Varian #${i + 1} ("${v.name || "Default"}").`,
        });
        return;
      }
      if (formStockType === "REUSABLE" && (!v.fileUrl || !v.fileUrl.trim())) {
        toast({
          variant: "destructive",
          title: "URL Link Digital Wajib Diisi",
          description: `Masukkan URL link file/data digital untuk Varian #${i + 1} ("${v.name}").`,
        });
        return;
      }
    }

    const validVariants = formVariants
      .filter((v) => v.name.trim().length > 0 && v.price >= 0)
      .map((v) => {
        const variantLines = (v.licenseKeysText || "")
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        return {
          id: v.id,
          name: v.name.trim(),
          price: Number(v.price),
          fileUrl: (v.fileUrl || "").trim(),
          stockCount: formStockType === "SINGLE_USE" ? variantLines.length : 9999,
          ...(formStockType === "SINGLE_USE" ? { licenseKeys: variantLines } : {}),
        };
      });

    const singleUseLines = validVariants.flatMap((v) => v.licenseKeys || []);

    if (formStockType === "SINGLE_USE" && singleUseLines.length === 0 && !editingProduct) {
      toast({
        variant: "destructive",
        title: "Stok Akun Wajib Diisi",
        description: "Masukkan setidaknya 1 baris akun/lisensi pada salah satu varian.",
      });
      return;
    }

    if (validVariants.length === 0) {
      toast({
        variant: "destructive",
        title: "Varian Produk Wajib Diisi",
        description: "Minimal 1 varian produk harus diisi dengan nama dan harga.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Upload new image files sequentially so mobile connections never choke
      const uploadedUrls: string[] = [];
      for (const imgItem of formImages) {
        if (!imgItem.file) {
          uploadedUrls.push(imgItem.previewUrl);
          continue;
        }
        const formData = new FormData();
        formData.append("file", imgItem.file, imgItem.file.name || `product_${Date.now()}.jpg`);
        formData.append("type", "products");

        const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
        const rawText = await uploadRes.text();
        let uploadData: any = {};
        try {
          uploadData = JSON.parse(rawText);
        } catch {
          if (uploadRes.status === 413) {
            throw new Error("Ukuran foto terlalu besar untuk server. Coba pilih foto yang lebih kecil.");
          }
          throw new Error(`Gagal mengunggah foto (HTTP ${uploadRes.status}).`);
        }
        if (!uploadRes.ok || !uploadData.url) {
          throw new Error(uploadData.error || "Gagal mengunggah foto produk.");
        }
        uploadedUrls.push(uploadData.url as string);
      }

      const url = "/api/products";
      const method = isEditMode ? "PUT" : "POST";

      const variantFiles = validVariants
        .filter((v) => v.fileUrl && v.fileUrl.length > 0)
        .map((v) => ({ fileName: `${v.name}.zip`, fileUrl: v.fileUrl }));

      const payload: any = {
        shopId: activeShopId,
        categoryId: Number(formCategoryId),
        title: formTitle.trim(),
        price: validVariants[0]?.price || 0,
        shortDescription: formShortDesc.trim(),
        description: formDesc.trim(),
        stockType: formStockType,
        stockCount: formStockType === "SINGLE_USE" ? (singleUseLines.length || Number(formStockCount) || 0) : (Number(formStockCount) || 9999),
        demoUrl: formDemoUrl.trim(),
        images: uploadedUrls.length > 0 ? uploadedUrls : ["https://cdn.marketpoint.id/marketpointid.png"],
        files: formStockType === "REUSABLE" ? variantFiles : [],
        licenseKeys: formStockType === "SINGLE_USE" && singleUseLines.length > 0 ? singleUseLines : undefined,
        attributes: {
          ...(editingProduct?.attributes || {}),
          variants: validVariants,
        },
        isAdmin: isFullAdminUnlock,
      };

      if (isEditMode && editingProduct) {
        payload.id = editingProduct.id;
      }

      const token = user ? await user.getIdToken() : "";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Gagal ${isEditMode ? "memperbarui" : "menambahkan"} produk.`);
      }

      toast({
        title: isEditMode ? "Produk Berhasil Diperbarui!" : "Produk Berhasil Dibuat!",
        description: `Produk "${formTitle}" telah tersimpan.`,
      });

      setShowAddDialog(false);
      resetForm();
      if (activeShopId) fetchProducts(activeShopId);
    } catch (err: any) {
      toast({ variant: "destructive", title: isEditMode ? "Gagal Update Produk" : "Gagal Membuat Produk", description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDeleteDialog = (product: ProductItem) => {
    setTimeout(() => {
      document.body.style.pointerEvents = "";
      setProductToDelete(product);
    }, 50);
  };

  const handleConfirmDelete = async () => {
    if (!user || !productToDelete) return;
    setIsDeletingProduct(true);
    try {
      const token = user ? await user.getIdToken() : "";
      const res = await fetch(`/api/products?id=${productToDelete.id}&shopId=${activeShopId}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (res.ok) {
        // Also clean up any stale references to this product in shop's Firestore flashSales & vouchers
        if (db && activeShopId) {
          try {
            const shopRef = doc(db, "shops", activeShopId);
            const shopSnap = await getDoc(shopRef);
            if (shopSnap.exists()) {
              const shopData = shopSnap.data();
              const deletedId = String(productToDelete.id);
              const patch: Record<string, any> = {};

              if (Array.isArray(shopData?.flashSales)) {
                let fsChanged = false;
                const cleanedFlashSales = shopData.flashSales.map((fs: any) => {
                  if (!fs || !Array.isArray(fs.items)) return fs;
                  const nextItems = fs.items.filter(
                    (it: any) => String(it?.productId) !== deletedId
                  );
                  if (nextItems.length !== fs.items.length) fsChanged = true;
                  return { ...fs, items: nextItems };
                });
                if (fsChanged) patch.flashSales = cleanedFlashSales;
              }

              if (Array.isArray(shopData?.vouchers)) {
                let vChanged = false;
                const cleanedVouchers = shopData.vouchers.map((v: any) => {
                  if (!v || !Array.isArray(v.applicableProductIds)) return v;
                  const nextIds = v.applicableProductIds.filter(
                    (pid: any) => String(pid) !== deletedId
                  );
                  if (nextIds.length !== v.applicableProductIds.length) {
                    vChanged = true;
                    return { ...v, applicableProductIds: nextIds };
                  }
                  return v;
                });
                if (vChanged) patch.vouchers = cleanedVouchers;
              }

              if (Object.keys(patch).length > 0) {
                await updateDoc(shopRef, patch);
              }
            }
          } catch (cleanupErr) {
            console.warn("[PRODUCT DELETE FIRESTORE CLEANUP WARN]", cleanupErr);
          }
        }

        toast({ title: "Produk Berhasil Dihapus", description: `Produk "${productToDelete.title}" beserta seluruh gambar & file terkait telah dihapus permanen.` });
        setProductToDelete(null);
        if (activeShopId) fetchProducts(activeShopId);
      } else {
        const data = await res.json();
        throw new Error(data.error || "Gagal menghapus produk.");
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Gagal Hapus Produk", description: err.message });
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const resetForm = () => {
    formImages.forEach((img) => {
      if (img.file && img.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(img.previewUrl);
      }
    });
    setEditingProduct(null);
    setFormTitle("");
    setFormPrice("");
    setFormShortDesc("");
    setFormDesc("");
    setFormStockType("REUSABLE");
    setFormStockCount("10");
    setFormLicenseKeysText("");
    setFormDemoUrl("");
    setFormImages([]);
    setFormVariants([
      { id: Math.random().toString(36).substring(7), name: "Default", price: 0, fileUrl: "" }
    ]);
  };

  const filteredProducts = products.filter((p) => {
    const matchQuery = p.title.toLowerCase().includes(searchQuery.toLowerCase()) || (p.categoryName || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === "ALL" || p.status === statusFilter;
    return matchQuery && matchStatus;
  });

  const activeCount = products.filter((p) => p.status === "ACTIVE").length;
  const outOfStockCount = products.filter((p) => p.stockType === "SINGLE_USE" && p.stockCount === 0).length;
  const totalSalesCount = products.reduce((sum, p) => sum + Number(p.salesCount || 0), 0);

  // Quota & Plan details dynamically sourced from Merchant Context
  const activePlanId = (effectiveFeatures.planId || "free") as "free" | "plus" | "pro" | "prime";
  const activePlanName = effectiveFeatures.planName;
  const maxProductsLimit = effectiveFeatures.maxProducts;

  const totalProductsCount = products.length;
  const isUnlimited = maxProductsLimit === -1;
  const isQuotaFull = !isUnlimited && totalProductsCount >= maxProductsLimit;
  const quotaPercentage = isUnlimited ? 0 : Math.min(100, Math.round((totalProductsCount / maxProductsLimit) * 100));

  const handleOpenAddProduct = () => {
    if (isQuotaFull) {
      setShowQuotaExceededDialog(true);
      return;
    }
    resetForm();
    setShowAddDialog(true);
  };

  if (!mounted || authLoading || shopLoading) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="hidden sm:flex justify-between items-center">
            <Skeleton className="h-8 w-44 rounded-xl" />
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-[360px] w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">

        {/* Header Section */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:flex flex-col space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
                Manajemen Produk Digital
              </h1>
              <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px] px-2 py-0.5 tabular-nums">
                {products.length} Produk
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Kelola inventaris, harga, dan ketersediaan produk digital Anda.
            </p>
          </div>

          {/* Mobile compact counter pill */}
          <div className="flex sm:hidden items-center gap-2">
            <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px] px-2.5 py-1 rounded-xl tabular-nums">
              {products.length} Produk
            </Badge>
          </div>

          <div className="flex gap-2">
            {canManageProducts ? (
              <Button
                onClick={handleOpenAddProduct}
                className={cn(
                  "h-9 px-4 rounded-xl font-bold text-white text-xs gap-1.5 shadow-xs active:scale-[0.98] transition-all cursor-pointer",
                  isQuotaFull
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-[#00AA5B] hover:bg-[#00AA5B]/90"
                )}
              >
                <Plus className="w-4 h-4" /> Tambah Produk
              </Button>
            ) : (
              <Badge variant="outline" className="h-9 px-3 text-[11px] font-semibold text-muted-foreground bg-neutral-50 dark:bg-[#141414] border-dashed">
                Mode Hanya Lihat (Read-Only)
              </Badge>
            )}
          </div>
        </div>

        {/* Product Quota & Plan Status Card */}
        <Card className={cn(
          "border rounded-2xl overflow-hidden transition-all shadow-xs bg-white dark:bg-[#141414]",
          isQuotaFull
            ? "border-rose-300/80 dark:border-rose-500/35"
            : quotaPercentage >= 80
              ? "border-amber-300/80 dark:border-amber-500/35"
              : "border-border/70 dark:border-white/[0.08]"
        )}>
          <CardContent className="p-4 sm:p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className={cn(
                  "p-2.5 rounded-xl border shrink-0 flex items-center justify-center",
                  activePlanId === "prime"
                    ? "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20 text-amber-600 dark:text-amber-400"
                    : activePlanId === "pro"
                      ? "bg-purple-50 dark:bg-purple-500/10 border-purple-200/70 dark:border-purple-500/20 text-purple-600 dark:text-purple-400"
                      : activePlanId === "plus"
                        ? "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20 text-blue-600 dark:text-blue-400"
                        : "bg-neutral-100 dark:bg-white/[0.06] border-border/70 dark:border-white/[0.08] text-muted-foreground"
                )}>
                  {activePlanId === "prime" ? (
                    <Crown className="w-5 h-5" />
                  ) : activePlanId === "pro" ? (
                    <Award className="w-5 h-5" />
                  ) : (
                    <Layers className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-headline font-bold text-foreground tracking-tight">
                      Kuota Produk Toko
                    </span>
                    <Badge className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full border-none",
                      activePlanId === "prime"
                        ? "bg-amber-500 text-white"
                        : activePlanId === "pro"
                          ? "bg-purple-600 text-white"
                          : activePlanId === "plus"
                            ? "bg-blue-600 text-white"
                            : "bg-neutral-200 dark:bg-white/[0.1] text-foreground"
                    )}>
                      Paket {activePlanName}
                    </Badge>
                    {isQuotaFull && (
                      <Badge variant="destructive" className="text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Kuota Penuh
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {isUnlimited ? (
                      <span>Toko Anda memiliki kuota produk <strong className="text-foreground">tanpa batas</strong> (Unlimited) untuk memaksimalkan seluruh katalog.</span>
                    ) : (
                      <span>
                        Telah digunakan <strong className="text-foreground tabular-nums">{totalProductsCount}</strong> dari <strong className="text-foreground tabular-nums">{maxProductsLimit}</strong> produk maksimal ({quotaPercentage}%).
                        {isQuotaFull ? " Toko tidak dapat menambah produk baru sampai paket di-upgrade." : ""}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {!isUnlimited && (
                  <div className="w-full sm:w-44 space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold text-muted-foreground">
                      <span>Kapasitas</span>
                      <span className={cn("tabular-nums", isQuotaFull ? "text-rose-500" : quotaPercentage >= 80 ? "text-amber-500" : "text-[#00AA5B]")}>
                        {totalProductsCount} / {maxProductsLimit}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          isQuotaFull ? "bg-rose-500" : quotaPercentage >= 80 ? "bg-amber-500" : "bg-[#00AA5B]"
                        )}
                        style={{ width: `${quotaPercentage}%` }}
                      />
                    </div>
                  </div>
                )}

                <Link href="/my-shop/subscription">
                  <Button
                    variant={isQuotaFull ? "destructive" : "outline"}
                    size="sm"
                    className={cn(
                      "w-full sm:w-auto h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5 transition-all cursor-pointer",
                      !isQuotaFull && "border-border/70 dark:border-white/[0.08] bg-transparent hover:border-[#00AA5B] hover:text-[#00AA5B]"
                    )}
                  >
                    <Icon icon="ph:arrow-up-right-bold" className="w-3.5 h-3.5" />
                    {isQuotaFull ? "Upgrade Plan" : activePlanId === "prime" ? "Detail Langganan" : "Tingkatkan Kuota"}
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Grid - 4 Columns */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: "Total Produk",
              value: products.length,
              icon: "ph:package-bold",
              color: "text-foreground",
              bg: "bg-neutral-100 dark:bg-white/[0.06] border-border/70 dark:border-white/[0.08]",
            },
            {
              label: "Produk Aktif",
              value: activeCount,
              icon: "ph:check-circle-bold",
              color: "text-[#00AA5B]",
              bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20",
            },
            {
              label: "Stok Habis",
              value: outOfStockCount,
              icon: "ph:warning-circle-bold",
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20",
            },
            {
              label: "Total Terjual",
              value: totalSalesCount,
              icon: "ph:shopping-cart-simple-bold",
              color: "text-blue-600 dark:text-blue-400",
              bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20",
            },
          ].map((stat, idx) => (
            <Card key={idx} className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardContent className="p-3.5 sm:p-4 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground tracking-wide uppercase truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg)}>
                    <Icon icon={stat.icon} className={cn("w-4 h-4", stat.color)} />
                  </div>
                </div>
                <p className="text-2xl sm:text-3xl font-headline font-black text-foreground tracking-tight tabular-nums">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Products Card: Filter Bar + Table / Empty State */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <Button
                variant={statusFilter === "ALL" ? "default" : "ghost"}
                size="sm"
                onClick={() => setStatusFilter("ALL")}
                className={cn(
                  "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                  statusFilter === "ALL"
                    ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                )}
              >
                Semua ({products.length})
              </Button>
              <Button
                variant={statusFilter === "ACTIVE" ? "default" : "ghost"}
                size="sm"
                onClick={() => setStatusFilter("ACTIVE")}
                className={cn(
                  "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                  statusFilter === "ACTIVE"
                    ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                )}
              >
                Aktif ({activeCount})
              </Button>
            </div>
            <div className="relative sm:w-64">
              <Icon icon="ph:magnifying-glass" className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari judul produk..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-9 rounded-xl border-border/70 dark:border-white/[0.08] text-xs bg-neutral-50 dark:bg-[#0F0F0F]"
              />
            </div>
          </div>

          {isLoadingProducts ? (
            <div className="overflow-x-auto">
              <Table className="w-full whitespace-nowrap min-w-[720px]">
                <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                  <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 px-5">Info Produk</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Harga</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Stok</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Status</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-5">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[1, 2, 3, 4].map((i) => (
                    <TableRow key={i} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-transparent">
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
                          <div className="space-y-1.5">
                            <Skeleton className="h-3.5 w-44 rounded-md" />
                            <Skeleton className="h-2.5 w-28 rounded-md" />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Skeleton className="h-3.5 w-20 rounded-md" />
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Skeleton className="h-5 w-24 rounded-full" />
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Skeleton className="h-5 w-16 rounded-lg" />
                      </TableCell>
                      <TableCell className="text-right px-5 py-3.5">
                        <Skeleton className="h-8 w-8 rounded-lg ml-auto" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-10 sm:p-12 text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#00AA5B]/10 border border-[#00AA5B]/20 text-[#00AA5B] flex items-center justify-center mx-auto mb-3.5">
                <Icon icon="ph:package" className="w-7 h-7" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-foreground">Belum Ada Produk Digital</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1.5 mb-5 leading-relaxed">
                Tambahkan produk digital pertama Anda (source code, e-book, lisensi software, atau template) untuk mulai berjualan.
              </p>
              {canManageProducts && (
                <Button
                  onClick={handleOpenAddProduct}
                  className="h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-white text-xs gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Tambah Produk Sekarang
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full whitespace-nowrap min-w-[720px]">
                <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                  <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 px-5">Info Produk</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Harga</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Stok</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Status</TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-5">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((product) => {
                    const primaryImg = product.images?.[0]?.imageUrl || "https://cdn.marketpoint.id/marketpointid.png";
                    return (
                      <TableRow key={product.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                        <TableCell className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl border border-border/70 dark:border-white/[0.08] overflow-hidden bg-neutral-100 dark:bg-[#0F0F0F] relative shrink-0">
                              <Image src={primaryImg} alt={product.title} fill className="object-cover" />
                            </div>
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <span className="text-xs font-bold text-foreground truncate max-w-[280px]">{product.title}</span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">{product.categoryName || "Digital"}</span>
                                <span className="text-[10px] text-muted-foreground/40">·</span>
                                <span className="text-[10px] text-[#00AA5B] font-bold tabular-nums">{product.salesCount} Terjual</span>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <span className="text-xs font-bold text-foreground tabular-nums">
                            Rp {product.price.toLocaleString("id-ID")}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          {product.stockType === "REUSABLE" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[10px] font-semibold gap-1 inline-flex items-center">
                              <Repeat className="w-3 h-3" /> Reusable
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20 text-[10px] font-semibold gap-1 inline-flex items-center tabular-nums">
                              <Key className="w-3 h-3" /> {product.stockCount} Akun / Baris
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <Badge className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-lg border-none",
                            product.status === "ACTIVE"
                              ? "bg-emerald-500/15 text-[#00AA5B]"
                              : "bg-neutral-200/70 dark:bg-white/[0.08] text-muted-foreground"
                          )}>
                            {product.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right px-5 py-3.5">
                          {canManageProducts ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-white/[0.06] cursor-pointer"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-36 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] p-1">
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.preventDefault();
                                    handleEditProduct(product);
                                  }}
                                  className="text-xs font-semibold gap-2 cursor-pointer py-2"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-blue-500" />
                                  Edit Produk
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.preventDefault();
                                    handleOpenDeleteDialog(product);
                                  }}
                                  className="text-xs font-semibold gap-2 cursor-pointer py-2 text-red-500 focus:text-red-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus Produk
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (
                            <span className="text-[11px] text-muted-foreground/60 italic font-medium">Hanya Lihat</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

      </div>

      {/* Modal Dialog Tambah / Edit Produk Digital */}
      <Dialog open={showAddDialog} onOpenChange={(open) => {
        if (!open) resetForm();
        setShowAddDialog(open);
      }}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-lg max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
              {editingProduct ? "Edit Produk Digital" : "Tambah Produk Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Isi informasi produk digital Anda untuk disimpan di database MarketPointID.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Judul Produk <span className="text-red-500">*</span></Label>
              <Input
                placeholder="Contoh: Source Code Website Top Up Game Next.js"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Kategori Produk <span className="text-red-500">*</span></Label>
              <Select value={formCategoryId} onValueChange={setFormCategoryId}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]">
                  <SelectValue placeholder="Pilih Kategori" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)} className="text-xs font-medium">
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Deskripsi Produk (Maksimal 10.000 Karakter) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-foreground">Deskripsi Produk <span className="text-red-500">*</span></Label>
                <span className={cn("text-[10px] font-semibold tabular-nums", formDesc.length > 2000 ? "text-red-500" : "text-muted-foreground")}>
                  {formDesc.length}/2000 Karakter
                </span>
              </div>
              <Textarea
                placeholder="Tuliskan deskripsi lengkap fitur, keunggulan, dan instruksi penggunaan produk digital Anda di sini..."
                value={formDesc}
                maxLength={10000}
                onChange={(e) => setFormDesc(e.target.value)}
                className="min-h-[110px] rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] resize-y leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Tipe Stok Produk</Label>
              <Select value={formStockType} onValueChange={(val: "REUSABLE" | "SINGLE_USE") => setFormStockType(val)}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="REUSABLE" className="text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <Repeat className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Reusable (1 Link/File untuk Semua Pembeli)</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="SINGLE_USE" className="text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <Key className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span>Single Use (1 Akun / 1 Baris Per Pembeli)</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Multi-Image Upload (Max 3 Images, Max 3MB/file) */}
            <div className="space-y-2 pt-2 border-t border-border/60 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-foreground">Foto Produk (Maksimal 3 Foto) <span className="text-red-500">*</span></Label>
                <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">{formImages.length}/3 Foto</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {formImages.map((img, idx) => (
                  <div key={img.id || idx} className="relative h-20 rounded-xl overflow-hidden border border-border/70 dark:border-white/[0.08] group bg-neutral-100 dark:bg-[#0F0F0F]">
                    <Image src={img.previewUrl} alt={`Foto ${idx + 1}`} fill className="object-cover" />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 text-[8px] font-extrabold bg-[#00AA5B] text-white px-1.5 py-0.5 rounded shadow">
                        Utama
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-1 right-1 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center shadow-md hover:bg-red-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {formImages.length < 3 && (
                  <label className="h-20 rounded-xl border-2 border-dashed border-border/80 dark:border-white/[0.12] hover:border-[#00AA5B] bg-neutral-50 dark:bg-[#0F0F0F] hover:bg-[#00AA5B]/5 transition-all flex flex-col items-center justify-center cursor-pointer p-2 text-center">
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp"
                      onChange={handleImageSelect}
                      disabled={isSubmitting}
                      className="hidden"
                    />
                    <Upload className="w-4 h-4 text-muted-foreground mb-1" />
                    <span className="text-[10px] font-semibold text-muted-foreground">Pilih Foto</span>
                  </label>
                )}
              </div>
            </div>

            {/* Fitur Varian Produk (Wajib Minimal 1 Varian) */}
            <div className="space-y-2.5 pt-2 border-t border-border/60 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#00AA5B]" /> Varian Produk <span className="text-red-500">*</span>
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddVariant}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold border-[#00AA5B]/40 text-[#00AA5B] bg-transparent hover:bg-[#00AA5B]/10 gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Tambah Varian
                </Button>
              </div>

              {formVariants.length > 0 && (
                <div className="space-y-2.5">
                  {formVariants.map((variant, idx) => (
                    <div key={variant.id || idx} className="p-3.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] space-y-2.5 relative">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-[#00AA5B] bg-[#00AA5B]/10 px-2 py-0.5 rounded-md">
                          Varian #{idx + 1}
                        </span>
                        {formVariants.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveVariant(idx)}
                            className="h-6 w-6 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Nama Varian <span className="text-red-500">*</span></Label>
                          <Input
                            placeholder="Contoh: Default / 1 Bulan / License Pro"
                            value={variant.name}
                            onChange={(e) => handleUpdateVariant(idx, "name", e.target.value)}
                            className="h-9 rounded-xl text-xs bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08]"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Harga Varian (Rp) <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">Rp</span>
                            <Input
                              type="number"
                              placeholder="50000"
                              value={variant.price || ""}
                              onChange={(e) => handleUpdateVariant(idx, "price", e.target.value)}
                              className="h-9 pl-8 rounded-xl text-xs font-bold tabular-nums bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08]"
                            />
                          </div>
                        </div>
                      </div>

                      {formStockType === "REUSABLE" && (
                        <div className="space-y-1 pt-2 border-t border-border/50 dark:border-white/[0.06]">
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Globe className="w-3 h-3 text-[#00AA5B]" /> URL Link File / Data Digital Varian <span className="text-red-500">*</span>
                          </Label>
                          <Input
                            placeholder="https://cdn.marketpoint.id/files/varian-1bulan.zip"
                            value={variant.fileUrl || ""}
                            onChange={(e) => handleUpdateVariant(idx, "fileUrl", e.target.value)}
                            className="h-9 rounded-xl text-xs bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08]"
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Link file digital ini akan diberikan otomatis kepada pembeli varian ini.
                          </p>
                        </div>
                      )}
                      {formStockType === "SINGLE_USE" && (
                        <div className="space-y-1.5 pt-2 border-t border-border/50 dark:border-white/[0.06]">
                          <div className="flex items-center justify-between">
                            <Label className="text-[11px] font-semibold text-muted-foreground">
                              Daftar Akun / Lisensi Varian (1 Baris = 1 Stok)
                            </Label>
                            <Badge variant="outline" className="text-[10px] font-bold text-[#00AA5B] border-[#00AA5B]/30 tabular-nums">
                              {(variant.licenseKeysText || "").split("\n").map((l) => l.trim()).filter(Boolean).length} Stok
                            </Badge>
                          </div>
                          <Textarea
                            placeholder={`user1@gmail.com:pass123\nuser2@gmail.com:pass456\nLICENSE-KEY-ABC-123`}
                            value={variant.licenseKeysText || ""}
                            onChange={(e) => handleUpdateVariant(idx, "licenseKeysText", e.target.value)}
                            className="min-h-[84px] rounded-xl text-xs font-mono bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08] resize-y"
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Setiap baris akun/lisensi khusus untuk varian ini dan diberikan eksklusif ke 1 pembeli.
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setShowAddDialog(false)}
              className="rounded-xl text-xs font-semibold h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Batal
            </Button>
            <Button
              onClick={handleCreateProduct}
              disabled={isSubmitting || !isFormValid}
              className="rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs h-9 gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {editingProduct ? "Simpan Perubahan" : "Simpan Produk"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Hapus Produk */}
      <Dialog
        open={Boolean(productToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeletingProduct) setProductToDelete(null);
        }}
      >
        <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl p-0 bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2 text-left">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-600 dark:text-red-400">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
              Hapus Produk Digital?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Apakah Anda yakin ingin menghapus produk <span className="font-bold text-foreground">&quot;{productToDelete?.title}&quot;</span>? Gambar produk di storage R2 juga akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <div className="p-3.5 sm:p-4 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setProductToDelete(null)}
              disabled={isDeletingProduct}
              className="rounded-xl text-xs font-semibold h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Batal
            </Button>
            <Button
              onClick={handleConfirmDelete}
              disabled={isDeletingProduct}
              className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs h-9 gap-1.5 shadow-xs cursor-pointer"
            >
              {isDeletingProduct ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Hapus Produk
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Peringatan Kuota Produk Penuh */}
      <Dialog
        open={showQuotaExceededDialog}
        onOpenChange={setShowQuotaExceededDialog}
      >
        <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl p-0 bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2 text-left">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
              Batas Kuota Produk Tercapai
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Toko Anda saat ini telah mencapai batas maksimal <strong className="text-foreground">{maxProductsLimit} produk</strong> pada <strong className="text-foreground">Paket {activePlanName}</strong> ({totalProductsCount}/{maxProductsLimit} produk).
              <br /><br />
              Tingkatkan paket toko Anda ke paket lebih tinggi untuk menambah produk tanpa kendala, menikmati biaya komisi lebih rendah, dan fitur eksklusif lainnya.
            </DialogDescription>
          </DialogHeader>
          <div className="p-3.5 sm:p-4 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setShowQuotaExceededDialog(false)}
              className="rounded-xl text-xs font-semibold h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Nanti Saja
            </Button>
            <Link href="/my-shop/subscription" onClick={() => setShowQuotaExceededDialog(false)}>
              <Button
                className="w-full sm:w-auto rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs gap-1.5 shadow-xs h-9 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                Upgrade Plan Toko
              </Button>
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
