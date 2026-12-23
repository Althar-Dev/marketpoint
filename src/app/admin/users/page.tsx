"use client";

import { useState, useEffect } from "react";
import { useFirestore, useCollection, useMemoFirebase } from "@/firebase";
import { collection, query, orderBy, limit } from "firebase/firestore";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Search,
  UserPlus,
  MoreHorizontal,
  Filter,
  Users as UsersIcon,
  ShieldCheck,
  UserCheck,
  Mail,
  ChevronRight
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function AdminUsersPage() {
  const db = useFirestore();
  const [mounted, setMounted] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  const usersQuery = useMemoFirebase(() => {
    return query(collection(db, "users"), orderBy("lastLogin", "desc"), limit(50));
  }, [db]);

  const { data: users, loading } = useCollection(usersQuery);

  if (!mounted) return null;

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header Section */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Manajemen Pengguna
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Pantau dan kelola hak akses seluruh basis pengguna platform.
            </p>
          </div>
          <Button className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white text-xs font-bold gap-1.5 shadow-xs ml-auto sm:ml-0 cursor-pointer">
            <UserPlus className="w-3.5 h-3.5" /> Tambah User
          </Button>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            { label: "Total Pengguna", value: users?.length || "0", icon: UsersIcon, bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20", color: "text-[#00AA5B]" },
            { label: "Admin Aktif", value: users?.filter((u: any) => u.admin).length || "0", icon: ShieldCheck, bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20", color: "text-blue-600 dark:text-blue-400" },
            { label: "User Terverifikasi", value: "84%", icon: UserCheck, bg: "bg-purple-50 dark:bg-purple-500/10 border-purple-200/70 dark:border-purple-500/20", color: "text-purple-600 dark:text-purple-400" },
            { label: "Registrasi Baru", value: "+12", icon: UserPlus, bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20", color: "text-amber-600 dark:text-amber-400" },
          ].map((stat, idx) => (
            <Card key={idx} className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg)}>
                    <stat.icon className={cn("w-4 h-4", stat.color)} />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-headline font-black text-foreground tracking-tight tabular-nums">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Users Card: Filter Toolbar + Table + Pagination */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari nama atau email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <Select defaultValue="all">
                <SelectTrigger className="h-9 w-36 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                  <Filter className="w-3.5 h-3.5 mr-1.5 opacity-60 shrink-0" />
                  <SelectValue placeholder="Peran" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="all" className="text-xs">Semua Peran</SelectItem>
                  <SelectItem value="admin" className="text-xs">Administrator</SelectItem>
                  <SelectItem value="user" className="text-xs">Regular User</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" className="h-9 px-3.5 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-white/[0.05] cursor-pointer">
                Ekspor CSV
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table className="w-full whitespace-nowrap min-w-[680px]">
              <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-5 py-3">Pengguna</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Peran</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Status</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">Login Terakhir</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-5">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  [1, 2, 3, 4, 5].map((i) => (
                    <TableRow key={i} className="border-b border-border/50 dark:border-white/[0.05]">
                      <TableCell className="px-5 py-3.5"><Skeleton className="h-9 w-44 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-5 w-16 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-16 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-24 rounded-lg" /></TableCell>
                      <TableCell className="px-5"><Skeleton className="h-7 w-7 rounded-lg ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : (
                  users?.filter((u: any) =>
                    u.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    u.email?.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map((u: any) => (
                    <TableRow key={u.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors group">
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] shrink-0">
                            <AvatarImage src={u.photoURL === "/assets/avatar/duck.png" ? "/assets/avatar/duck.png" : u.photoURL} referrerPolicy="no-referrer" />
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold rounded-xl uppercase">
                              {u.displayName?.substring(0, 1) || "U"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-foreground truncate">{u.displayName || "Anonymous"}</span>
                            <span className="text-[11px] text-muted-foreground truncate">{u.email}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <Badge variant="outline" className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-lg border",
                          u.admin
                            ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                            : "bg-neutral-100 dark:bg-white/[0.06] text-muted-foreground border-border/60 dark:border-white/[0.08]"
                        )}>
                          {u.admin ? "ADMIN" : "USER"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex items-center gap-1.5">
                          <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-xs text-muted-foreground font-medium">Aktif</span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <span className="text-xs text-muted-foreground font-medium tabular-nums">
                          {u.lastLogin ? new Date(u.lastLogin.seconds * 1000).toLocaleDateString("id-ID", { day: "2-digit", month: "short" }) : "-"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right px-5">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-[#00AA5B]/10 cursor-pointer">
                            <Mail className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-[#00AA5B]/10 cursor-pointer">
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Info */}
          <div className="px-4 sm:px-5 py-3.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between bg-[#FAFAFA] dark:bg-[#0F0F0F]">
            <p className="text-[11px] text-muted-foreground font-semibold tabular-nums">
              Menampilkan {users?.length || 0} Pengguna
            </p>
            <div className="flex gap-1.5">
              <Button variant="outline" disabled className="h-8 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold opacity-50">
                Sebelumnya
              </Button>
              <Button variant="outline" className="h-8 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-white/[0.05] cursor-pointer">
                Berikutnya
              </Button>
            </div>
          </div>
        </Card>

        {/* Bottom Security Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Kebijakan Keamanan</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Pastikan setiap pemberian hak akses administrator telah melalui verifikasi identitas resmi untuk menjaga integritas platform.
              </p>
            </div>
          </Card>
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Verifikasi Email</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Sebanyak <span className="text-[#00AA5B] font-semibold">84%</span> pengguna telah memverifikasi alamat email mereka.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
