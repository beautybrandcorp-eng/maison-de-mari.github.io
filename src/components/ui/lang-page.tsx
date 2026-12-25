import Link from "next/link";
import type { ReactNode } from "react";
import { aromas } from "@/data/aromas";
import { BRAND_CHIPS } from "@/data/catalog";
import { ORDER_TG, PHONE, PHONE_TEL, STORES } from "@/lib/contacts";
import { Chips } from "./catalog-page";
import { SectionHead } from "./section-head";

/**
 * Страница бутика на другом языке (/uz/ и /en/): тем, кто ищет «atir do‘koni Toshkent» или «perfume shop Tashkent».
 * Коротко о бутике, как заказать, адреса и ароматы; сами страницы ароматов — на русском.
 */
export type LangText = {
  lang: "uz" | "en";
  eyebrow: string;
  h1: string;
  intro: string[];
  howTitle: string;
  how: string[];
  storesTitle: string;
  /** адреса в написании этого языка — в том же порядке, что STORES */
  addresses: string[];
  daily: string;
  write: string;
  aromasTitle: string;
  aromasText: string;
  brandsTitle: string;
};

const PANEL = "rounded-3xl bg-card/80 p-6 ring-1 ring-gold/25 sm:p-8";
const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

export function LangPage({ t }: { t: LangText }) {
  const h2 = (s: ReactNode) => <h2 className="font-serif text-[24px] leading-snug text-ink">{s}</h2>;
  return (
    <main id="main" lang={t.lang} tabIndex={-1} className="mx-auto max-w-[1040px] px-5 pb-24 pt-28 outline-none sm:px-8 sm:pt-36">
      <SectionHead id="page-title" as="h1" eyebrow={t.eyebrow} title={t.h1} />
      <div className="mx-auto mt-8 max-w-[44rem] space-y-3 rounded-3xl bg-card/80 px-6 py-6 text-center text-[16px] leading-relaxed text-ink/85 ring-1 ring-gold/25 sm:px-10 sm:text-[17px]">
        {t.intro.map((x) => (
          <p key={x}>{x}</p>
        ))}
      </div>
      <div className="mt-12 grid gap-4 sm:gap-5 md:grid-cols-2">
        <section className={PANEL}>
          {h2(t.howTitle)}
          <ol className="mt-4 space-y-2.5 text-[16px] leading-relaxed text-ink/85">
            {t.how.map((x, i) => (
              <li key={x} className="grid grid-cols-[1.6rem_1fr]">
                <span aria-hidden className="font-serif italic text-gold">
                  {i + 1}
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className={PANEL}>
          {h2(t.storesTitle)}
          <ul className="mt-4 space-y-2.5 text-[16px] leading-relaxed text-ink/85">
            {STORES.map((s, i) => (
              <li key={s.badge}>
                {t.addresses[i]}
                <span className="block text-[14px] text-soft">
                  {t.daily} {hm(s.hours[0])}–{hm(s.hours[1])}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap gap-x-6 text-[16px]">
            <a href={PHONE_TEL} className="inline-flex min-h-11 items-center underline decoration-gold/50 underline-offset-4 hover:text-gold">
              {PHONE}
            </a>
            <a href={ORDER_TG} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center underline decoration-gold/50 underline-offset-4 hover:text-gold">
              {t.write}
            </a>
          </p>
        </section>
      </div>

      <section className="mt-16">
        <h2 className="text-center font-serif text-[28px] text-ink">{t.aromasTitle}</h2>
        <p className="mx-auto mt-3 max-w-[36rem] text-center text-[16px] leading-relaxed text-soft">{t.aromasText}</p>
        <ul className="mt-8 grid gap-x-8 sm:grid-cols-2">
          {aromas.map((a) => (
            <li key={a.slug} className="border-t border-gold/20 py-4">
              <Link prefetch={false} href={`/aromaty/${a.slug}/`} className="font-serif text-[18px] text-ink transition-colors hover:text-gold">
                {a.brand} {a.name}
              </Link>
              {t.lang === "uz" && <p className="mt-1 text-[14px] leading-relaxed text-soft">{a.description.uz}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14">
        <h2 className="text-center font-serif text-[24px] text-ink">{t.brandsTitle}</h2>
        <Chips items={BRAND_CHIPS} className="mt-6" />
      </section>
    </main>
  );
}
