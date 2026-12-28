import type { Customer } from "@/lib/customers/types";

const GROUP = { buyer: "Website order", checkout: "Started checkout", enquiry: "Enquiry or sign-up" };

export const permission = (c: Customer) =>
  c.choice === "yes" ? "Yes" : c.choice === "no" ? "No" : "Not confirmed";

function cell(value: string | number): string {
  // Customers type these values, and a spreadsheet would run one that starts like a formula
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The first six columns match the customer sheet used for WhatsApp. */
export function toCsv(customers: Customer[]): string {
  const header = ["Name", "Phone", "Product bought", "Bought from", "Month", "OK to message", "Email", "City", "State", "Orders", "Total spent"];
  const rows = customers.map((c) => [
    c.name,
    c.phone ?? "",
    c.products.join(", "),
    GROUP[c.group],
    new Date(c.lastSeen).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
    permission(c),
    c.email ?? "",
    c.city,
    c.state,
    c.orders,
    c.spent,
  ]);
  return "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
