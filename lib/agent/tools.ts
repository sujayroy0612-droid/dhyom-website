import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { adminClient, MAX_QUANTITY, type Catalogue, type CatalogueItem } from "@/lib/agent/catalogue";
import { whatsappUrl, type AgentEvent, type AgentProduct } from "@/lib/agent/events";

export interface ToolContext {
  catalogue: Catalogue;
  cart: { id: string; quantity: number }[];
  send: (event: AgentEvent) => void;
  allowOrderLookup: () => boolean;
}

const lineItems = z
  .array(
    z.object({
      product_id: z.string().describe("The id from search_products"),
      quantity: z.number().int().min(1).max(MAX_QUANTITY),
    })
  )
  .min(1)
  .max(10);

const ORDER_STATUS: Record<string, string> = {
  pending: "Order received, not dispatched yet",
  processing: "Being prepared, not dispatched yet",
  packed: "Packed, waiting for the courier",
  shipped: "Shipped and on the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function toCard(p: CatalogueItem): AgentProduct {
  const { id, name, price, label, category, subcategorySlug, imageUrl, href, inStock } = p;
  return { id, name, price, label, category, subcategorySlug, imageUrl, href, inStock };
}

function lastTenDigits(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export function buildTools({ catalogue, cart, send, allowOrderLookup }: ToolContext) {
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));

  function find(id: string): CatalogueItem {
    const product = byId.get(id);
    if (!product) throw new Error(`No product has id "${id}". Use an id from search_products.`);
    return product;
  }

  function totals(lines: { product: CatalogueItem; quantity: number }[]) {
    const subtotal = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
    return {
      subtotal_inr: subtotal,
      free_shipping_from_inr: catalogue.freeShippingFrom,
      shipping:
        subtotal >= catalogue.freeShippingFrom
          ? "free"
          : `extra, by pincode; ₹${catalogue.freeShippingFrom - subtotal} more for free shipping`,
    };
  }

  return [
    betaZodTool({
      name: "search_products",
      description:
        "Look up live products with prices and stock. Use it before you mention or recommend any product. " +
        "All filters are optional; with none, it returns the whole catalogue (about 20 products).",
      inputSchema: z.object({
        category: z.enum(["candle", "idol", "bracelet", "pooja-essentials", "gift"]).optional()
          .describe("pooja-essentials holds the incense sticks"),
        fragrance: z.string().optional().describe("For example lavender or sandalwood"),
        text: z.string().optional().describe("One word to find in the name, such as amethyst or mandala"),
        max_price: z.number().optional().describe("Highest price per item, in rupees"),
      }),
      run: ({ category, fragrance, text, max_price }) => {
        send({ type: "status", text: "Looking through the collection" });
        const has = (value: string | null, part: string) =>
          (value ?? "").toLowerCase().includes(part.trim().toLowerCase());
        const matches = catalogue.products.filter(
          (p) =>
            (!category || p.category === category) &&
            (!fragrance || has(p.fragrance, fragrance)) &&
            (!text || has(p.name, text) || has(p.label, text)) &&
            (max_price === undefined || p.price <= max_price)
        );
        if (matches.length === 0) return "No products match. Try fewer filters.";
        return JSON.stringify(
          matches.map((p) => ({
            product_id: p.id,
            name: p.name,
            category: p.category,
            fragrance: p.fragrance ?? undefined,
            price_inr: p.price,
            mrp_inr: p.mrp && p.mrp > p.price ? p.mrp : undefined,
            in_stock: p.inStock,
            details: p.details || undefined,
          }))
        );
      },
    }),

    betaZodTool({
      name: "show_products",
      description:
        "Show product cards (photo, price, link, Add to Cart button) in the chat. Use it whenever you recommend products.",
      inputSchema: z.object({ product_ids: z.array(z.string()).min(1).max(6) }),
      run: ({ product_ids }) => {
        const products = Array.from(new Set(product_ids)).map(find);
        send({ type: "products", products: products.map(toCard) });
        return `Shown to the visitor: ${products.map((p) => p.name).join(", ")}`;
      },
    }),

    betaZodTool({
      name: "calculate_total",
      description:
        "Add up a set of products and check free shipping. Use it for every total or budget instead of adding prices yourself.",
      inputSchema: z.object({ items: lineItems }),
      run: ({ items }) =>
        JSON.stringify(totals(items.map((i) => ({ product: find(i.product_id), quantity: i.quantity })))),
    }),

    betaZodTool({
      name: "add_to_cart",
      description:
        "Put products in the visitor's cart. Use it only when the visitor has clearly asked to add or buy specific products.",
      inputSchema: z.object({ items: lineItems }),
      run: ({ items }) => {
        const added = items.map((i) => ({ product: find(i.product_id), quantity: i.quantity }));
        const soldOut = added.filter((l) => !l.product.inStock);
        if (soldOut.length > 0) {
          throw new Error(
            `Nothing was added. Out of stock: ${soldOut.map((l) => l.product.name).join(", ")}`
          );
        }
        for (const line of added) {
          const existing = cart.find((c) => c.id === line.product.id);
          const quantity = Math.min((existing?.quantity ?? 0) + line.quantity, MAX_QUANTITY);
          if (existing) existing.quantity = quantity;
          else cart.push({ id: line.product.id, quantity });
        }
        send({
          type: "cart_add",
          items: added.map((l) => ({ product: toCard(l.product), quantity: l.quantity })),
        });
        const lines = cart.flatMap((c) => {
          const product = byId.get(c.id);
          return product ? [{ product, quantity: c.quantity }] : [];
        });
        return JSON.stringify({
          added: added.map((l) => `${l.quantity} x ${l.product.name}`),
          cart_now: lines.map((l) => `${l.quantity} x ${l.product.name}`),
          ...totals(lines),
        });
      },
    }),

    betaZodTool({
      name: "check_order",
      description:
        "Get the status and tracking of an order. Needs the order number and the phone number used at checkout.",
      inputSchema: z.object({ order_number: z.string().max(60), phone: z.string().max(25) }),
      run: async ({ order_number, phone }) => {
        if (!allowOrderLookup()) {
          return "Too many order checks from this visitor. Offer talk_to_team instead.";
        }
        send({ type: "status", text: "Checking your order" });
        const { data, error } = await adminClient()
          .from("orders")
          .select("phone,order_status,created_at,courier_name,awb_number,tracking_url")
          .eq("order_number", order_number.trim().toUpperCase())
          .maybeSingle();
        if (error) {
          console.error("[chat] order lookup failed:", error.message);
          return "The order system isn't responding. Offer talk_to_team.";
        }
        const given = lastTenDigits(phone);
        // One answer for both cases, so nobody can test which order numbers exist.
        if (!data || given.length !== 10 || lastTenDigits(data.phone ?? "") !== given) {
          return "No order matches that order number and phone number together. Ask the visitor to check both, or offer talk_to_team.";
        }
        return JSON.stringify({
          status: ORDER_STATUS[data.order_status] ?? data.order_status,
          ordered_on: String(data.created_at).slice(0, 10),
          courier: data.courier_name ?? undefined,
          tracking_number: data.awb_number ?? undefined,
          tracking_link: data.tracking_url ?? undefined,
        });
      },
    }),

    betaZodTool({
      name: "talk_to_team",
      description:
        "Show a button that opens WhatsApp with the Dhyom team, with a message already written for the visitor.",
      inputSchema: z.object({
        message: z.string().max(400)
          .describe("The message to the team in the visitor's voice, with the details they already gave"),
      }),
      run: ({ message }) => {
        send({ type: "whatsapp", url: whatsappUrl(message) });
        return "The WhatsApp button is now in the chat, just above your next message. Nothing is sent until the visitor taps it.";
      },
    }),
  ];
}
