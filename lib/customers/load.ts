import { adminClient } from "@/lib/agent/catalogue";
import type { ChoiceRow, ContactRow, OrderRow } from "@/lib/customers/build";

const PAGE = 1000; // Supabase returns at most this many rows at a time

async function readAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await adminClient()
      .from(table).select(columns).order(orderBy).order("id").range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`Read ${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

export async function loadCustomerRows(): Promise<[OrderRow[], ContactRow[], ChoiceRow[]]> {
  return Promise.all([
    readAll<OrderRow>("orders", "customer_name,phone,email,shipping_city,shipping_state,items,total,order_status,parent_order_number,created_at", "created_at"),
    readAll<ContactRow>("contacts", "name,phone,email,tag,message,captured_at", "captured_at"),
    readAll<ChoiceRow>("whatsapp_choices", "id,choice,source,updated_at", "updated_at"),
  ]);
}
