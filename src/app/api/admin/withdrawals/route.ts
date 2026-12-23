import { NextResponse } from "next/server";
import { getShopWithdrawals, processShopWithdrawal } from "@/lib/database/shop-balance";
import { verifyAdminRequest } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const withdrawals = await getShopWithdrawals();
    const pendingList = withdrawals.filter((w) => w.status === "PENDING");
    const completedList = withdrawals.filter((w) => w.status === "COMPLETED");
    const rejectedList = withdrawals.filter((w) => w.status === "REJECTED");

    return NextResponse.json({
      success: true,
      withdrawals,
      stats: {
        pendingCount: pendingList.length,
        pendingTotal: pendingList.reduce((acc, w) => acc + w.amount, 0),
        completedCount: completedList.length,
        completedTotal: completedList.reduce((acc, w) => acc + w.amount, 0),
        rejectedCount: rejectedList.length,
      },
    });
  } catch (error: any) {
    console.error("[API ADMIN WITHDRAWALS GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data penarikan dana." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { withdrawalId, status, adminNote } = body;

    if (!withdrawalId || (status !== "COMPLETED" && status !== "REJECTED")) {
      return NextResponse.json(
        { success: false, error: "withdrawalId dan status (COMPLETED / REJECTED) wajib diisi." },
        { status: 400 }
      );
    }

    const result = await processShopWithdrawal({
      withdrawalId,
      status,
      adminNote: typeof adminNote === "string" ? adminNote : "",
      processedBy: auth.email || auth.uid || "admin",
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.message || "Gagal memproses penarikan." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        status === "COMPLETED"
          ? "Penarikan dana berhasil ditandai selesai (sudah ditransfer)."
          : "Penarikan dana ditolak dan saldo telah dikembalikan ke saldo aktif toko.",
      withdrawal: result.withdrawal,
    });
  } catch (error: any) {
    console.error("[API ADMIN WITHDRAWALS PATCH ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memproses penarikan dana." },
      { status: 500 }
    );
  }
}
