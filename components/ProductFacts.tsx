import { productFacts } from "@/lib/product-facts";
import type { DbProduct } from "@/lib/supabase/types";

const H2 = "font-display text-ivory text-xl leading-snug";

export default function ProductFacts({ product }: { product: DbProduct }) {
  const content = productFacts(product);
  if (!content) return null;

  return (
    <section className="border-t border-[rgba(196,163,115,0.10)] py-16 px-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">
        <div className="flex flex-col gap-6">
          <h2 className={H2}>Product details</h2>
          <dl className="flex flex-col">
            {content.facts.map(([label, value]) => (
              <div key={label} className="flex gap-6 py-3 border-b border-[rgba(196,163,115,0.12)]">
                <dt className="w-28 flex-shrink-0 font-body text-[rgba(196,163,115,0.80)]">{label}</dt>
                <dd className="font-body text-[rgba(245,237,224,0.75)]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-6">
          <h2 className={H2}>Common questions</h2>
          {content.faq.map((f) => (
            <div key={f.question} className="flex flex-col gap-2">
              <h3 className="font-display text-brass text-base leading-snug">{f.question}</h3>
              <p className="font-body text-[rgba(245,237,224,0.70)] leading-relaxed">{f.answer}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
