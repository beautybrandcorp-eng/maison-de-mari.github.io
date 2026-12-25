"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { countOf, useCart } from "@/lib/cart";
import { seenNews, useFavorites, useSeenNews } from "@/lib/saved";
import { news as baseNews, type News } from "@/data/news";
import { useLiveNews } from "@/lib/live";

/**
 * Шапка сайта — закреплена сверху: слева логотип, рядом разделы, справа круглые кнопки:
 * поиск (/poisk), уведомления (панель с новостями), избранное (/izbrannoe) и корзина (/korzina).
 * Наверху страницы шапка прозрачная, при прокрутке — бумажная подложка с размытием и тонкой золотой линией.
 * Компьютер и планшет (≥ 768 px): разделы строкой рядом с логотипом, текущий — золотой с чертой снизу.
 * Телефон: разделы — в меню по кнопке (их будет больше, в строку не поместятся).
 * Новый раздел — просто строка в SECTIONS.
 */
const SECTIONS: { href: string; label: string; match: (p: string) => boolean }[] = [
  { href: "/", label: "Главная", match: (p) => p === "/" },
  { href: "/vitrina/", label: "Витрина", match: (p) => p.startsWith("/vitrina") },
  { href: "/aromaty/", label: "Ароматы", match: (p) => p.startsWith("/aromaty") },
  { href: "/voprosy/", label: "Вопросы", match: (p) => p.startsWith("/voprosy") },
];

/** в меню телефона — ещё вход в админку (поиск, избранное и корзина там — в нижней панели, mobile-tabbar.tsx) */
const MOBILE_EXTRA: typeof SECTIONS = [{ href: "/admin/", label: "Админка", match: (p) => p.startsWith("/admin") }];

const EASE = [0.22, 1, 0.36, 1] as const;

