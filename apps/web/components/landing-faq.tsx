import { faqJsonLd } from '@/lib/jsonld';
import { JsonLd } from './json-ld';

export type Faq = { question: string; answer: string };

/** Factual questions and answers for a landing page, with matching FAQPage structured data. */
export function LandingFaq({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return (
    <section aria-labelledby="faq-heading" className="border-t border-border pt-10">
      <JsonLd data={faqJsonLd(faqs)} />
      <h2 id="faq-heading" className="text-lg font-semibold">
        Frequently asked questions
      </h2>
      <div className="mt-4 divide-y divide-border rounded-lg border border-border bg-card">
        {faqs.map((f) => (
          <details key={f.question} className="group px-5 py-4">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              {f.question}
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
