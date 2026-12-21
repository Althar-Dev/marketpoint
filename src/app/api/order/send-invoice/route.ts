import { NextResponse } from "next/server";
import { sendTransactionInvoiceEmail, TransactionInvoiceParams } from "@/lib/invoice-mailer";

export async function POST(req: Request) {
  try {
    const body: TransactionInvoiceParams = await req.json();

    if (!body?.recipientEmail) {
      return NextResponse.json(
        { success: false, error: "Alamat email penerima wajib diisi." },
        { status: 400 }
      );
    }

    if (!body?.invoiceNumber || !body?.items || body.items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Data invoice dan rincian produk wajib disertakan." },
        { status: 400 }
      );
    }

    const result = await sendTransactionInvoiceEmail(body);

    return NextResponse.json({
      success: true,
      message: "Invoice email berhasil dikirim.",
      result,
    });
  } catch (err: any) {
    console.error("Gagal mengirim email invoice:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Gagal memproses pengiriman invoice." },
      { status: 500 }
    );
  }
}