export function SiteNav() {
  const path = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  // меню закрывается при переходе на другую страницу
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  // в админке — своя шапка
  if (path.startsWith("/admin")) return null;
  const solid = scrolled || open;

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      {/* подложка: прозрачно наверху, бумага с размытием при прокрутке */}
      <div
        aria-hidden
        className={`absolute inset-0 border-b bg-paper/80 backdrop-blur-md transition-[opacity,border-color] duration-500 ${solid ? "border-gold/25 opacity-100" : "border-transparent opacity-0"}`}
      />
      <div className="relative mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-4 sm:h-20 sm:px-8">
        {/* нажали мышью — снимаем фокус: иначе первая же клавиша рисует вокруг логотипа рамку; с клавиатуры рамка остаётся */}
        <Link href="/" onClick={(e) => e.detail > 0 && e.currentTarget.blur()} className="shrink-0 font-script text-[1.55rem] leading-none text-gold sm:text-[2rem]">
          Maison De Mari
        </Link>

        {/* разделы рядом с логотипом */}
        <nav aria-label="Разделы сайта" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {SECTIONS.map((s) => {
              const on = s.match(path);
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    aria-current={on ? "page" : undefined}
                    className={`group relative inline-flex h-11 items-center px-3.5 text-[11px] font-medium uppercase tracking-[0.24em] transition-colors duration-300 ${on ? "text-gold" : "text-ink hover:text-gold"}`}
                  >
                    {s.label}
                    <span
                      aria-hidden
                      className={`absolute inset-x-3.5 bottom-2 h-px origin-left bg-gold transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <RoundLink href="/poisk/" label="Поиск" active={path.startsWith("/poisk")} className="max-md:hidden">
            <SearchIcon />
          </RoundLink>
          <Bell path={path} />
          <FavButton active={path.startsWith("/izbrannoe")} />
          <CartButton active={path.startsWith("/korzina")} />
          {/* вход в админку; на телефоне — в меню */}
          <RoundLink href="/admin/" label="Админка" className="max-md:hidden">
            <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              <path d="M12 15v1.5" />
            </svg>
          </RoundLink>
          {/* телефон: кнопка меню */}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            className="grid size-10 place-items-center rounded-full bg-card/85 text-ink ring-1 ring-ink/15 backdrop-blur-md sm:size-11 md:hidden"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <motion.path animate={{ d: open ? "M6 6l12 12" : "M4 8h16" }} transition={{ duration: 0.3, ease: EASE }} />
              <motion.path animate={{ d: open ? "M6 18L18 6" : "M4 16h16" }} transition={{ duration: 0.3, ease: EASE }} />
            </svg>
          </button>
        </div>
      </div>

      {/* телефон: меню разделов */}
      <AnimatePresence>
        {open && (
          <motion.nav
            id="site-menu"
            aria-label="Разделы сайта"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}
            transition={{ duration: 0.35, ease: EASE }}
            className="relative border-b border-gold/25 bg-paper/95 backdrop-blur-md md:hidden"
          >
            <ul className="px-4 pb-4 pt-1">
              {[...SECTIONS, ...MOBILE_EXTRA].map((s) => {
                const on = s.match(path);
                return (
                  <li key={s.href} className="border-t border-ink/10 first:border-t-0">
                    <Link
                      href={s.href}
                      onClick={() => setOpen(false)}
                      aria-current={on ? "page" : undefined}
                      className={`flex h-14 items-center justify-between font-serif text-[22px] ${on ? "text-gold" : "text-ink"}`}
                    >
                      {s.label}
                      {on && <span aria-hidden className="size-1.5 rounded-full bg-gold" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

/** число в корзине: подпрыгивает и перелистывается, когда меняется */
function Count({ n }: { n: number }) {
  return (
    <span className="relative grid h-7 min-w-7 place-items-center overflow-hidden rounded-full bg-gold px-2 text-xs font-semibold tracking-normal text-night tabular-nums">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={n}
          initial={{ y: "110%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-110%", opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.2, 0.9, 0.3, 1.2] }}
        >
          {n}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const ROUND =
  "relative grid size-10 place-items-center rounded-full bg-card/85 shadow-[0_14px_30px_-18px_rgba(70,45,20,0.45)] ring-1 backdrop-blur-md transition-[color,box-shadow] duration-300 hover:text-gold hover:ring-gold/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:size-11";
const ring = (active?: boolean) => (active ? "text-gold ring-gold/60" : "text-ink ring-ink/15");

/** круглая кнопка-ссылка в шапке (поиск, избранное, корзина) */
function RoundLink({ href, label, active, className = "", children }: { href: string; label: string; active?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={`${ROUND} ${ring(active)} ${className}`}>
      {children}
    </Link>
  );
}

/** число на уголке кнопки; пусто — не показываем */
function Badge({ n }: { n: number }) {
  return (
    <AnimatePresence initial={false}>
      {n > 0 && (
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 0.8, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="absolute -right-1.5 -top-1.5"
        >
          <Count n={n} />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** корзина: круглая кнопка с сумкой — ведёт на страницу корзины, число — золотым кружком на уголке */
function CartButton({ active }: { active: boolean }) {
  const n = countOf(useCart());
  return (
    <motion.span key={n} initial={false} animate={n ? { y: [0, -4, 1, 0] } : undefined} transition={{ duration: 0.6, ease: [0.3, 1.6, 0.5, 1] }} className="block max-md:hidden">
      <RoundLink href="/korzina/" label={`Корзина: ${n}`} active={active}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8h12l-1 12H7L6 8Z" />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </svg>
        <Badge n={n} />
      </RoundLink>
    </motion.span>
  );
}

/** избранное: сердце, число — сколько ароматов отложено; на телефоне — в нижней панели */
function FavButton({ active }: { active: boolean }) {
  const n = useFavorites().length;
  return (
    <RoundLink href="/izbrannoe/" label={`Избранное: ${n}`} active={active} className="max-md:hidden">
      <HeartIcon filled={n > 0} />
      <Badge n={n} />
    </RoundLink>
  );
}

/** уведомления: колокольчик, непрочитанные — число; по нажатию — панель с новостями и новинками */
function Bell({ path }: { path: string }) {
  // уведомления из админки (акции, новости) — сверху, дальше новинки из кода
  const remote = useLiveNews();
  const news: News[] = useMemo(
    () => [
      ...remote.map((x) => ({ id: `db-${x.id}`, tag: x.tag, title: x.title, text: x.text, img: x.img ?? undefined, href: x.href || "/" })),
      ...baseNews,
    ],
    [remote],
  );
  const seen = useSeenNews();
  const unread = news.filter((x) => !seen.includes(x.id)).length;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Уведомления: ${unread} новых` : "Уведомления"}
        className={`${ROUND} ${ring(open)}`}
      >
        <motion.svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[18px] origin-top"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          animate={unread ? { rotate: [0, 14, -11, 7, -4, 0] } : undefined}
          transition={{ duration: 1.1, delay: 1.2, ease: "easeInOut" }}
        >
          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" />
          <path d="M10 20.5a2 2 0 0 0 4 0" />
        </motion.svg>
        <Badge n={unread} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
            transition={{ duration: 0.32, ease: EASE }}
            className="fixed inset-x-3 top-[4.25rem] origin-top overflow-hidden rounded-2xl bg-card text-ink shadow-[0_30px_70px_-30px_rgba(60,40,15,0.55)] ring-1 ring-gold/25 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+12px)] sm:w-[26rem] sm:origin-top-right"
          >
            <div className="flex items-center justify-between gap-4 border-b border-gold/20 px-5 py-4">
              <h2 id={titleId} className="font-serif text-[1.35rem] leading-none">
                Уведомления
              </h2>
              <button
                type="button"
                disabled={!unread}
                onClick={() => seenNews.add(news.map((x) => x.id))}
                className="min-h-9 text-[11px] font-medium uppercase tracking-[0.2em] text-gold transition-opacity hover:opacity-75 disabled:text-soft/60"
              >
                Прочитать всё
              </button>
            </div>
            <ul className="no-scrollbar max-h-[min(70vh,30rem)] overflow-y-auto overscroll-contain">
              {news.map((x) => {
                const fresh = !seen.includes(x.id);
                const ext = x.href.startsWith("http");
                const inner = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.24em] text-gold">
                        {fresh && <span aria-label="новое" className="size-1.5 rounded-full bg-gold" />}
                        {x.tag}
                      </span>
                      <span className="mt-1.5 block font-serif text-[17px] leading-snug">{x.title}</span>
                      <span className="mt-1 line-clamp-2 block text-[13px] leading-relaxed text-soft">{x.text}</span>
                    </span>
                    {x.img && (
                      <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-paper p-1.5 ring-1 ring-ink/[0.06]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={x.img} alt="" loading="lazy" className="size-full object-contain" />
                      </span>
                    )}
                  </>
                );
                const cls = `flex items-center gap-4 border-b border-ink/[0.07] px-5 py-4 transition-colors last:border-b-0 hover:bg-gold/[0.07] ${fresh ? "bg-gold/[0.045]" : ""}`;
                const mark = () => {
                  seenNews.add([x.id]);
                  setOpen(false);
                };
                return (
                  <li key={x.id}>
                    {ext ? (
                      <a href={x.href} target="_blank" rel="noopener" onClick={mark} className={cls}>
                        {inner}
                      </a>
                    ) : (
                      <Link href={x.href} onClick={mark} className={cls}>
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4.5 4.5" />
    </svg>
  );
}

export function HeartIcon({ filled = false, className = "size-[18px]" }: { filled?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" />
    </svg>
  );
}

export default SiteNav;
