import type { DbProduct } from "@/lib/supabase/types";

export interface Faq {
  question: string;
  answer: string;
}

interface ProductFacts {
  facts: [label: string, value: string][];
  faq: Faq[];
}

// Plain facts for shoppers, search engines and AI assistants to read and quote.
// Keep in step with the <facts> in lib/agent/knowledge.ts.
const FACTS: Record<string, ProductFacts> = {
  "incense-sticks": {
    facts: [
      ["Pack", "40 sticks"],
      ["Burn time", "About 40 minutes per stick"],
      ["Made from", "Cow dung and natural oils, with a Panchagavya formula"],
      ["Charcoal", "None"],
      ["Made by", "Hand-rolled"],
      ["Fragrances", "Sandalwood and Lavender"],
    ],
    faq: [
      {
        question: "Are Dhyom incense sticks charcoal-free?",
        answer:
          "Yes. They are hand-rolled from cow dung and natural oils with a Panchagavya formula, and contain no charcoal.",
      },
      {
        question: "How long does one incense stick burn?",
        answer: "About 40 minutes. Each pack has 40 sticks.",
      },
    ],
  },
  nakshatra: {
    facts: [
      ["Weight", "200 g"],
      ["Burn time", "Up to 40 hours"],
      ["Wax", "Natural soy wax, hand-poured"],
      ["Container", "Etched glass jar that casts star shadows when lit"],
      ["Fragrances", "Lavender, Sandalwood, Vanilla, Coffee and Citrus"],
    ],
    faq: [
      {
        question: "How long does the Nakshatra jar candle burn?",
        answer: "Up to 40 hours. The jar holds 200 g of natural soy wax.",
      },
      {
        question: "What is the difference between the Nakshatra and Mandala candles?",
        answer:
          "The Nakshatra is a 200 g candle in an etched glass jar and burns for up to 40 hours. The Mandala is a 120 g candle in a reusable travel tin and burns for up to 20 hours. Both are hand-poured in natural soy wax.",
      },
    ],
  },
  mandala: {
    facts: [
      ["Weight", "120 g"],
      ["Burn time", "Up to 20 hours"],
      ["Wax", "Natural soy wax, hand-poured"],
      ["Container", "Reusable travel tin"],
      ["Fragrances", "Lavender, Sandalwood, Coffee and Citrus"],
    ],
    faq: [
      {
        question: "How long does the Mandala tin candle burn?",
        answer: "Up to 20 hours. The tin holds 120 g of natural soy wax.",
      },
      {
        question: "Can the tin be used again?",
        answer: "Yes. The Mandala candle comes in a reusable travel tin.",
      },
    ],
  },
  ganesha: {
    facts: [
      ["Height", "About 4 inches"],
      ["Material", "Polyresin"],
      ["Colours", "Pink and Green"],
    ],
    faq: [
      {
        question: "How big is the Dhyom Ganesha idol?",
        answer: "It is about 4 inches tall.",
      },
      {
        question: "What is the Ganesha idol made of?",
        answer: "It is made of polyresin and comes in Pink or Green.",
      },
    ],
  },
  navagraha: {
    facts: [["Size", "Adjustable, fits all wrists"]],
    faq: [
      {
        question: "Which stone is linked with which graha?",
        answer:
          "In this collection, by tradition: Red Garnet for Surya, Rainbow Moonstone for Chandra, Carnelian for Mangal, Green Aventurine for Budh, Citrine for Guru, Clear Quartz for Shukra, Amethyst for Shani, Smoky Quartz for Rahu and Labradorite for Ketu.",
      },
      {
        question: "Will the bracelet fit my wrist?",
        answer: "Yes. The bracelets are adjustable and fit all wrists.",
      },
    ],
  },
};

const DELIVERY: Faq = {
  question: "How long does delivery take, and can I return it?",
  answer:
    "Dhyom ships across India. Orders leave in 1 to 2 business days and usually arrive in 5 to 7 business days. You can return unused items in their original packaging within 7 days of delivery. If you simply changed your mind, you pay the return courier.",
};

/** Facts for one product, or null for product types we have none for. */
export function productFacts(p: Pick<DbProduct, "collection" | "subcategory">): ProductFacts | null {
  const entry = FACTS[p.collection ?? ""] ?? FACTS[p.subcategory ?? ""];
  return entry ? { facts: entry.facts, faq: [...entry.faq, DELIVERY] } : null;
}
