import { adminClient } from "@/lib/agent/catalogue";

// The sales and profit sums behind the Reports page and the manager's chat, so both always give the same number.

export const indianDay = (when: string | Date) => new Date(when).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Whole days in India, both included, as timestamps the database understands. */
export function dayRange(from: string, to: string): { start: string; end: string } {
  return {
    start: new Date(`${from}T00:00:00+05:30`).toISOString(),
    end: new Date(`${to}T23:59:59.999+05:30`).toISOString(),
  };
}

const money = (n: number) => Math.round(n * 100) / 100;

interface OrderItem { id?: string; name: string; price: number; quantity: number; category?: string }
interface SalesOrder {
  created_at: string;
  total: number;
  items: OrderItem[] | null;
  payment_type: string | null;
}

export async function websiteSales(from: string, to: string) {
  const sb = adminClient();
  const { start, end } = dayRange(from, to);
  const [orders, products] = await Promise.all([
    sb.from("orders")
      .select("created_at,total,items,payment_type")
      .gte("created_at", start)
      .lte("created_at", end)
      .neq("order_status", "cancelled")
      .order("created_at", { ascending: true }),
    sb.from("products").select("id,category"),
  ]);
  if (orders.error) throw new Error(`Read orders: ${orders.error.message}`);
  if (products.error) throw new Error(`Read products: ${products.error.message}`);

  const rows = orders.data as SalesOrder[];
  const categoryOf = new Map((products.data as { id: string; category: string }[]).map((p) => [p.id, p.category]));

  const days = new Map<string, { revenue: number; orders: number }>();
  const byProduct = new Map<string, { name: string; units: number; revenue: number }>();
  const byCategory = new Map<string, { units: number; revenue: number }>();
  const split = { prepaid: 0, prepaidOrders: 0, partial_cod: 0, codOrders: 0 };
  let revenue = 0;
  let units = 0;

  for (const order of rows) {
    const total = Number(order.total);
    revenue += total;
    const day = days.get(indianDay(order.created_at)) ?? { revenue: 0, orders: 0 };
    days.set(indianDay(order.created_at), { revenue: day.revenue + total, orders: day.orders + 1 });

    if (order.payment_type === "partial_cod") {
      split.partial_cod += total;
      split.codOrders++;
    } else {
      split.prepaid += total;
      split.prepaidOrders++;
    }

    for (const item of order.items ?? []) {
      const worth = item.price * item.quantity;
      units += item.quantity;
      const product = byProduct.get(item.id ?? item.name) ?? { name: item.name, units: 0, revenue: 0 };
      byProduct.set(item.id ?? item.name, { name: item.name, units: product.units + item.quantity, revenue: product.revenue + worth });
      const name = (item.id && categoryOf.get(item.id)) || item.category || "Other";
      const category = byCategory.get(name) ?? { units: 0, revenue: 0 };
      byCategory.set(name, { units: category.units + item.quantity, revenue: category.revenue + worth });
    }
  }

  const withAverage = <T extends { units: number; revenue: number }>(v: T) => ({
    ...v,
    revenue: money(v.revenue),
    avgPrice: v.units ? money(v.revenue / v.units) : 0,
  });
  const revenueByDay = Array.from(days, ([date, v]) => ({ date, revenue: money(v.revenue), orders: v.orders }));

  return {
    revenueByDay,
    revenueByProduct: Array.from(byProduct, ([id, v]) => ({ id, ...withAverage(v) })).sort((a, b) => b.revenue - a.revenue),
    revenueByCategory: Array.from(byCategory, ([category, v]) => ({ category, ...withAverage(v) })).sort((a, b) => b.revenue - a.revenue),
    aovByDay: revenueByDay.map((d) => ({ date: d.date, aov: money(d.revenue / d.orders) })),
    paymentSplit: { ...split, prepaid: money(split.prepaid), partial_cod: money(split.partial_cod) },
    totals: { revenue: money(revenue), orders: rows.length, units },
  };
}

interface CostOrder {
  total: number;
  items: OrderItem[] | null;
  shipping_fee: number | null;
  actual_shipping_cost: number | null;
  payment_type: string | null;
  amount_paid_online: number | null;
}
interface ProductCost { id: string; name: string; cost_price: number | null; packaging_cost: number | null }

/** Razorpay's fee on money paid online. */
const GATEWAY_FEE = 0.02;

export async function profitAndLoss(from: string, to: string) {
  const sb = adminClient();
  const { start, end } = dayRange(from, to);
  const [orders, ads, products] = await Promise.all([
    sb.from("orders")
      .select("total,items,shipping_fee,actual_shipping_cost,payment_type,amount_paid_online")
      .gte("created_at", start)
      .lte("created_at", end)
      .neq("order_status", "cancelled"),
    // Ad spend is entered by month, so every month the dates touch counts in full
    sb.from("ad_spend_entries").select("amount,month"),
    sb.from("products").select("id,name,cost_price,packaging_cost"),
  ]);
  if (orders.error) throw new Error(`Read orders: ${orders.error.message}`);
  if (ads.error) throw new Error(`Read ad spend: ${ads.error.message}`);
  if (products.error) throw new Error(`Read products: ${products.error.message}`);

  const costOf = new Map((products.data as ProductCost[]).map((p) => [p.id, p]));
  const missing = new Map<string, string>();
  let revenue = 0, cogs = 0, packaging = 0, shipping = 0, paidOnline = 0;

  const rows = orders.data as CostOrder[];
  for (const order of rows) {
    revenue += Number(order.total);
    shipping += Number(order.actual_shipping_cost ?? order.shipping_fee ?? 0);
    paidOnline += Number(order.payment_type === "partial_cod" ? order.amount_paid_online ?? 0 : order.total);
    for (const item of order.items ?? []) {
      const product = item.id ? costOf.get(item.id) : undefined;
      if (item.id && !product?.cost_price) missing.set(item.id, product?.name ?? item.name);
      cogs += Number(product?.cost_price ?? 0) * item.quantity;
      packaging += Number(product?.packaging_cost ?? 0) * item.quantity;
    }
  }

  const adSpend = (ads.data as { amount: number; month: string }[])
    .filter((e) => e.month.slice(0, 7) >= from.slice(0, 7) && e.month.slice(0, 7) <= to.slice(0, 7))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const gatewayFees = money(paidOnline * GATEWAY_FEE);

  return {
    revenue: money(revenue),
    cogs: money(cogs),
    packaging: money(packaging),
    shipping: money(shipping),
    gatewayFees,
    adSpend: money(adSpend),
    netProfit: money(revenue - cogs - packaging - shipping - gatewayFees - adSpend),
    ordersCount: rows.length,
    missingCostProducts: Array.from(missing, ([id, name]) => ({ id, name })),
  };
}
