import Link from "next/link";
import type { PrivacyText } from "@/data/privacy";
import { ORDER_TG, PHONE, PHONE_TEL } from "@/lib/contacts";
import { Diamond, PANEL } from "./label-panel";
import { SectionHead } from "./section-head";

const H2 = "font-serif text-[clamp(1.35rem,2.6vw,1.6rem)] leading-snug text-ink";
const TEXT = "text-[16px] leading-relaxed text-ink/80";
const ask = (text: string) => `${ORDER_TG}?text=${encodeURIComponent(text)}`;

/** Страница о персональных данных: слева правила, справа — кто отвечает и готовые сообщения менеджеру */
export function PrivacyPage({ t }: { t: PrivacyText }) {
  return (
    <main id="main" lang={t.lang} tabIndex={-1} className="mx-auto max-w-[1100px] px-4 pb-24 pt-28 outline-none sm:px-8 sm:pt-36">
      <SectionHead id="pd-title" as="h1" eyebrow={t.eyebrow} title={t.title} />
      <div className="mx-auto mt-7 max-w-[34rem] text-center">
        <p className="text-[16px] leading-relaxed text-balance text-ink/85">{t.lead}</p>
        <Link
          href={t.other.href}
          lang={t.other.lang}
          hrefLang={t.other.lang}
          className="mt-1 inline-flex min-h-11 items-center text-[14px] text-ink underline decoration-gold/50 underline-offset-4 transition-colors hover:text-gold"
        >
          {t.other.label}
        </Link>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
        <div className={`px-6 py-9 sm:px-11 sm:py-11 ${PANEL}`}>
          <Diamond />
          <div className="relative space-y-10">
            <section aria-labelledby="pd-data">
              <h2 id="pd-data" className={H2}>
                {t.dataTitle}
              </h2>
              <dl className="mt-4 divide-y divide-gold/20 border-y border-gold/20">
                {t.data.map(([title, what, why]) => (
                  <div key={title} className="grid gap-1 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-6">
                    <dt className="font-serif text-[1.15rem] leading-snug text-gold">{title}</dt>
                    <dd className={TEXT}>
                      {what}
                      <span className="mt-1.5 block text-soft">{why}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            {t.sections.map((s) => (
              <section key={s.title}>
                <h2 className={H2}>{s.title}</h2>
                {s.text ? <p className={`mt-3 ${TEXT}`}>{s.text}</p> : null}
                {s.list ? (
                  <ul className={`mt-3 space-y-2 ${TEXT}`}>
                    {s.list.map((x) => (
                      <li key={x} className="relative pl-6 before:absolute before:left-0.5 before:top-[0.6em] before:size-[7px] before:rotate-45 before:border before:border-gold">
                        {x}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
            <p className="border-t border-gold/20 pt-5 text-[14px] text-soft">{t.updated}</p>
          </div>
        </div>

        <aside aria-labelledby="pd-who" className="lg:sticky lg:top-28">
          <div className={`px-6 py-9 sm:px-9 ${PANEL}`}>
            <Diamond />
            <div className="relative">
              <h2 id="pd-who" className={H2}>
                {t.card.title}
              </h2>
              <p className="mt-4 text-[16px] font-medium text-ink">{t.card.shop}</p>
              <ul className="mt-1.5 space-y-1.5 text-[15px] leading-snug text-soft">
                {t.card.addresses.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <p className="mt-5 text-[15px] leading-relaxed text-ink/80">{t.card.text}</p>
              <div className="mt-6 grid gap-2.5 text-[14px] tracking-[0.02em]">
                <a href={ask(t.card.askMsg)} target="_blank" rel="noopener" className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-5 text-center text-night transition-colors hover:bg-ink/85">
                  {t.card.ask}
                </a>
                <a href={ask(t.card.removeMsg)} target="_blank" rel="noopener" className="inline-flex min-h-12 items-center justify-center rounded-full px-5 text-center text-ink ring-1 ring-gold/50 transition-colors hover:bg-gold/10">
                  {t.card.remove}
                </a>
                <a href={PHONE_TEL} className="inline-flex min-h-11 items-center justify-center text-[16px] tabular-nums text-ink transition-colors hover:text-gold">
                  {PHONE}
                </a>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
