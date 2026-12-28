import type { ChoiceRow } from "@/lib/customers/build";
import type { Customer } from "@/lib/customers/types";

export interface OfferList {
  /** Buyers who agreed to WhatsApp offers. */
  buyers: { name: string; phone: string; products: string[] }[];
  /** Phones that must not get offers. Hidden people count too. */
  blocked: string[];
}

const refused = (choice: string | null) => choice === "no" || choice === "hidden";

export function offerList(customers: Customer[], choices: ChoiceRow[]): OfferList {
  const blocked = new Set<string>();
  for (const c of choices) if (refused(c.choice) && !c.id.includes("@")) blocked.add(c.id);
  for (const c of customers) if (refused(c.choice) && c.phone) blocked.add(c.phone);

  return {
    buyers: customers
      .filter((c) => c.group === "buyer" && c.choice === "yes" && c.canWhatsApp && !blocked.has(c.phone!))
      .map((c) => ({ name: c.name, phone: c.phone!, products: c.products })),
    blocked: Array.from(blocked),
  };
}
