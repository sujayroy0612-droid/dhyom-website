import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/agent/catalogue";

export interface OfflineSaleOrder {
  sale_date: string;
  channel: string;
  customer_name: string;
  location?: string;
  payment_mode: string;
  payment_status: string;
  amount_paid: number;
  notes?: string;
}
export interface OfflineSaleItem { product_id: string; quantity: number; unit_price: number }

// Atomically decrement stock for a list of items via the Postgres RPC.
export async function deductStock(sb: SupabaseClient, items: { product_id: string; quantity: number }[]) {
  const results = await Promise.all(
    items.map((i) => sb.rpc("decrement_product_stock", { p_product_id: i.product_id, p_quantity: i.quantity }))
  );
  for (const { error } of results) if (error) console.error("[offline-sales] stock:", error.message);
}

/** Saves the sale and takes its products out of stock. The same `id` is saved only once, so a second tap changes nothing. */
export async function createOfflineSale(order: OfflineSaleOrder, items: OfflineSaleItem[], id: string = crypto.randomUUID()): Promise<string> {
  const sb = adminClient();
  const { error: orderError } = await sb.from("offline_sales_orders").insert({ ...order, id, stock_deducted: true });
  if (orderError?.code === "23505") return id;
  if (orderError) throw new Error(orderError.message);

  const { error: itemsError } = await sb.from("offline_sales_items").insert(
    items.map((i) => ({
      order_id: id,
      product_id: i.product_id,
      quantity: i.quantity,
      unit_price: Number(i.unit_price),
      line_total: i.quantity * Number(i.unit_price),
    }))
  );
  if (itemsError) {
    await sb.from("offline_sales_orders").delete().eq("id", id);
    throw new Error(itemsError.message);
  }
  await deductStock(sb, items);
  return id;
}
