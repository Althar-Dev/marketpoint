"use client";

import { useState, useEffect, useMemo } from "react";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { useMerchantShop } from "@/context/merchant-context";
import { MerchantPlanLock } from "@/components/merchant-plan-lock";
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  getDocs,
  getDoc,
  query,
  where
} from "firebase/firestore";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  UserCog,
  UserPlus,
  Users,
  ShieldCheck,
  ShieldAlert,
  Headphones,
  Package,
  MessageSquare,
  Search,
  Trash2,
  Edit2,
  CheckCircle2,
  Clock,
  DollarSign,
  Mail,
  Phone,
  Copy,
  Download,
  Lock,
  Smartphone,
  History,
  Shield,
  Crown
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

export interface ShopAdmin {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  role: "OWNER" | "CO_OWNER" | "KEUANGAN" | "PRODUK" | "CS";
  roleLabel: string;
  status: "ACTIVE" | "PENDING" | "INACTIVE";
  permissions: {
    finance: boolean;
    products: boolean;
    chat: boolean;
  };
  lastActive?: string;
  createdAt?: any;
}

export interface AuditLogItem {
  id: string;
  adminName: string;
  adminRole: string;
  action: string;
  target: string;
  module: "KEUANGAN" | "PRODUK" | "CS" | "ADMIN";
  timestamp: string;
  dateObj: string;
  ip: string;
  status: "SUCCESS" | "WARNING";
}

const ROLE_PRESETS = {
  CO_OWNER: {
    label: "Co-Owner",
    description: "Akses penuh operasional (Keuangan, Produk, CS).",
    permissions: {
      finance: true,
      products: true,
      chat: true,
    },
  },
  KEUANGAN: {
    label: "Admin Keuangan",
    description: "Saldo toko & laporan mutasi.",
    permissions: {
      finance: true,
      products: false,
      chat: false,
    },
  },
  PRODUK: {
    label: "Admin Produk",
    description: "Katalog, etalase, dan stok barang.",
    permissions: {
      finance: false,
      products: true,
      chat: false,
    },
  },
  CS: {
    label: "Customer Service",
    description: "Balas chat, diskusi, dan ulasan.",
    permissions: {
      finance: false,
      products: false,
      chat: true,
    },
  },
};

function resolveStaffAvatar(photo?: string, email?: string, name?: string): string {
  if (photo && photo.trim()) {
    return photo === "/assets/avatar/duck.png" ? "/assets/avatar/duck.png" : photo;
  }
  const seed = (email || name || "staff").trim().toLowerCase();
  const defaultAvatars = ["/assets/avatar/hawk.png", "/assets/avatar/duck.png"];
  const charSum = seed.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return defaultAvatars[charSum % defaultAvatars.length];
}

