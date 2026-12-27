"use client";

import Link from "next/link";
import { Monogram3D } from "./monogram-3d";
import { cartPanel } from "@/lib/cart";
import { MANAGERS, tgLink } from "@/lib/contacts";

/**
 * Подвал каждой страницы: объёмная 3D-монограмма MDM (мрамор и золото) с золотой надписью, под ним — как заказать, доставка, контакты
 * и нижняя строка. Только подтверждённые факты: заказы — менеджеры в Telegram (src/lib/contacts.ts), город — Ташкент,
 * распив 5 и 10 мл и полные флаконы; стоимость и время доставки называет менеджер.
 */

const label = "text-[11px] font-medium uppercase tracking-[0.3em] text-gold";
const body = "text-[15px] leading-relaxed text-soft";
const link = "text-ink underline decoration-gold/40 underline-offset-4 transition-colors hover:decoration-gold";

/** подборки, бренды и страницы на других языках — ссылки с каждой страницы (по ним ходят и поисковики) */
const CATALOG: { href: string; label: string; lang?: string }[] = [
  { href: "/brendy/", label: "Бренды" },
  { href: "/duhi/raspiv/", label: "Распив духов" },
  { href: "/duhi/zhenskie/", label: "Женские духи" },
  { href: "/duhi/muzhskie/", label: "Мужские духи" },
  { href: "/duhi/nishevye/", label: "Нишевая парфюмерия" },
  { href: "/uz/", label: "O‘zbekcha", lang: "uz" },
  { href: "/en/", label: "English", lang: "en" },
];

export function SiteFooter() {
  return (
    <footer aria-label="Подвал сайта" className="relative">
      <Monogram3D />
      <div className="mx-auto max-w-[1040px] px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="grid gap-12 border-t border-gold/30 pt-12 sm:grid-cols-3 sm:gap-10 sm:pt-14">
          <section id="kak-zakazat" aria-labelledby="f-order" className="scroll-mt-28">
            <h2 id="f-order" className={label}>
              Как заказать
            </h2>
            <ol className="mt-5 space-y-3">
              {[
                "Выберите аромат и объём распива — 5 или 10 мл.",
                "Положите в корзину и оформите заказ.",
                "Заказ придёт нам в Telegram — менеджер подтвердит наличие, доставку и оплату.",
              ].map((t, i) => (
                <li key={i} className={`grid grid-cols-[1.6rem_1fr] ${body}`}>
                  <span className="font-serif text-[17px] italic leading-relaxed text-gold">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </section>

          <section id="dostavka" aria-labelledby="f-delivery" className="scroll-mt-28">
            <h2 id="f-delivery" className={label}>
              Доставка
            </h2>
            <div className={`mt-5 space-y-3 ${body}`}>
              <p>Доставляем по Ташкенту. Стоимость и время менеджер назовёт, когда подтвердит заказ.</p>
              <p>Полные флаконы в наличии.</p>
              <p>
                <Link href="/voprosy/" className={link}>
                  Вопросы и ответы
                </Link>
              </p>
            </div>
          </section>

          <section id="kontakty" aria-labelledby="f-contacts" className="scroll-mt-28">
            <h2 id="f-contacts" className={label}>
              Контакты
            </h2>
            <div className={`mt-5 space-y-3 ${body}`}>
              {/* для заказа — менеджеры (src/lib/contacts.ts), ниже — Telegram самого бутика */}
              {[...MANAGERS.map((m) => ({ user: m, note: "Менеджер · для заказа" })), { user: "Maisondemari", note: "Maison De Mari в Telegram" }].map((c) => (
                <a key={c.user} href={tgLink(c.user)} target="_blank" rel="noopener" className="group flex min-h-11 items-center gap-3 text-ink">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full ring-1 ring-gold/40 transition-colors group-hover:bg-gold/10">
                    <svg aria-hidden viewBox="0 0 24 24" className="size-[18px] text-gold" fill="currentColor">
                      <path d="M21.5 4.3 18.4 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.6 13 2 11.6c-1-.3-1-1 .2-1.5L20.1 3.2c.8-.3 1.6.2 1.4 1.1Z" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block break-all text-[15px] underline decoration-gold/40 underline-offset-4 transition-colors group-hover:decoration-gold">@{c.user}</span>
                    <span className="block text-[13px] text-soft">{c.note}</span>
                  </span>
                </a>
              ))}
              <p>Ташкент, Узбекистан</p>
            </div>
          </section>
        </div>

        <nav aria-label="Каталог в подвале" className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink/10 pt-6 text-[13px]">
          {CATALOG.map((c) => (
            <Link key={c.href} prefetch={false} href={c.href} lang={c.lang} className={`min-h-11 content-center ${link}`}>
              {c.label}
            </Link>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-5 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Разделы в подвале" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] lg:shrink-0 lg:gap-x-[1.1rem]">
            <Link href="/" className={`min-h-11 content-center ${link}`}>
              Главная
            </Link>
            <Link href="/vitrina/" className={`min-h-11 content-center ${link}`}>
              Витрина
            </Link>
            <Link href="/aromaty/" className={`min-h-11 content-center ${link}`}>
              Ароматы
            </Link>
            <Link href="/poisk/" className={`min-h-11 content-center ${link}`}>
              Поиск
            </Link>
            <Link href="/izbrannoe/" className={`min-h-11 content-center ${link}`}>
              Избранное
            </Link>
            <Link href="/voprosy/" className={`min-h-11 content-center ${link}`}>
              Вопросы и ответы
            </Link>
            <Link href="/dannye/" prefetch={false} className={`min-h-11 content-center ${link}`}>
              Персональные данные
            </Link>
            <button type="button" onClick={() => cartPanel.open()} className={`min-h-11 ${link}`}>
              Корзина
            </button>
          </nav>
          <p className="text-[12px] tracking-[0.04em] text-balance text-soft sm:text-right">© {new Date().getFullYear()} Maison De Mari · парфюмерный бутик в Ташкенте</p>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
