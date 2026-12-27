import type { Metadata } from "next";
import Link from "next/link";
import { Ornament, SectionHead } from "@/components/ui/section-head";
import { JsonLd } from "@/components/ui/json-ld";
import { MANAGERS, MANAGERS_TEXT, tgLink } from "@/lib/contacts";

export const metadata: Metadata = {
  title: "Вопросы и ответы — Maison De Mari",
  description: "Что такое распив, как заказать, доставка по Ташкенту, полные флаконы, оплата и обмен.",
  alternates: { canonical: "/voprosy/" },
};


/**
 * Подложка под текстом поверх рельефа — как этикетка флакона: тёплая бумага (от белого к бумажному),
 * тонкая золотая рамка и внутренняя золотая линия, сверху по центру — фирменный ромб.
 */
const PANEL =
  "relative rounded-[1.75rem] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-card)_95%,transparent),color-mix(in_srgb,var(--color-paper)_95%,transparent))] shadow-[0_28px_60px_-34px_rgba(90,60,25,0.5)] ring-1 ring-gold/35 backdrop-blur-md " +
  "before:pointer-events-none before:absolute before:inset-[7px] before:rounded-[1.4rem] before:border before:border-gold/20";

/** ромб на верхней рамке плашки */
function Diamond() {
  return <span aria-hidden className="absolute -top-[5px] left-1/2 block size-2.5 -translate-x-1/2 rotate-45 border border-gold bg-paper" />;
}

/**
 * Частые вопросы. Только то, что бутик уже говорит на сайте: распив 5 и 10 мл в сумах, полные флаконы в наличии, цена в долларах,
 * заказ уходит менеджеру в Telegram (src/lib/contacts.ts), доставка по Ташкенту, стоимость, сроки, оплату и условия обмена называет менеджер.
 */
const QA: { id?: string; q: string; a: string }[] = [
  {
    q: "Что такое распив?",
    a: "Это аромат в маленьком флаконе на 5 или 10 мл. Так можно познакомиться с ароматом и поносить его несколько дней, прежде чем брать полный флакон.",
  },
  {
    q: "Какие объёмы и в какой валюте цены?",
    a: "Распив — 5 и 10 мл, цены в сумах. Полные флаконы в наличии, их цена в долларах. У некоторых ароматов цена указана «по запросу» — её назовёт менеджер в Telegram.",
  },
  {
    q: "Как оформить заказ?",
    a: `Выберите аромат и объём, положите в корзину и оформите заказ. Он придёт сообщением менеджеру в Telegram — ${MANAGERS_TEXT}, и менеджер подтвердит наличие, доставку и оплату. Можно и сразу написать менеджеру в Telegram.`,
  },
  {
    q: "Как работает доставка?",
    a: "Доставляем по Ташкенту, распив привозим в тот же день. Стоимость менеджер назовёт, когда подтвердит заказ.",
  },
  {
    q: "Есть ли полные флаконы в наличии?",
    a: "Да, полные флаконы в наличии. Менеджер подтвердит заказ в Telegram и назовёт стоимость и время доставки.",
  },
  {
    q: "Как оплатить?",
    a: "Способ оплаты менеджер подтвердит вместе с заказом в Telegram.",
  },
  {
    id: "vozvrat", // на этот ответ ссылается разметка для Google (RETURNS, src/lib/site.ts)
    q: "Можно ли обменять или вернуть заказ?",
    a: "Возврата нет, но заказ можно обменять. После заказа сайт выдаёт чек с QR-кодом. Сохраните его: по чеку менеджер найдёт заказ и уточнит условия обмена в Telegram.",
  },
  {
    q: "Как выбрать аромат, если не знаю, что взять?",
    a: "Загляните в каталог ароматов или в 3D-витрину, где флаконы можно рассмотреть со всех сторон. Начать удобно с распива на 5 мл. А если остались вопросы — напишите нам в Telegram.",
  },
];

export default function FaqPage() {
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-[760px] px-6 pb-24 pt-28 outline-none sm:pt-36">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: QA.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
        }}
      />
      <SectionHead id="faq-title" as="h1" eyebrow="Покупателям" title="Вопросы и ответы" />
      {/* подложка-«этикетка»: рельеф с цветами не мешает читать */}
      <div className={`mt-14 px-5 py-3 sm:px-10 sm:py-5 ${PANEL}`}>
        <Diamond />
        <div className="relative divide-y divide-gold/20">
          {QA.map((x, i) => (
            <details key={x.q} className="group">
              <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[2.25rem_1fr_auto] items-center gap-x-3 py-4 sm:grid-cols-[2.75rem_1fr_auto] [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="font-serif text-[1.05rem] italic text-gold/80 transition-colors group-open:text-gold">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-serif text-[clamp(1.1rem,2.2vw,1.32rem)] leading-snug text-ink transition-colors duration-300 group-hover:text-gold">{x.q}</span>
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full text-[1.1rem] leading-none text-gold ring-1 ring-gold/45 transition-[transform,background-color,color] duration-300 group-open:rotate-45 group-open:bg-gold group-open:text-paper"
                >
                  +
                </span>
              </summary>
              <p id={x.id} className="ml-[3rem] scroll-mt-44 border-l border-gold/40 pb-6 pl-4 pr-2 text-[15px] leading-relaxed text-ink/80 sm:ml-[3.5rem] sm:pr-12">{x.a}</p>
            </details>
          ))}
        </div>
      </div>
      <div className={`mt-12 px-6 py-10 text-center ${PANEL}`}>
        <Diamond />
        <p className="relative font-serif text-[clamp(1.5rem,3vw,1.9rem)] text-ink">Не нашли ответа?</p>
        <Ornament className="relative mt-4" />
        <p className="relative mt-4 text-[15px] text-soft">Для заказа и вопросов — менеджеры в Telegram.</p>
        <div className="relative mt-7 flex flex-wrap justify-center gap-3">
          {MANAGERS.map((m, i) => (
            <a
              key={m}
              href={tgLink(m)}
              target="_blank"
              rel="noopener"
              className={`inline-flex min-h-11 items-center rounded-full px-6 text-[14px] tracking-[0.04em] transition-colors ${i === 0 ? "bg-ink text-night hover:bg-ink/85" : "text-ink ring-1 ring-gold/50 hover:bg-gold/10"}`}
            >
              @{m}
            </a>
          ))}
          <Link href="/aromaty/" className="inline-flex min-h-11 items-center rounded-full px-6 text-[14px] tracking-[0.04em] text-ink ring-1 ring-gold/50 transition-colors hover:bg-gold/10">
            Смотреть ароматы
          </Link>
        </div>
      </div>
    </main>
  );
}