export default function MerchantAdminsPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"admins" | "activity" | "quota">("admins");

  // State Admins & Logs
  const [admins, setAdmins] = useState<ShopAdmin[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);

  // Filter & Search states for Admins
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("ALL");

  // Filter & Search states for Audit Logs
  const [logSearchQuery, setLogSearchQuery] = useState("");
  const [logModuleFilter, setLogModuleFilter] = useState<string>("ALL");
  const [logStaffFilter, setLogStaffFilter] = useState<string>("ALL");

  // Security Toggles
  const [require2FA, setRequire2FA] = useState(true);
  const [loginAlerts, setLoginAlerts] = useState(true);
  const [autoSessionTimeout, setAutoSessionTimeout] = useState(false);

  // Modal states
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<ShopAdmin | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<ShopAdmin | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newlyInvited, setNewlyInvited] = useState<{ admin: ShopAdmin; url: string } | null>(null);
  const [isInviteSuccessModalOpen, setIsInviteSuccessModalOpen] = useState(false);

  // Form states
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formRole, setFormRole] = useState<"CO_OWNER" | "KEUANGAN" | "PRODUK" | "CS">("PRODUK");
  const [formPermissions, setFormPermissions] = useState({
    finance: false,
    products: true,
    chat: false,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const userDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);

  const { data: userData } = useDoc(userDocRef);

  const {
    shopId,
    shop: contextShop,
    loading: merchantLoading,
    isOwner,
    isStaff,
    staffRole: currentStaffRole,
    effectiveFeatures,
    isAdmin,
  } = useMerchantShop();
  const activeShopId = shopId || user?.uid;

  const shopRef = useMemoFirebase(() => {
    if (!activeShopId) return null;
    return doc(db, "shops", activeShopId);
  }, [db, activeShopId]);

  const { data: shop, loading: shopLoading } = useDoc(shopRef);

  const ownerName =
    userData?.displayName ||
    userData?.name ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Pemilik Toko";

  const rawOwnerPhoto = userData?.photoURL || user?.photoURL || "";
  const ownerAvatar =
    rawOwnerPhoto === "/assets/avatar/duck.png"
      ? "/assets/avatar/duck.png"
      : rawOwnerPhoto;

  const ownerPhone =
    userData?.phoneNumber ||
    userData?.phone ||
    user?.phoneNumber ||
    shop?.whatsapp ||
    "";

  // Load real admins and audit logs from Firestore
  useEffect(() => {
    async function fetchData() {
      if (!user || !db || !activeShopId) {
        setAdmins([]);
        setAuditLogs([]);
        setLoadingAdmins(false);
        return;
      }

      try {
        setLoadingAdmins(true);

        // Real owner admin based on authenticated user and user profile data
        const ownerAdmin: ShopAdmin = {
          id: activeShopId,
          name: isStaff ? (shop?.name || "Pemilik Toko") : ownerName,
          email: isStaff ? (shop?.email || "owner@marketpoint.id") : (user.email || "owner@marketpoint.id"),
          phone: isStaff ? (shop?.whatsapp || "") : ownerPhone,
          avatar: isStaff ? (shop?.logoUrl || "") : ownerAvatar,
          role: "OWNER",
          roleLabel: "Pemilik Toko",
          status: "ACTIVE",
          permissions: {
            finance: true,
            products: true,
            chat: true,
          },
          lastActive: "Sedang Aktif",
        };

        // Fetch real staff admins from Firestore subcollection
        const adminsCol = collection(db, "shops", activeShopId, "admins");
        const snap = await getDocs(adminsCol);
        const staffList: ShopAdmin[] = [];
        for (const docSnap of snap.docs) {
          const raw = docSnap.data() as any;
          // Ignore if it's the owner or legacy mock
          if (docSnap.id === user.uid || raw.role === "OWNER") continue;

          let staffAvatar = raw.avatar || "";
          let staffName = raw.name || "";
          let staffPhone = raw.phone || "";

          // Auto-resolve avatar & name from users collection by email or userId
          if (!staffAvatar || !staffName) {
            try {
              let userMatch: any = null;
              if (raw.userId) {
                const uDoc = await getDoc(doc(db, "users", raw.userId));
                if (uDoc.exists()) userMatch = uDoc.data();
              }
              if (!userMatch && raw.email) {
                const qEmail = raw.email.toLowerCase().trim();
                const uSnap = await getDocs(
                  query(collection(db, "users"), where("email", "==", qEmail))
                );
                if (!uSnap.empty) {
                  userMatch = uSnap.docs[0].data();
                }
              }

              if (userMatch) {
                if (!staffAvatar && userMatch.photoURL) {
                  staffAvatar = userMatch.photoURL;
                }
                if (!staffName && (userMatch.displayName || userMatch.name)) {
                  staffName = userMatch.displayName || userMatch.name;
                }
                if (!staffPhone && (userMatch.phoneNumber || userMatch.phone)) {
                  staffPhone = userMatch.phoneNumber || userMatch.phone;
                }
              }
            } catch (e) {
              console.warn("Could not lookup user profile for staff:", e);
            }
          }

          staffAvatar = resolveStaffAvatar(staffAvatar, raw.email, staffName);

          // If the firestore doc didn't have an avatar, save the resolved avatar so it is persisted
          if (!raw.avatar && staffAvatar) {
            updateDoc(doc(db, "shops", activeShopId, "admins", docSnap.id), {
              avatar: staffAvatar,
              ...(staffName && !raw.name ? { name: staffName } : {}),
              ...(staffPhone && !raw.phone ? { phone: staffPhone } : {})
            }).catch(() => { });
          }

          staffList.push({
            id: docSnap.id,
            name: staffName || "Admin",
            email: raw.email || "",
            phone: staffPhone || raw.phone || "",
            avatar: staffAvatar,
            role: raw.role || "PRODUK",
            roleLabel: raw.roleLabel || "Admin Produk",
            status: raw.status || "ACTIVE",
            permissions: {
              finance: !!raw.permissions?.finance,
              products: !!raw.permissions?.products,
              chat: !!raw.permissions?.chat,
            },
            lastActive: raw.lastActive || "Baru saja",
            createdAt: raw.createdAt,
          });
        }

        setAdmins([ownerAdmin, ...staffList]);

        // Fetch real audit logs from Firestore subcollection
        const logsCol = collection(db, "shops", activeShopId, "audit_logs");
        const logsSnap = await getDocs(logsCol);
        const loadedLogs: AuditLogItem[] = [];
        logsSnap.forEach((docSnap) => {
          const raw = docSnap.data() as any;
          loadedLogs.push({
            id: docSnap.id,
            adminName: raw.adminName || "Admin",
            adminRole: raw.adminRole || "Staf",
            action: raw.action || "",
            target: raw.target || "",
            module: raw.module || "ADMIN",
            timestamp: raw.timestamp || "Baru saja",
            dateObj: raw.dateObj || "",
            ip: raw.ip || "-",
            status: raw.status || "SUCCESS",
          });
        });
        loadedLogs.sort((a, b) => (b.dateObj || "").localeCompare(a.dateObj || ""));
        setAuditLogs(loadedLogs);
      } catch (err) {
        console.error("Error fetching admin data:", err);
      } finally {
        setLoadingAdmins(false);
      }
    }

    if (mounted && !authLoading && activeShopId) {
      fetchData();
    }
  }, [mounted, user, db, activeShopId, shop, authLoading]);

  // Keep owner details in admin list synced when user profile loads
  useEffect(() => {
    if (!user) return;
    setAdmins((prev) => {
      const idx = prev.findIndex((a) => a.id === user.uid || a.role === "OWNER");
      if (idx === -1) return prev;
      const current = prev[idx];
      if (
        current.name === ownerName &&
        current.avatar === ownerAvatar &&
        current.phone === ownerPhone
      ) {
        return prev;
      }
      const updated = [...prev];
      updated[idx] = {
        ...current,
        name: ownerName,
        avatar: ownerAvatar,
        phone: ownerPhone,
      };
      return updated;
    });
  }, [user, ownerName, ownerAvatar, ownerPhone]);

  // Handle Preset Selection in form
  const handleRoleChange = (newRole: "CO_OWNER" | "KEUANGAN" | "PRODUK" | "CS") => {
    setFormRole(newRole);
    setFormPermissions(ROLE_PRESETS[newRole].permissions);
  };

  const isStaffAllowed = Boolean(
    effectiveFeatures?.staffManagement ||
    effectiveFeatures?.planId === "prime"
  );

  const handleOpenAddModal = () => {
    if (!isStaffAllowed) {
      toast({
        title: "Fitur Khusus Plan Prime",
        description: "Fitur kelola staf dan tambah admin toko hanya tersedia untuk merchant dengan Plan Prime.",
        variant: "destructive",
      });
      return;
    }
    if (admins.length >= 10) {
      toast({
        title: "Batas Kuota Tercapai",
        description: "Tokomu telah mencapai batas maksimal 10 admin. Silakan Upgrade Plan toko di tab Kuota.",
        variant: "destructive",
      });
      return;
    }
    setEditingAdmin(null);
    setFormName("");
    setFormEmail("");
    setFormPhone("");
    setFormRole("PRODUK");
    setFormPermissions(ROLE_PRESETS.PRODUK.permissions);
    setIsDialogOpen(true);
  };

  const handleOpenEditModal = (admin: ShopAdmin) => {
    setEditingAdmin(admin);
    setFormName(admin.name);
    setFormEmail(admin.email);
    setFormPhone(admin.phone || "");
    const r = (admin.role === "OWNER" ? "CO_OWNER" : admin.role) as "CO_OWNER" | "KEUANGAN" | "PRODUK" | "CS";
    setFormRole(r);
    setFormPermissions({
      finance: !!admin.permissions.finance,
      products: !!admin.permissions.products,
      chat: !!admin.permissions.chat,
    });
    setIsDialogOpen(true);
  };

  // Toggle active status
  const handleToggleStatus = async (admin: ShopAdmin) => {
    if (admin.role === "OWNER") {
      toast({
        title: "Tidak dapat mengubah status",
        description: "Status akun Pemilik Toko selalu aktif.",
        variant: "destructive"
      });
      return;
    }

    const nextStatus = admin.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setAdmins((prev) =>
      prev.map((a) => (a.id === admin.id ? { ...a, status: nextStatus } : a))
    );

    // Add log item
    const newLog: AuditLogItem = {
      id: `log-${Date.now()}`,
      adminName: ownerName,
      adminRole: "Pemilik Toko",
      action: nextStatus === "ACTIVE" ? "Mengaktifkan Staf" : "Menonaktifkan Staf",
      target: `${admin.name} (${admin.roleLabel})`,
      module: "ADMIN",
      timestamp: "Baru saja",
      dateObj: new Date().toISOString().replace("T", " ").substring(0, 16),
      ip: "127.0.0.1 (Lokal)",
      status: nextStatus === "ACTIVE" ? "SUCCESS" : "WARNING"
    };
    setAuditLogs((prev) => [newLog, ...prev]);

    try {
      if (user && db && activeShopId) {
        const adminDocRef = doc(db, "shops", activeShopId, "admins", admin.id);
        await updateDoc(adminDocRef, { status: nextStatus, updatedAt: serverTimestamp() });

        try {
          let targetUserId = (admin as any).userId;
          if (!targetUserId && admin.email) {
            const uSnap = await getDocs(
              query(collection(db, "users"), where("email", "==", admin.email.toLowerCase().trim()))
            );
            if (!uSnap.empty) {
              targetUserId = uSnap.docs[0].id;
            }
          }
          if (targetUserId) {
            await updateDoc(doc(db, "users", targetUserId), {
              isStaffSuspended: nextStatus === "INACTIVE",
              updatedAt: serverTimestamp(),
            });
          }
        } catch (_) { }

        const logsCol = collection(db, "shops", activeShopId, "audit_logs");
        await addDoc(logsCol, {
          ...newLog,
          createdAt: serverTimestamp(),
        });
      }
      toast({
        title: nextStatus === "ACTIVE" ? "Staf Diaktifkan Kembali" : "Staf Dinonaktifkan (Suspend)",
        description: `Akses Seller Center untuk ${admin.name || admin.email} kini ${nextStatus === "ACTIVE" ? "aktif kembali" : "ditangguhkan sementara"}.`,
      });
    } catch (err) {
      console.error(err);
    }
  };

  // Copy invitation link
  const handleCopyInviteLink = (admin: ShopAdmin) => {
    if (!user || !activeShopId) return;
    const inviteUrl = `${window.location.origin}/invite/shop-admin?shopId=${activeShopId}&adminId=${admin.id}`;
    navigator.clipboard.writeText(inviteUrl);
    toast({
      title: "Tautan Undangan Disalin! 📋",
      description: `Tautan persetujuan untuk ${admin.name || admin.email} telah disalin ke clipboard.`,
    });
  };

  // Save new / edited admin
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaffAllowed) {
      toast({
        title: "Fitur Khusus Plan Prime",
        description: "Hanya toko dengan paket Prime yang dapat mengundang dan mengelola staf toko.",
        variant: "destructive",
      });
      return;
    }
    if (!formEmail.trim()) {
      toast({
        title: "Email wajib diisi",
        description: "Masukkan email calon admin yang ingin diundang.",
        variant: "destructive",
      });
      return;
    }

    if (editingAdmin && !formName.trim()) {
      toast({
        title: "Nama wajib diisi",
        description: "Nama admin tidak boleh kosong.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const roleLabel =
        formRole === "CO_OWNER"
          ? "Co-Owner"
          : formRole === "KEUANGAN"
            ? "Keuangan"
            : formRole === "PRODUK"
              ? "Produk"
              : "Customer Service";

      if (editingAdmin) {
        const updatedData: ShopAdmin = {
          ...editingAdmin,
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          role: editingAdmin.role === "OWNER" ? "OWNER" : formRole,
          roleLabel: editingAdmin.role === "OWNER" ? "Pemilik Toko" : roleLabel,
          permissions: editingAdmin.role === "OWNER" ? editingAdmin.permissions : formPermissions,
        };

        setAdmins((prev) => prev.map((a) => (a.id === editingAdmin.id ? updatedData : a)));

        const newLog: AuditLogItem = {
          id: `log-${Date.now()}`,
          adminName: ownerName,
          adminRole: "Pemilik Toko",
          action: "Ubah Hak Akses Staf",
          target: `${updatedData.name || updatedData.email} (${updatedData.roleLabel})`,
          module: "ADMIN",
          timestamp: "Baru saja",
          dateObj: new Date().toISOString().replace("T", " ").substring(0, 16),
          ip: "127.0.0.1 (Lokal)",
          status: "SUCCESS"
        };
        setAuditLogs((prev) => [newLog, ...prev]);

        if (user && db && activeShopId) {
          if (editingAdmin.role !== "OWNER") {
            const adminDocRef = doc(db, "shops", activeShopId, "admins", editingAdmin.id);
            await updateDoc(adminDocRef, {
              name: updatedData.name,
              email: updatedData.email,
              phone: updatedData.phone,
              role: updatedData.role,
              roleLabel: updatedData.roleLabel,
              permissions: updatedData.permissions,
              updatedAt: serverTimestamp(),
            });
          }
          const logsCol = collection(db, "shops", activeShopId, "audit_logs");
          await addDoc(logsCol, {
            ...newLog,
            createdAt: serverTimestamp(),
          });
        }

        toast({
          title: "Berhasil Memperbarui Admin",
          description: `Perubahan hak akses ${updatedData.name || updatedData.email} telah disimpan.`,
        });
        setIsDialogOpen(false);
      } else {
        // Invite new admin: email only, status PENDING, no name yet until accepted
        let createdId = `admin-${Date.now()}`;
        let initialAvatar = "";
        if (user && db && activeShopId) {
          try {
            const uSnap = await getDocs(
              query(collection(db, "users"), where("email", "==", formEmail.trim().toLowerCase()))
            );
            if (!uSnap.empty) {
              initialAvatar = uSnap.docs[0].data()?.photoURL || "";
            }
          } catch (_) { }

          initialAvatar = resolveStaffAvatar(initialAvatar, formEmail.trim(), "");

          const adminsCol = collection(db, "shops", activeShopId, "admins");
          const docRef = await addDoc(adminsCol, {
            name: "",
            email: formEmail.trim().toLowerCase(),
            phone: "",
            avatar: initialAvatar,
            role: formRole,
            roleLabel,
            status: "PENDING",
            permissions: formPermissions,
            lastActive: "Undangan Terkirim",
            invitedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          });
          createdId = docRef.id;
        } else {
          initialAvatar = resolveStaffAvatar("", formEmail.trim(), "");
        }

        const newAdmin: ShopAdmin = {
          id: createdId,
          name: "",
          email: formEmail.trim().toLowerCase(),
          phone: "",
          avatar: initialAvatar,
          role: formRole,
          roleLabel,
          status: "PENDING",
          permissions: formPermissions,
          lastActive: "Undangan Terkirim",
          createdAt: new Date().toISOString(),
        };

        setAdmins((prev) => [...prev, newAdmin]);

        const newLog: AuditLogItem = {
          id: `log-${Date.now()}`,
          adminName: ownerName,
          adminRole: "Pemilik Toko",
          action: "Mengirim Undangan Staf",
          target: `${newAdmin.email} (${newAdmin.roleLabel})`,
          module: "ADMIN",
          timestamp: "Baru saja",
          dateObj: new Date().toISOString().replace("T", " ").substring(0, 16),
          ip: "127.0.0.1 (Lokal)",
          status: "SUCCESS"
        };
        setAuditLogs((prev) => [newLog, ...prev]);

        if (user && db && activeShopId) {
          const logsCol = collection(db, "shops", activeShopId, "audit_logs");
          await addDoc(logsCol, {
            ...newLog,
            createdAt: serverTimestamp(),
          });
        }

        const inviteUrl = `${window.location.origin}/invite/shop-admin?shopId=${activeShopId}&adminId=${createdId}`;
        setNewlyInvited({
          admin: newAdmin,
          url: inviteUrl,
        });
        setIsDialogOpen(false);
        setIsInviteSuccessModalOpen(true);
      }
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Gagal Mengundang Admin",
        description: err.message || "Terjadi kesalahan saat memproses data admin.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete / Revoke staff admin
  const handleConfirmDelete = async () => {
    if (!deleteCandidate) return;
    if (deleteCandidate.role === "OWNER") {
      toast({
        title: "Gagal Mengeluarkan",
        description: "Akun Pemilik Toko tidak dapat dikeluarkan.",
        variant: "destructive",
      });
      setDeleteCandidate(null);
      return;
    }

    try {
      setAdmins((prev) => prev.filter((a) => a.id !== deleteCandidate.id));

      const newLog: AuditLogItem = {
        id: `log-${Date.now()}`,
        adminName: ownerName,
        adminRole: isStaff ? "Co-Owner" : "Pemilik Toko",
        action: "Keluarkan Staf dari Toko",
        target: `${deleteCandidate.name || deleteCandidate.email} (${deleteCandidate.roleLabel})`,
        module: "ADMIN",
        timestamp: "Baru saja",
        dateObj: new Date().toISOString().replace("T", " ").substring(0, 16),
        ip: "127.0.0.1 (Lokal)",
        status: "WARNING"
      };
      setAuditLogs((prev) => [newLog, ...prev]);

      if (user && db && activeShopId) {
        const adminDocRef = doc(db, "shops", activeShopId, "admins", deleteCandidate.id);
        await deleteDoc(adminDocRef);

        // Find and revoke staffShopId on the affected user's profile document
        try {
          let targetUserId = (deleteCandidate as any).userId;
          if (!targetUserId && deleteCandidate.email) {
            const uSnap = await getDocs(
              query(collection(db, "users"), where("email", "==", deleteCandidate.email.toLowerCase().trim()))
            );
            if (!uSnap.empty) {
              targetUserId = uSnap.docs[0].id;
            }
          }
          if (targetUserId) {
            await updateDoc(doc(db, "users", targetUserId), {
              isStaff: false,
              hasShop: false,
              staffShopId: null,
              activeShopId: null,
              staffRole: null,
              staffRoleLabel: null,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (revokeErr) {
          console.warn("Could not revoke user doc:", revokeErr);
        }

        const logsCol = collection(db, "shops", activeShopId, "audit_logs");
        await addDoc(logsCol, {
          ...newLog,
          createdAt: serverTimestamp(),
        });
      }

      toast({
        title: "Staf Dikeluarkan",
        description: `Hak akses untuk ${deleteCandidate.name || deleteCandidate.email} telah dicabut sepenuhnya dari toko.`,
      });
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Gagal Mengeluarkan Staf",
        description: err.message || "Terjadi kesalahan saat mencabut akses staf.",
        variant: "destructive",
      });
    } finally {
      setDeleteCandidate(null);
    }
  };

  // Download Audit Log as CSV
  const handleDownloadLogCSV = () => {
    const headers = ["ID", "Waktu", "Admin", "Peran", "Aksi", "Target / Rincian", "Modul", "IP Address", "Status"];
    const rows = auditLogs.map(log => [
      log.id,
      log.dateObj,
      `"${log.adminName}"`,
      `"${log.adminRole}"`,
      `"${log.action}"`,
      `"${log.target.replace(/"/g, '""')}"`,
      log.module,
      `"${log.ip}"`,
      log.status
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `audit-log-toko-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: "Log Berhasil Diunduh! 📄",
      description: "Berkas CSV riwayat aktivitas telah tersimpan di komputermu.",
    });
  };

  // Metrics
  const totalAdminCount = admins.length;
  const coOwnerCount = admins.filter((a) => a.role === "CO_OWNER").length;
  const financeCount = admins.filter((a) => a.role === "KEUANGAN").length;
  const productsCount = admins.filter((a) => a.role === "PRODUK").length;
  const csCount = admins.filter((a) => a.role === "CS").length;

  // Filtered admins
  const filteredAdmins = useMemo(() => {
    return admins.filter((admin) => {
      const matchSearch =
        admin.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        admin.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (admin.phone && admin.phone.includes(searchQuery));

      const matchRole =
        selectedRoleFilter === "ALL" || admin.role === selectedRoleFilter;

      const matchStatus =
        selectedStatusFilter === "ALL" || admin.status === selectedStatusFilter;

      return matchSearch && matchRole && matchStatus;
    });
  }, [admins, searchQuery, selectedRoleFilter, selectedStatusFilter]);

  // Filtered audit logs
  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const matchSearch =
        log.adminName.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        log.action.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        log.target.toLowerCase().includes(logSearchQuery.toLowerCase());

      const matchModule =
        logModuleFilter === "ALL" || log.module === logModuleFilter;

      const matchStaff =
        logStaffFilter === "ALL" || log.adminName === logStaffFilter;

      return matchSearch && matchModule && matchStaff;
    });
  }, [auditLogs, logSearchQuery, logModuleFilter, logStaffFilter]);

  if (!mounted || authLoading || merchantLoading || (shopLoading && !shop)) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="hidden sm:flex justify-between items-center">
            <Skeleton className="h-8 w-44 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  // Subscription Plan Guard: Staff Management is exclusively for Prime plan
  if (!isStaffAllowed) {
    return (
      <MerchantPlanLock
        title="Fitur Kelola Staff Terkunci"
        featureName="Manajemen Staff Toko"
        description="Fitur Manajemen Multi-Admin & Staf Toko khusus tersedia untuk toko dengan paket Prime. Tingkatkan paket toko Anda ke Prime untuk mengundang staf, mengatur hak akses divisi, dan memantau log aktivitas toko."
        currentPlan={effectiveFeatures?.planName || "Free"}
        requiredPlans="Prime"
        icon={UserCog}
        benefits={[
          "Undang staf toko untuk membantu operasional harian",
          "Atur hak akses divisi fleksibel (Keuangan, Produk, Customer Service, Co-Owner)",
          "Monitor log audit aktivitas setiap staf secara transparan dan aman",
          "Tingkatkan kecepatan pelayanan pelanggan dengan pembagian tim kerja",
        ]}
      />
    );
  }

  // Permission guard: Only Owner & Co-Owner can access Staff Management
  if (!merchantLoading && isStaff && currentStaffRole !== "CO_OWNER") {
    return (
      <main className="flex-1 p-4 md:p-8 flex items-center justify-center min-h-[70vh] bg-white dark:bg-[#0A0A0A]">
        <Card className="max-w-md w-full border border-border/70 dark:border-white/[0.08] shadow-sm rounded-2xl p-6 text-center space-y-4 bg-white dark:bg-[#141414]">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-200/70 dark:border-amber-500/20">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-base font-headline font-bold text-foreground">Akses Halaman Dibatasi</h2>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              Halaman <b>Kelola Staf Toko</b> hanya dapat diakses oleh <b>Pemilik Toko</b> dan <b>Co-Owner</b>.
              Peran Anda saat ini adalah <span className="font-bold text-foreground">{currentStaffRole || "Staf Toko"}</span>.
            </p>
          </div>
          <Button asChild className="w-full bg-[#00AA5B] hover:bg-[#00924c] text-white rounded-xl text-xs font-bold h-9 shadow-xs">
            <a href="/my-shop">Kembali ke Dashboard Toko</a>
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 pb-16">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:flex flex-col space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
                Kelola Staf Toko
              </h1>
              <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 text-[11px] font-bold px-2 py-0.5">
                Multi-Admin
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Kelola staf tokomu khusus untuk <b>Keuangan</b>, <b>Produk</b>, dan <b>Customer Service</b>.
            </p>
          </div>

          {/* Mobile compact counter pill */}
          <div className="flex sm:hidden items-center gap-2">
            <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 text-[11px] font-bold px-2.5 py-1 rounded-xl tabular-nums">
              <Users className="h-3 w-3 mr-1" />
              {totalAdminCount}/10 Staf
            </Badge>
          </div>

          <Button
            onClick={handleOpenAddModal}
            className="bg-[#00AA5B] hover:bg-[#00924c] text-white gap-1.5 font-semibold shadow-xs rounded-xl shrink-0 h-9 px-3.5 text-xs cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Tambah Admin
          </Button>
        </div>

        {/* Tabs Navigation: Clean Segmented Control */}
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-4">
          <div className="overflow-x-auto no-scrollbar pb-0.5">
            <TabsList className="bg-neutral-100 dark:bg-[#141414] p-1 rounded-xl h-auto inline-flex items-center gap-1 border border-border/70 dark:border-white/[0.08]">
              <TabsTrigger
                value="admins"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0F0F0F] data-[state=active]:text-[#00AA5B] data-[state=active]:font-bold data-[state=active]:shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Tim & Hak Akses</span>
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-200/80 dark:bg-white/[0.08] text-foreground/80 leading-none tabular-nums">
                  {totalAdminCount}
                </span>
              </TabsTrigger>

              <TabsTrigger
                value="activity"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0F0F0F] data-[state=active]:text-[#00AA5B] data-[state=active]:font-bold data-[state=active]:shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                <span>Log Aktivitas</span>
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-200/80 dark:bg-white/[0.08] text-foreground/80 leading-none tabular-nums">
                  {auditLogs.length}
                </span>
              </TabsTrigger>

              <TabsTrigger
                value="quota"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0F0F0F] data-[state=active]:text-[#00AA5B] data-[state=active]:font-bold data-[state=active]:shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Kuota & Keamanan</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* ================= TAB 1: ADMINS & PERMISSIONS ================= */}
          <TabsContent value="admins" className="space-y-4 mt-0">
            {/* Stats Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
              <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                <CardContent className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-tight">Total Admin</p>
                    <h3 className="text-xl font-headline font-black text-foreground mt-1 leading-tight tabular-nums">{totalAdminCount}</h3>
                    <p className="text-[10px] text-[#00AA5B] font-medium mt-0.5">Semua staf toko</p>
                  </div>
                  <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Users className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                <CardContent className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-tight">Co-Owner</p>
                    <h3 className="text-xl font-headline font-black text-foreground mt-1 leading-tight tabular-nums">{coOwnerCount}</h3>
                    <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">Akses penuh</p>
                  </div>
                  <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Crown className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                <CardContent className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-tight">Keuangan</p>
                    <h3 className="text-xl font-headline font-black text-foreground mt-1 leading-tight tabular-nums">{financeCount}</h3>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Saldo & mutasi</p>
                  </div>
                  <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                <CardContent className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-tight">Produk</p>
                    <h3 className="text-xl font-headline font-black text-foreground mt-1 leading-tight tabular-nums">{productsCount}</h3>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Etalase & stok</p>
                  </div>
                  <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Package className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>

              <Card className="col-span-2 sm:col-span-1 rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                <CardContent className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-tight">Customer Service</p>
                    <h3 className="text-xl font-headline font-black text-foreground mt-1 leading-tight tabular-nums">{csCount}</h3>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Chat & ulasan</p>
                  </div>
                  <div className="h-9 w-9 rounded-xl bg-purple-50 dark:bg-purple-500/10 border border-purple-200/70 dark:border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <Headphones className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Table & Cards Container */}
            <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs overflow-hidden">
              <CardContent className="p-3.5 sm:p-5 space-y-4">
                {/* Filters Bar */}
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Cari nama, email, nomor..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <Select value={selectedRoleFilter} onValueChange={setSelectedRoleFilter}>
                      <SelectTrigger className="w-full sm:w-[155px] h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                        <SelectValue placeholder="Semua Peran" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs">
                        <SelectItem value="ALL">Semua Peran</SelectItem>
                        <SelectItem value="OWNER">Pemilik Toko</SelectItem>
                        <SelectItem value="CO_OWNER">Co-Owner</SelectItem>
                        <SelectItem value="KEUANGAN">Keuangan</SelectItem>
                        <SelectItem value="PRODUK">Produk</SelectItem>
                        <SelectItem value="CS">Customer Service</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
                      <SelectTrigger className="w-full sm:w-[135px] h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                        <SelectValue placeholder="Semua Status" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs">
                        <SelectItem value="ALL">Semua Status</SelectItem>
                        <SelectItem value="ACTIVE">Aktif</SelectItem>
                        <SelectItem value="PENDING">Menunggu</SelectItem>
                        <SelectItem value="INACTIVE">Nonaktif</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Mobile View: Clean Card List (< md) */}
                <div className="block md:hidden space-y-2.5">
                  {filteredAdmins.length === 0 ? (
                    <div className="py-10 text-center text-muted-foreground">
                      <Users className="h-8 w-8 stroke-[1.5] mx-auto mb-2 opacity-40" />
                      <p className="text-xs font-bold text-foreground">Tidak ada admin yang ditemukan</p>
                      <p className="text-[11px] mt-0.5">Coba ubah kata kunci pencarian atau filter.</p>
                    </div>
                  ) : (
                    filteredAdmins.map((admin) => {
                      const isOwnerRow = admin.role === "OWNER";
                      return (
                        <div key={admin.id} className="p-3.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] shrink-0">
                                <AvatarImage src={resolveStaffAvatar(admin.avatar, admin.email, admin.name)} alt={admin.name || admin.email} />
                                <AvatarFallback className={cn("font-bold text-xs rounded-xl", admin.status === "PENDING" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-[#00AA5B]/10 text-[#00AA5B]")}>
                                  {admin.name ? admin.name.slice(0, 2).toUpperCase() : <Mail className="h-3.5 w-3.5" />}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 leading-tight flex-wrap">
                                  <span className="text-xs font-bold text-foreground truncate">
                                    {admin.name ? (
                                      admin.name
                                    ) : (
                                      <span className="italic font-normal text-muted-foreground">
                                        Menunggu Persetujuan
                                      </span>
                                    )}
                                  </span>
                                  {isOwnerRow && (
                                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-none text-[9px] px-1.5 py-0 h-4">
                                      Owner
                                    </Badge>
                                  )}
                                  {admin.status === "PENDING" && (
                                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-none text-[9px] px-1.5 py-0 h-4 font-semibold">
                                      Undangan
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-[11px] text-muted-foreground truncate mt-0.5">{admin.email}</p>
                              </div>
                            </div>

                            <Badge
                              className={cn(
                                "text-[10px] font-semibold border-none px-2 py-0.5 shrink-0",
                                admin.role === "OWNER" && "bg-purple-500/15 text-purple-700 dark:text-purple-400",
                                admin.role === "CO_OWNER" && "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
                                admin.role === "KEUANGAN" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                                admin.role === "PRODUK" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                                admin.role === "CS" && "bg-blue-500/15 text-blue-700 dark:text-blue-400"
                              )}
                            >
                              {admin.roleLabel}
                            </Badge>
                          </div>

                          {/* Badges & Actions row */}
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 dark:border-white/[0.06] text-[10px]">
                            <div className="flex flex-wrap gap-1">
                              {admin.permissions.finance && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded-md border border-emerald-500/20 font-medium">
                                  <DollarSign className="h-2.5 w-2.5" /> Keuangan
                                </span>
                              )}
                              {admin.permissions.products && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/20 font-medium">
                                  <Package className="h-2.5 w-2.5" /> Produk
                                </span>
                              )}
                              {admin.permissions.chat && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-400 px-1.5 py-0.5 rounded-md border border-blue-500/20 font-medium">
                                  <MessageSquare className="h-2.5 w-2.5" /> CS
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {admin.status === "PENDING" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleCopyInviteLink(admin)}
                                  className="h-7 px-2 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/25 rounded-lg gap-1 cursor-pointer"
                                  title="Salin Tautan Undangan"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  Salin Link
                                </Button>
                              )}
                              {!isOwnerRow && admin.status !== "PENDING" && (
                                <Switch
                                  checked={admin.status === "ACTIVE"}
                                  onCheckedChange={() => handleToggleStatus(admin)}
                                  className="data-[state=checked]:bg-[#00AA5B] scale-75 origin-right"
                                />
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEditModal(admin)}
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              {!isOwnerRow && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteCandidate(admin)}
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {admins.length === 1 && selectedRoleFilter === "ALL" && !searchQuery && (
                    <div className="p-5 rounded-xl border border-dashed border-border/80 dark:border-white/[0.1] bg-[#FAFAFA] dark:bg-[#0F0F0F] text-center space-y-2">
                      <Users className="h-6 w-6 text-muted-foreground/60 mx-auto" />
                      <p className="text-xs font-bold text-foreground">Belum Ada Staf Tambahan</p>
                      <p className="text-[11px] text-muted-foreground">
                        Tambahkan staf admin untuk membantu mengelola Keuangan, Produk, atau CS tokomu.
                      </p>
                      <Button
                        onClick={handleOpenAddModal}
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-[#00AA5B]/60 text-[#00AA5B] hover:bg-[#00AA5B]/10 text-xs font-semibold h-8 cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                        Tambah Staf Pertama
                      </Button>
                    </div>
                  )}
                </div>

                {/* Desktop / Tablet View: Compact Table (>= md) */}
                <div className="hidden md:block border border-border/70 dark:border-white/[0.08] rounded-xl overflow-hidden overflow-x-auto">
                  <Table className="w-full whitespace-nowrap min-w-[760px]">
                    <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                      <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground py-3 px-4">Admin / Staf</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Peran</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Hak Akses</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Status</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Terakhir Aktif</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right pr-4">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAdmins.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="h-32 text-center">
                            <p className="text-xs text-muted-foreground">Tidak ada admin yang ditemukan</p>
                          </TableCell>
                        </TableRow>
                      ) : (
                        <>
                          {filteredAdmins.map((admin) => {
                            const isOwnerRow = admin.role === "OWNER";

                            return (
                              <TableRow key={admin.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                                {/* Profile */}
                                <TableCell className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08]">
                                      <AvatarImage src={resolveStaffAvatar(admin.avatar, admin.email, admin.name)} alt={admin.name || admin.email} />
                                      <AvatarFallback className={cn("font-bold text-xs rounded-xl", admin.status === "PENDING" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-[#00AA5B]/10 text-[#00AA5B]")}>
                                        {admin.name ? admin.name.slice(0, 2).toUpperCase() : <Mail className="h-3.5 w-3.5" />}
                                      </AvatarFallback>
                                    </Avatar>
                                    <div className="flex flex-col">
                                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5 leading-tight">
                                        {admin.name ? (
                                          admin.name
                                        ) : (
                                          <span className="italic font-normal text-muted-foreground">
                                            Menunggu Persetujuan
                                          </span>
                                        )}
                                        {isOwnerRow && (
                                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-none text-[9px] px-1.5 py-0 h-4">
                                            Owner
                                          </Badge>
                                        )}
                                        {admin.status === "PENDING" && (
                                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-none text-[9px] px-1.5 py-0 h-4 font-semibold">
                                            Undangan
                                          </Badge>
                                        )}
                                      </span>
                                      <span className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                        <Mail className="h-3 w-3 inline text-muted-foreground/70" />
                                        {admin.email}
                                      </span>
                                    </div>
                                  </div>
                                </TableCell>

                                {/* Role */}
                                <TableCell className="px-4">
                                  <Badge
                                    className={cn(
                                      "text-[10px] font-semibold border-none px-2 py-0.5 rounded-lg",
                                      admin.role === "OWNER" && "bg-purple-500/15 text-purple-700 dark:text-purple-400",
                                      admin.role === "CO_OWNER" && "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
                                      admin.role === "KEUANGAN" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                                      admin.role === "PRODUK" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                                      admin.role === "CS" && "bg-blue-500/15 text-blue-700 dark:text-blue-400"
                                    )}
                                  >
                                    {admin.roleLabel}
                                  </Badge>
                                </TableCell>

                                {/* Permissions Tags */}
                                <TableCell className="px-4">
                                  <div className="flex flex-wrap gap-1 max-w-xs">
                                    {admin.permissions.finance && (
                                      <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded-md font-medium">
                                        <DollarSign className="h-2.5 w-2.5" /> Keuangan
                                      </span>
                                    )}
                                    {admin.permissions.products && (
                                      <span className="inline-flex items-center gap-1 text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-medium">
                                        <Package className="h-2.5 w-2.5" /> Produk
                                      </span>
                                    )}
                                    {admin.permissions.chat && (
                                      <span className="inline-flex items-center gap-1 text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-md font-medium">
                                        <MessageSquare className="h-2.5 w-2.5" /> Customer Service
                                      </span>
                                    )}
                                  </div>
                                </TableCell>

                                {/* Status */}
                                <TableCell className="px-4">
                                  <div className="flex items-center gap-2">
                                    {admin.status === "ACTIVE" ? (
                                      <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold gap-1.5 px-2 py-0.5 rounded-lg">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Aktif
                                      </Badge>
                                    ) : admin.status === "PENDING" ? (
                                      <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25 text-[10px] font-semibold gap-1 px-2 py-0.5 rounded-lg">
                                        <Clock className="h-2.5 w-2.5" />
                                        Menunggu Persetujuan
                                      </Badge>
                                    ) : (
                                      <Badge className="bg-neutral-100 dark:bg-white/[0.06] text-muted-foreground border border-border/60 dark:border-white/[0.08] text-[10px] font-semibold px-2 py-0.5 rounded-lg">
                                        Nonaktif
                                      </Badge>
                                    )}

                                    {!isOwnerRow && admin.status !== "PENDING" && (
                                      <Switch
                                        checked={admin.status === "ACTIVE"}
                                        onCheckedChange={() => handleToggleStatus(admin)}
                                        className="data-[state=checked]:bg-[#00AA5B] scale-75 origin-left"
                                      />
                                    )}
                                  </div>
                                </TableCell>

                                {/* Last Active */}
                                <TableCell className="px-4">
                                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                                    <Clock className="h-3 w-3 text-muted-foreground/60" />
                                    {admin.lastActive || "Baru saja"}
                                  </span>
                                </TableCell>

                                {/* Actions */}
                                <TableCell className="text-right px-4">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {admin.status === "PENDING" && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleCopyInviteLink(admin)}
                                        className="h-7 px-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400 border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/20 rounded-lg gap-1 cursor-pointer"
                                        title="Salin Tautan Undangan"
                                      >
                                        <Copy className="h-3 w-3" />
                                        <span>Salin Link</span>
                                      </Button>
                                    )}

                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleOpenEditModal(admin)}
                                      className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                                      title="Edit Hak Akses"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </Button>

                                    {!isOwnerRow && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setDeleteCandidate(admin)}
                                        className="h-8 w-8 p-0 text-muted-foreground hover:text-red-500 rounded-lg cursor-pointer"
                                        title={admin.status === "PENDING" ? "Batalkan Undangan" : "Cabut Akses Admin"}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}

                          {admins.length === 1 && selectedRoleFilter === "ALL" && !searchQuery && (
                            <TableRow className="hover:bg-transparent border-dashed">
                              <TableCell colSpan={6} className="py-7 text-center bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                                <div className="flex flex-col items-center justify-center space-y-2 max-w-sm mx-auto">
                                  <Users className="h-6 w-6 text-muted-foreground/60" />
                                  <p className="text-xs font-bold text-foreground">Belum Ada Staf Tambahan</p>
                                  <p className="text-[11px] text-muted-foreground">
                                    Tambahkan staf admin untuk membantu mengelola Keuangan, Produk, atau Customer Service tokomu.
                                  </p>
                                  <Button
                                    onClick={handleOpenAddModal}
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl border-[#00AA5B]/60 text-[#00AA5B] hover:bg-[#00AA5B]/10 text-xs font-semibold h-8 mt-1 cursor-pointer"
                                  >
                                    <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                                    Tambah Staf Pertama
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ================= TAB 2: AUDIT LOGS ================= */}
          <TabsContent value="activity" className="space-y-4 mt-0">
            <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs overflow-hidden">
              <CardContent className="p-3.5 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
                      <History className="h-4 w-4 text-[#00AA5B]" />
                      Riwayat Aktivitas & Perubahan
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Catatan otomatis setiap tindakan staf di modul Keuangan, Produk, dan CS.
                    </p>
                  </div>

                  <Button
                    onClick={handleDownloadLogCSV}
                    variant="outline"
                    size="sm"
                    className="rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] gap-1.5 text-xs font-semibold h-9 self-start sm:self-auto cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh CSV
                  </Button>
                </div>

                {/* Filters for Logs */}
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Cari aksi, staf, atau rincian..."
                      value={logSearchQuery}
                      onChange={(e) => setLogSearchQuery(e.target.value)}
                      className="pl-9 h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <Select value={logModuleFilter} onValueChange={setLogModuleFilter}>
                      <SelectTrigger className="w-full sm:w-[145px] h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                        <SelectValue placeholder="Semua Modul" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs">
                        <SelectItem value="ALL">Semua Modul</SelectItem>
                        <SelectItem value="KEUANGAN">Keuangan</SelectItem>
                        <SelectItem value="PRODUK">Produk</SelectItem>
                        <SelectItem value="CS">Customer Service</SelectItem>
                        <SelectItem value="ADMIN">Akses Admin</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select value={logStaffFilter} onValueChange={setLogStaffFilter}>
                      <SelectTrigger className="w-full sm:w-[155px] h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                        <SelectValue placeholder="Semua Staf" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs">
                        <SelectItem value="ALL">Semua Staf</SelectItem>
                        {admins.map((a) => (
                          <SelectItem key={a.id} value={a.name}>
                            {a.name || a.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Mobile Log List (< md) */}
                <div className="block md:hidden space-y-2.5">
                  {filteredLogs.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted-foreground">
                      Tidak ada riwayat aktivitas yang cocok
                    </div>
                  ) : (
                    filteredLogs.map((log) => (
                      <div key={log.id} className="p-3.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            className={cn(
                              "text-[9px] font-bold border-none px-1.5 py-0.5 rounded-md",
                              log.module === "KEUANGAN" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                              log.module === "PRODUK" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                              log.module === "CS" && "bg-blue-500/15 text-blue-700 dark:text-blue-400",
                              log.module === "ADMIN" && "bg-neutral-200/80 dark:bg-white/[0.08] text-foreground/80"
                            )}
                          >
                            {log.module}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">{log.timestamp}</span>
                        </div>
                        <p className="text-xs font-bold text-foreground">{log.action}</p>
                        <p className="text-[11px] text-muted-foreground">{log.target}</p>
                        <div className="flex items-center justify-between pt-1.5 border-t border-border/50 dark:border-white/[0.06] text-[10px] text-muted-foreground">
                          <span className="font-semibold text-foreground/80">{log.adminName} · {log.adminRole}</span>
                          <span className="font-mono">{log.ip}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Log Table (>= md) */}
                <div className="hidden md:block border border-border/70 dark:border-white/[0.08] rounded-xl overflow-hidden overflow-x-auto">
                  <Table className="w-full whitespace-nowrap min-w-[720px]">
                    <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                      <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground py-3 px-4">Staf Pelaksana</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Aksi & Modul</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Rincian Perubahan</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Waktu</TableHead>
                        <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Alamat IP</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLogs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="h-28 text-center">
                            <p className="text-xs text-muted-foreground">Tidak ada riwayat aktivitas yang cocok</p>
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredLogs.map((log) => (
                          <TableRow key={log.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                            <TableCell className="py-3 px-4">
                              <div className="flex flex-col leading-tight">
                                <span className="text-xs font-bold text-foreground">{log.adminName}</span>
                                <span className="text-[10px] text-muted-foreground">{log.adminRole}</span>
                              </div>
                            </TableCell>

                            <TableCell className="px-4">
                              <div className="flex items-center gap-2">
                                <Badge
                                  className={cn(
                                    "text-[9px] font-bold border-none px-1.5 py-0.5 rounded-md",
                                    log.module === "KEUANGAN" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                                    log.module === "PRODUK" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                                    log.module === "CS" && "bg-blue-500/15 text-blue-700 dark:text-blue-400",
                                    log.module === "ADMIN" && "bg-neutral-200/80 dark:bg-white/[0.08] text-foreground/80"
                                  )}
                                >
                                  {log.module}
                                </Badge>
                                <span className="text-xs font-medium text-foreground">{log.action}</span>
                              </div>
                            </TableCell>

                            <TableCell className="px-4">
                              <span className="text-xs text-muted-foreground">{log.target}</span>
                            </TableCell>

                            <TableCell className="px-4">
                              <span className="text-xs text-muted-foreground">{log.timestamp}</span>
                            </TableCell>

                            <TableCell className="px-4">
                              <span className="text-[11px] font-mono text-muted-foreground">{log.ip}</span>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ================= TAB 3: QUOTA & SECURITY ================= */}
          <TabsContent value="quota" className="space-y-4 mt-0">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-4">
                <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                  <CardContent className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
                          <Users className="h-4 w-4 text-[#00AA5B]" />
                          Kapasitas Slot Staf Toko
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Batas jumlah akun staf yang dapat mengelola tokomu.
                        </p>
                      </div>
                      <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px]">
                        Seller Pro
                      </Badge>
                    </div>

                    <div className="space-y-2 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">Penggunaan Slot</span>
                        <span className="font-bold text-[#00AA5B] tabular-nums">{totalAdminCount} dari 10 Terpakai</span>
                      </div>
                      <Progress value={(totalAdminCount / 10) * 100} className="h-2 bg-neutral-200 dark:bg-white/10" />
                      <p className="text-[11px] text-muted-foreground pt-0.5 tabular-nums">
                        Sisa {Math.max(0, 10 - totalAdminCount)} slot admin pada plan saat ini.
                      </p>
                    </div>

                    {/* Plan Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div className="p-3.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] space-y-1">
                        <span className="text-[11px] font-bold text-muted-foreground">Toko Reguler</span>
                        <p className="text-base font-headline font-bold text-foreground">Free</p>
                        <p className="text-[11px] text-muted-foreground leading-tight">• Maksimal 2 Admin</p>
                      </div>

                      <div className="p-3.5 rounded-xl border-2 border-[#00AA5B] bg-[#00AA5B]/5 space-y-1 relative">
                        <Badge className="absolute -top-2.5 right-2.5 bg-[#00AA5B] text-white text-[9px] px-1.5 py-0 h-4 border-none">
                          Aktif
                        </Badge>
                        <span className="text-[11px] font-bold text-[#00AA5B]">Seller Pro</span>
                        <p className="text-base font-headline font-bold text-foreground tabular-nums">Rp 99rb<span className="text-[10px] font-normal text-muted-foreground">/bln</span></p>
                        <p className="text-[11px] text-foreground leading-tight">• Maksimal 10 Admin</p>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] space-y-1">
                        <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">Official</span>
                        <p className="text-base font-headline font-bold text-foreground tabular-nums">Rp 499rb<span className="text-[10px] font-normal text-muted-foreground">/bln</span></p>
                        <p className="text-[11px] text-muted-foreground leading-tight">• Slot Unlimited</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Security Policy */}
                <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                  <CardContent className="p-4 sm:p-5 space-y-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
                        <Lock className="h-4 w-4 text-[#00AA5B]" />
                        Kebijakan Keamanan Akun
                      </h3>
                    </div>

                    <div className="divide-y divide-border/60 dark:divide-white/[0.06]">
                      <div className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-foreground">Wajibkan Verifikasi 2 Langkah (2FA)</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Staf wajib verifikasi OTP saat masuk akun.
                          </p>
                        </div>
                        <Switch checked={require2FA} onCheckedChange={setRequire2FA} className="data-[state=checked]:bg-[#00AA5B] scale-90" />
                      </div>

                      <div className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-foreground">Peringatan Login Perangkat Baru</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Notifikasi jika ada staf masuk dari lokasi asing.
                          </p>
                        </div>
                        <Switch checked={loginAlerts} onCheckedChange={setLoginAlerts} className="data-[state=checked]:bg-[#00AA5B] scale-90" />
                      </div>

                      <div className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-foreground">Auto-Logout Sesi 30 Menit</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Otomatis keluar jika tidak ada aktivitas.
                          </p>
                        </div>
                        <Switch checked={autoSessionTimeout} onCheckedChange={setAutoSessionTimeout} className="data-[state=checked]:bg-[#00AA5B] scale-90" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Sidebar Guide */}
              <div className="space-y-3">
                <Card className="rounded-2xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] shadow-xs">
                  <CardContent className="p-4 sm:p-5 space-y-2.5">
                    <div className="h-9 w-9 rounded-xl bg-[#00AA5B]/10 border border-[#00AA5B]/20 text-[#00AA5B] flex items-center justify-center">
                      <Shield className="h-4 w-4" />
                    </div>
                    <h4 className="text-xs sm:text-sm font-headline font-bold text-foreground">Fokus 3 Peran</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Sistem dirancang simpel: <b>Keuangan</b> untuk saldo, <b>Produk</b> untuk etalase, dan <b>Customer Service</b> untuk interaksi pembeli.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Dialog Add / Edit Admin */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
                <UserCog className="h-4 w-4 text-[#00AA5B]" />
                {editingAdmin ? "Ubah Hak Akses Admin" : "Undang Admin Toko"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {editingAdmin
                  ? "Sesuaikan peran dan hak staf tokomu."
                  : "Kirim undangan staf melalui email. Nama admin akan muncul otomatis setelah undangan disetujui."}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmitForm} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {editingAdmin && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">Nama Lengkap *</Label>
                    <Input
                      placeholder="Contoh: Dimas Anggara"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      required
                      className="h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">
                    {editingAdmin ? "Email Akun" : "Email Calon Admin *"}
                  </Label>
                  <Input
                    type="email"
                    placeholder="staf@gmail.com"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    required
                    disabled={editingAdmin?.role === "OWNER"}
                    className="h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs"
                    autoFocus={!editingAdmin}
                  />
                  {!editingAdmin && (
                    <p className="text-[11px] text-muted-foreground">
                      Cukup masukkan email calon admin. Staf akan diminta menyetujui undangan melalui tautan.
                    </p>
                  )}
                </div>

                {editingAdmin && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">No. Telepon</Label>
                    <Input
                      placeholder="08123456789"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="h-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs"
                    />
                  </div>
                )}

                {!editingAdmin && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 space-y-1">
                    <span className="font-bold flex items-center gap-1.5 text-xs">
                      <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Wajib Persetujuan
                    </span>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      Status admin akan diawali dengan <b>Menunggu Persetujuan</b>. Nama lengkap staf akan otomatis muncul di sistem setelah admin menyetujui undangan.
                    </p>
                  </div>
                )}

                {/* Role Preset Selection */}
                {editingAdmin?.role !== "OWNER" && (
                  <div className="space-y-2 pt-0.5">
                    <Label className="text-xs font-semibold text-foreground">Pilih Peran Staf</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["CO_OWNER", "KEUANGAN", "PRODUK", "CS"] as const).map((rKey) => {
                        const preset = ROLE_PRESETS[rKey];
                        const isSelected = formRole === rKey;
                        return (
                          <button
                            key={rKey}
                            type="button"
                            onClick={() => handleRoleChange(rKey)}
                            className={cn(
                              "p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer",
                              isSelected
                                ? "border-[#00AA5B] bg-[#00AA5B]/10 ring-1 ring-[#00AA5B]"
                                : "border-border/70 dark:border-white/[0.08] hover:border-[#00AA5B]/40 bg-neutral-50 dark:bg-[#0F0F0F]"
                            )}
                          >
                            <span className="text-xs font-bold text-foreground flex items-center justify-between">
                              {rKey === "CO_OWNER" ? "Co-Owner" : rKey === "KEUANGAN" ? "Keuangan" : rKey === "PRODUK" ? "Produk" : "CS"}
                              {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-[#00AA5B]" />}
                            </span>
                            <span className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1 leading-tight">
                              {preset.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Checkboxes: Keuangan, Produk, CS */}
                <div className="space-y-2 pt-2 border-t border-border/60 dark:border-white/[0.06]">
                  <Label className="text-xs font-semibold text-foreground">
                    Rincian Izin Akses
                  </Label>

                  <div className="grid grid-cols-1 gap-2 bg-neutral-50 dark:bg-[#0F0F0F] p-3 rounded-xl border border-border/60 dark:border-white/[0.06]">
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                      <Checkbox
                        checked={formPermissions.finance}
                        disabled={editingAdmin?.role === "OWNER"}
                        onCheckedChange={(checked) => {
                          setFormPermissions((prev) => ({ ...prev, finance: !!checked }));
                        }}
                        className="data-[state=checked]:bg-[#00AA5B] data-[state=checked]:border-[#00AA5B]"
                      />
                      <span className="font-medium text-foreground flex items-center gap-1.5 text-xs">
                        <DollarSign className="h-3.5 w-3.5 text-emerald-500" /> Keuangan (Saldo & Laporan Mutasi)
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                      <Checkbox
                        checked={formPermissions.products}
                        disabled={editingAdmin?.role === "OWNER"}
                        onCheckedChange={(checked) => {
                          setFormPermissions((prev) => ({ ...prev, products: !!checked }));
                        }}
                        className="data-[state=checked]:bg-[#00AA5B] data-[state=checked]:border-[#00AA5B]"
                      />
                      <span className="font-medium text-foreground flex items-center gap-1.5 text-xs">
                        <Package className="h-3.5 w-3.5 text-amber-500" /> Produk (Kelola Produk, Varian & Etalase)
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                      <Checkbox
                        checked={formPermissions.chat}
                        disabled={editingAdmin?.role === "OWNER"}
                        onCheckedChange={(checked) => {
                          setFormPermissions((prev) => ({ ...prev, chat: !!checked }));
                        }}
                        className="data-[state=checked]:bg-[#00AA5B] data-[state=checked]:border-[#00AA5B]"
                      />
                      <span className="font-medium text-foreground flex items-center gap-1.5 text-xs">
                        <MessageSquare className="h-3.5 w-3.5 text-blue-500" /> Customer Service (Chat & Ulasan Pembeli)
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 gap-2 flex-row justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDialogOpen(false)}
                  className="rounded-xl text-xs h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="bg-[#00AA5B] hover:bg-[#00924c] text-white rounded-xl text-xs h-9 font-bold gap-1.5 cursor-pointer"
                >
                  {isSubmitting
                    ? "Memproses..."
                    : editingAdmin
                      ? "Simpan Perubahan"
                      : "Kirim Undangan"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog open={!!deleteCandidate} onOpenChange={(open) => !open && setDeleteCandidate(null)}>
          <DialogContent className="w-[calc(100%-24px)] max-w-sm rounded-2xl p-0 bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] text-left">
              <div className="h-9 w-9 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center mb-2">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                Keluarkan Staf dari Toko?
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Apakah Anda yakin ingin mengeluarkan <b>{deleteCandidate?.name || deleteCandidate?.email}</b>? Seluruh hak akses Seller Center untuk akun ini akan dicabut seketika dan ia tidak akan dapat lagi mengelola toko Anda.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="p-3.5 sm:p-4 gap-2 flex-row justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteCandidate(null)}
                className="rounded-xl text-xs h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleConfirmDelete}
                className="rounded-xl text-xs h-9 font-bold cursor-pointer"
              >
                Keluarkan Staf
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Success Invitation Modal */}
        <Dialog open={isInviteSuccessModalOpen} onOpenChange={setIsInviteSuccessModalOpen}>
          <DialogContent className="w-[calc(100%-24px)] max-w-sm rounded-2xl p-5 bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] text-center space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-[#00AA5B] flex items-center justify-center mx-auto">
              <Mail className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                Undangan Berhasil Dibuat!
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Tautan undangan untuk <b>{newlyInvited?.admin.email}</b> telah siap. Calon staf wajib membuka tautan ini untuk menyetujui dan mengisi nama mereka.
              </DialogDescription>
            </div>

            <div className="space-y-1.5 text-left">
              <Label className="text-xs font-semibold text-foreground">Tautan Persetujuan</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  readOnly
                  value={newlyInvited?.url || ""}
                  className="h-9 text-xs font-mono bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] select-all rounded-xl"
                />
                <Button
                  onClick={() => {
                    if (newlyInvited?.url) {
                      navigator.clipboard.writeText(newlyInvited.url);
                      toast({
                        title: "Tautan Disalin! 📋",
                        description: "Kirim tautan ini ke calon admin tokomu.",
                      });
                    }
                  }}
                  className="bg-[#00AA5B] hover:bg-[#00924c] text-white h-9 px-3 text-xs font-bold rounded-xl shrink-0 gap-1 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin
                </Button>
              </div>
            </div>

            <DialogFooter className="pt-1">
              <Button
                onClick={() => setIsInviteSuccessModalOpen(false)}
                className="w-full rounded-xl text-xs font-bold h-9 bg-foreground text-background hover:opacity-90 cursor-pointer"
              >
                Selesai
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}
