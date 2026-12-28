import type { Choice, Customer, Group } from "@/lib/customers/types";

export interface OrderRow {
  customer_name: string | null;
  phone: string | null;
  email: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  items: { name: string; quantity: number; isHamperBox?: boolean }[] | null;
  total: number;
  order_status: string;
  parent_order_number: string | null;
  created_at: string;
}

export interface ContactRow {
  name: string | null;
  phone: string | null;
  email: string | null;
  tag: string;
  message: string | null;
  captured_at: string;
}

export interface ChoiceRow {
  id: string;
  choice: Choice;
  source: "checkout" | "owner";
  updated_at: string;
}

/** Google's checkout checker fills in the form with these addresses. */
const BOT_EMAIL = /@storebotmail\.joonix\.net$/;

export function cleanPhone(raw: string | null): string | null {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length < 7) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

const cleanEmail = (raw: string | null) => raw?.trim().toLowerCase() || null;
const isIndianMobile = (phone: string | null) => /^91[6-9]\d{9}$/.test(phone ?? "");

interface Person {
  orders: OrderRow[];
  contacts: ContactRow[];
}

/** One entry per person. Rows belong to the same person when they share a phone or an email. */
export function buildCustomers(orders: OrderRow[], contacts: ContactRow[], choices: ChoiceRow[]): Customer[] {
  const people = new Set<Person>();
  const byKey = new Map<string, Person>();

  function personFor(row: { phone: string | null; email: string | null }): Person | null {
    const keys = [cleanPhone(row.phone), cleanEmail(row.email)].filter((k): k is string => k !== null);
    if (keys.length === 0 || keys.some((k) => BOT_EMAIL.test(k))) return null;
    const known = Array.from(new Set(keys.map((k) => byKey.get(k)).filter((p): p is Person => !!p)));
    const person = known[0] ?? { orders: [], contacts: [] };
    people.add(person);
    for (const other of known.slice(1)) {
      person.orders.push(...other.orders);
      person.contacts.push(...other.contacts);
      people.delete(other);
      byKey.forEach((p, k) => { if (p === other) byKey.set(k, person); });
    }
    keys.forEach((k) => byKey.set(k, person));
    return person;
  }

  for (const order of orders) personFor(order)?.orders.push(order);
  for (const contact of contacts) personFor(contact)?.contacts.push(contact);

  const choiceById = new Map(choices.map((c) => [c.id, c]));

  return Array.from(people)
    .map((person) => describe(person, choiceById))
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

function describe({ orders, contacts }: Person, choiceById: Map<string, ChoiceRow>): Customer {
  const newestOrders = [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const newestContacts = [...contacts].sort((a, b) => b.captured_at.localeCompare(a.captured_at));
  const kept = newestOrders.filter((o) => o.order_status !== "cancelled");
  const rows = [...newestOrders, ...newestContacts];

  const phones = rows.map((r) => cleanPhone(r.phone)).filter((p): p is string => p !== null);
  const phone = phones.find(isIndianMobile) ?? phones[0] ?? null;
  const emails = rows.map((r) => cleanEmail(r.email)).filter((e): e is string => e !== null);

  const latest = [...phones, ...emails]
    .map((id) => choiceById.get(id))
    .filter((c): c is ChoiceRow => !!c)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

  const tags = contacts.map((c) => c.tag);
  let group: Group = "enquiry";
  // The "buyer" tag also covers people whose old order was deleted from the admin
  if (kept.length > 0 || (orders.length === 0 && tags.includes("buyer"))) group = "buyer";
  else if (orders.length > 0 || tags.includes("checkout_started")) group = "checkout";

  const address = newestOrders.find((o) => o.shipping_city);
  const products = kept.flatMap((o) => (o.items ?? []).filter((i) => !i.isHamperBox).map((i) => i.name));

  return {
    id: phone ?? emails[0],
    group,
    name: newestOrders.find((o) => o.customer_name?.trim())?.customer_name?.trim()
      ?? newestContacts.find((c) => c.name?.trim())?.name?.trim() ?? "",
    phone,
    canWhatsApp: isIndianMobile(phone),
    email: emails[0] ?? null,
    city: address?.shipping_city ?? "",
    state: address?.shipping_state ?? "",
    products: Array.from(new Set(products)),
    // An add-on bought after checkout is saved as a second order
    orders: kept.filter((o) => !o.parent_order_number).length,
    spent: kept.reduce((sum, o) => sum + Number(o.total), 0),
    lastSeen: kept[0]?.created_at ?? [newestOrders[0]?.created_at, newestContacts[0]?.captured_at].filter(Boolean).sort().pop()!,
    message: newestContacts.find((c) => c.message)?.message ?? null,
    choice: latest?.choice ?? null,
    choiceSource: latest?.source ?? null,
  };
}
