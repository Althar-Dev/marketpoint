import { NextResponse } from "next/server";
import { incrementSponsoredMetric } from "@/lib/database/sponsored-db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const type = body.type === "click" ? "click" : "impression";
    const campaignIds: string[] = Array.isArray(body.campaignIds)
      ? body.campaignIds.map(String)
      : body.campaignId
      ? [String(body.campaignId)]
      : [];

    if (campaignIds.length > 0) {
      await incrementSponsoredMetric(campaignIds.slice(0, 30), type);
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false }, { status: 200 });
  }
}
