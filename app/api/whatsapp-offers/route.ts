import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildCustomers } from "@/lib/customers/build";
import { loadCustomerRows } from "@/lib/customers/load";
import { offerList } from "@/lib/customers/offers";

export const dynamic = "force-dynamic";

const sha256 = (value: string) => createHash("sha256").update(value).digest();

/** The n8n offer sender reads this list. It holds customer details, so it needs the key. */
export async function GET(req: NextRequest) {
  const key = process.env.DHYOM_N8N_KEY;
  const given = req.headers.get("authorization") ?? "";
  if (!key || !timingSafeEqual(sha256(given), sha256(`Bearer ${key}`))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  try {
    const [orders, contacts, choices] = await loadCustomerRows();
    return NextResponse.json(offerList(buildCustomers(orders, contacts, choices), choices));
  } catch (err) {
    console.error("[whatsapp-offers]", err);
    return NextResponse.json({ error: "Could not read the customer list" }, { status: 500 });
  }
}
