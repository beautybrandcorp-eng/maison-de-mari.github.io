import Link from "next/link";
import type { ReactNode } from "react";
import type { Chip } from "@/data/catalog";
import { PHONE, PHONE_TEL, STORES } from "@/lib/contacts";
import { SITE } from "@/lib/site";
import { JsonLd } from "./json-ld";
import { SectionHead } from "./section-head";

const CHIP =
  "inline-flex min-h-11 items-center rounded-full bg-card/80 px-5 text-[14px] text-ink ring-1 ring-ink/12 transition-[color,box-shadow] duration-300 hover:text-gold hover:ring-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** ссылки-кнопки на бренды и темы; prefetch выключен: их много, заранее грузить все страницы незачем */
export function Chips({ items, className = "" }: { items: Chip[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap justify-center gap-2.5 ${className}`}>
      {items.map((c) => (
        <li key={c.href}>
          <Link prefetch={false} href={c.href} className={CHIP}>
            {c.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/** где купить: адреса, часы и телефон одной строкой каждый */
function Where() {
  return (
    <section aria-labelledby="where-title" className="mx-auto mt-20 max-w-[760px] rounded-3xl bg-card/80 px-6 py-8 text-center ring-1 ring-gold/25 sm:px-10">
      <h2 id="where-title" className="font-serif text-[24px] text-ink">
        Где купить в Ташкенте
      </h2>
      <ul className="mt-4 space-y-1.5 text-[16px] leading-relaxed text-ink/85">
        {STORES.map((s) => (
          <li key={s.badge}>
            {s.badge}, {s.address} — ежедневно {hm(s.hours[0])}–{hm(s.hours[1])}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[16px]">
        <a href={PHONE_TEL} className="inline-flex min-h-11 items-center text-ink underline decoration-gold/50 underline-offset-4 transition-colors hover:text-gold">
          {PHONE}
        </a>
      </p>
      <p className="text-[14px] text-soft">
        <Link href="/voprosy/" className="inline-flex min-h-11 items-center underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold">
          Доставка, оплата и обмен — вопросы и ответы
        </Link>
      </p>
    </section>
  );
}

/** Страница каталога для поиска: путь, заголовок, короткий рассказ, ароматы (children), адреса и соседние страницы */
export function CatalogPage({
  path,
  crumbs,
  eyebrow,
  h1,
  text,
  items = [],
  more,
  children,
}: {
  path: string;
  crumbs: Chip[];
  eyebrow: string;
  h1: string;
  text: string[];
  /** ароматы страницы — списком для поисковиков */
  items?: { slug: string; brand: string; name: string }[];
  more: { title: string; items: Chip[] }[];
  children: ReactNode;
}) {
  const trail = [{ href: "/", label: "Главная" }, ...crumbs, { href: path, label: h1 }];
  return (
    <main id="main" tabIndex={-1} className="pb-24 pt-28 outline-none sm:pt-36">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: `${SITE}${c.href}` })),
        }}
      />
      {items.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: h1,
            itemListElement: items.map((a, i) => ({ "@type": "ListItem", position: i + 1, name: `${a.brand} ${a.name}`, url: `${SITE}/aromaty/${a.slug}/` })),
          }}
        />
      )}
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <nav aria-label="Где вы" className="mb-6 text-center text-[13px] text-soft">
          {trail.slice(0, -1).map((c) => (
            <span key={c.href}>
              <Link prefetch={false} href={c.href} className="inline-flex min-h-11 items-center transition-colors hover:text-gold">
                {c.label}
              </Link>
              <span aria-hidden className="mx-2 text-gold/70">
                ◆
              </span>
            </span>
          ))}
          <span aria-current="page">{h1}</span>
        </nav>
        <SectionHead id="page-title" as="h1" eyebrow={eyebrow} title={h1} />
        <div className="mx-auto mt-8 max-w-[44rem] space-y-3 rounded-3xl bg-card/80 px-6 py-6 text-center text-[16px] leading-relaxed text-ink/85 ring-1 ring-gold/25 sm:px-10 sm:text-[17px]">
          {text.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        {children}
        <Where />
        {more.map((m) => (
          <section key={m.title} className="mt-16">
            <h2 className="text-center font-serif text-[24px] text-ink">{m.title}</h2>
            <Chips items={m.items} className="mt-6" />
          </section>
        ))}
      </div>
    </main>
  );
}
