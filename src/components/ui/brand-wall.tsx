"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useHidden } from "@/lib/live";
import { aromas, type AromaWithImages } from "@/data/aromas";
import { AromaCard, plural } from "./aroma-card";
import { SectionHead } from "./section-head";
import { ORDER_TG } from "@/lib/contacts";

/**
 * «Бренды в бутике» — стена квадратных плиток с фирменными логотипами брендов (надпись как в оригинале, у кого есть — эмблема).
 * Появляются по очереди при прокрутке; при наведении плитка приподнимается, логотип золотеет, пробегает блик и прочерчивается черта;
 * нажатие — плитка «вдавливается» и становится золотой, ниже раскрываются ароматы бренда. Повторное нажатие — закрыть.
 * Стена сворачивается: по умолчанию видны два ряда (второй тает книзу), кнопка под ней раскрывает все бренды и сворачивает обратно.
 */
const EASE = [0.22, 1, 0.36, 1] as const;

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Фирменные логотипы (public/brands/*.webp — силуэт на прозрачном фоне, красится цветом через mask):
 * file, соотношение сторон и вид — «word» (надпись бренда, как в оригинале; имя отдельно не пишем)
 * или «mark» (эмблема без надписи — под ней имя бренда). У кого логотипа нет — имя набрано в духе надписи.
 */
type Logo = { file: string; ar: number; kind: "word" | "mark"; /** поправка размера для тонких и мелких логотипов */ s?: number };
const LOGO: Record<string, Logo> = {
  Amouage: { file: "amouage", ar: 1.53, s: 1.45, kind: "word" },
  "Attar Collection": { file: "attar-collection", ar: 0.99, s: 1.3, kind: "word" },
  Bvlgari: { file: "bvlgari", ar: 10.16, kind: "word" },
  Byredo: { file: "byredo", ar: 4.81, kind: "word" },
  "Carolina Herrera": { file: "carolina-herrera", ar: 16, s: 1.1, kind: "word" },
  Chanel: { file: "chanel", ar: 6.4, kind: "word" },
  Chopard: { file: "chopard", ar: 2.44, s: 1.15, kind: "word" },
  "Clive Christian": { file: "clive-christian-mark", ar: 1.18, kind: "mark" },
  Creed: { file: "creed", ar: 2.55, kind: "word" },
  Dior: { file: "dior", ar: 2.52, kind: "word" },
  "Dolce & Gabbana": { file: "dolce-gabbana-mark", ar: 1.4, kind: "mark" },
  "Dries Van Noten": { file: "dries-van-noten", ar: 16.84, kind: "word" },
  "Essential Parfums": { file: "essential-parfums", ar: 3.14, s: 1.5, kind: "word" },
  Guerlain: { file: "guerlain", ar: 7.36, kind: "word" },
  Hermès: { file: "hermes", ar: 1.71, s: 1.2, kind: "word" },
  "Hormone Paris": { file: "hormone-paris", ar: 2.48, s: 1.3, kind: "word" },
  Lattafa: { file: "lattafa", ar: 0.76, s: 1.25, kind: "word" },
  "Louis Vuitton": { file: "louis-vuitton", ar: 0.82, s: 1.2, kind: "word" },
  "Maison Crivelli": { file: "maison-crivelli", ar: 8.89, s: 1.05, kind: "word" },
  "Orto Parisi": { file: "orto-parisi", ar: 10.16, s: 1.05, kind: "word" },
  "Parfums de Marly": { file: "parfums-de-marly", ar: 8, s: 1.3, kind: "word" },
  "Penhaligon’s": { file: "penhaligons", ar: 6.21, s: 1.25, kind: "word" },
  Phlur: { file: "phlur", ar: 5.61, kind: "word" },
  Prada: { file: "prada", ar: 6.53, kind: "word" },
  "Tom Ford": { file: "tom-ford", ar: 6.81, kind: "word" },
  Versace: { file: "versace-mark", ar: 1.96, s: 1.4, kind: "word" },
  "Vilhelm Parfumerie": { file: "vilhelm", ar: 3.28, s: 1.4, kind: "word" },
  YSL: { file: "ysl", ar: 5.57, s: 1.15, kind: "word" },
  "Zielinski & Rozen": { file: "zielinski-rozen", ar: 4.71, s: 1.2, kind: "word" },
};

/** размер логотипа в плитке: одинаковый «вес» у узких и широких — ширина ∝ √(соотношение), с пределами по ширине и высоте */
const logoBox = ({ ar, kind, s = 1 }: Logo) => {
  const maxH = (kind === "mark" ? 36 : 46) * s; // % ширины плитки
  const w = Math.min(84, 32 * s * Math.sqrt(ar), maxH * ar);
  return { width: `${w}%`, aspectRatio: String(ar) };
};

/**
 * Две плитки-действия в конце стены занимают все пустые места последнего ряда (3 / 4 / 6 колонок):
 * [ширина первой, ширина второй] в колонках. Если пустое место одно — первая закрывает ряд, вторая — новый ряд целиком.
 */
const actionSpans = (b: number, c: number): [number, number] => {
  const free = b % c ? c - (b % c) : c;
  return free >= 2 ? [Math.ceil(free / 2), Math.floor(free / 2)] : [1, c];
};
/** классы готовыми строками (Tailwind их видит); --k — сколько колонок у плитки, по нему её высота = высоте ряда */
const SPAN = {
  base: ["", "col-span-1 [--k:1]", "col-span-2 [--k:2]", "col-span-3 [--k:3]"],
  md: ["", "md:col-span-1 md:[--k:1]", "md:col-span-2 md:[--k:2]", "md:col-span-3 md:[--k:3]", "md:col-span-4 md:[--k:4]"],
  lg: ["", "lg:col-span-1 lg:[--k:1]", "lg:col-span-2 lg:[--k:2]", "lg:col-span-3 lg:[--k:3]", "lg:col-span-4 lg:[--k:4]", "lg:col-span-5 lg:[--k:5]", "lg:col-span-6 lg:[--k:6]"],
};
/** свёрнутая стена — два ряда */
const ROWS_SHUT = 2;

type Brand = { name: string; logo?: Logo; items: AromaWithImages[] };
const BRANDS: Brand[] = [...new Set(aromas.map((a) => a.brand))]
  .sort((a, b) => a.localeCompare(b, "en"))
  .map((name) => ({ name, logo: LOGO[name], items: aromas.filter((a) => a.brand === name) }));
const SPANS = [actionSpans(BRANDS.length, 3), actionSpans(BRANDS.length, 4), actionSpans(BRANDS.length, 6)] as const;
const spanCls = (k: 0 | 1) => `@container ${SPAN.base[SPANS[0][k]]} ${SPAN.md[SPANS[1][k]]} ${SPAN.lg[SPANS[2][k]]}`;

export function BrandWall() {
  const [sel, setSel] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  // скрытые и удалённые в админке ароматы у бренда не показываем
  const off = useHidden();
  const found = BRANDS.find((b) => b.name === sel);
  const brand = found && { ...found, items: found.items.filter((a) => !off.has(a.slug)) };
  // свернуть / раскрыть стену: open — раскрыта, settled — раскрытие доехало (тогда тени и подъём плиток не обрезаются)
  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const shut = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // сколько колонок сейчас: плитки ниже двух рядов в свёрнутой стене недоступны клавиатуре и диктору (inert)
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const ro = new ResizeObserver(() => setCols(getComputedStyle(ul).gridTemplateColumns.split(" ").length));
    ro.observe(ul);
    return () => ro.disconnect();
  }, []);
  const hidden = (i: number) => !open && i >= cols * ROWS_SHUT;
  // логотипы (29 файлов) грузим, когда стена подошла к экрану, а не вместе с первым экраном
  const [near, setNear] = useState(false);
  useEffect(() => {
    const ul = list.current;
    if (!ul || near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "800px" });
    io.observe(ul);
    return () => io.disconnect();
  }, [near]);

  // Высота в покое задана классами (свёрнутая считается в CSS — без скачка при загрузке), а переход между
  // двумя высотами — анимацией: от нынешней высоты к высоте всей стены или двух рядов.
  const toggle = () => {
    const el = shut.current;
    const ul = list.current;
    const next = !open;
    setSettled(false);
    setOpen(next);
    if (!el || !ul) return;
    const from = el.getBoundingClientRect().height;
    let to = el.scrollHeight;
    if (!next) {
      const cols = getComputedStyle(ul).gridTemplateColumns.split(" ").length;
      const row = ul.children[cols * (ROWS_SHUT - 1)] as HTMLElement | undefined;
      to = row ? ul.offsetTop + row.offsetTop + row.offsetHeight : from;
      // сворачивают, проскролив стену вниз, — возвращаем к её началу, чтобы не оказаться ниже раздела
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
    if (reduce) {
      if (next) setSettled(true);
      return;
    }
    el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }).onfinish = () => {
      if (next) setSettled(true);
    };
  };

  const pick = (name: string) => {
    const next = sel === name ? null : name;
    setSel(next);
    if (next)
      window.setTimeout(() => panel.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }), 120);
  };

  const grid: Variants = { show: { transition: { staggerChildren: reduce ? 0 : 0.035 } } };
  const cell: Variants = {
    hide: { opacity: 0, y: reduce ? 0 : 18, scale: reduce ? 1 : 0.96 },
    show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE } },
  };

  return (
    <section aria-labelledby="brands-title" className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <SectionHead id="brands-title" eyebrow={`${BRANDS.length} домов парфюмерии`} title="Бренды в бутике" />

        {/* --c — колонок, --g — промежуток: по ним в CSS считается высота двух рядов (свёрнутая стена) и высота широких плиток */}
        <div className="@container mt-12 [--c:3] [--g:10px] sm:mt-14 sm:[--g:16px] md:[--c:4] lg:[--c:6]">
          {/* поля по 12 px вокруг — чтобы подъём и тени плиток не обрезались краем; свёрнутая — два ряда, второй тает книзу */}
          <div
            ref={shut}
            id="brand-wall"
            className={`relative -mx-3 px-3 pt-3 ${
              open
                ? settled
                  ? "overflow-visible"
                  : "overflow-hidden"
                : "h-[calc(2*(100cqw_-_(var(--c)_-_1)*var(--g))/var(--c)_+_var(--g)_+_0.75rem)] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_58%,transparent)]"
            }`}
          >
            <motion.ul
              ref={list}
              variants={grid}
              initial="hide"
              whileInView="show"
              viewport={{ once: true, amount: 0.04 }}
              className="relative grid grid-cols-3 gap-2.5 sm:gap-4 md:grid-cols-4 lg:grid-cols-6"
            >
              {BRANDS.map((b, i) => (
                <motion.li key={b.name} variants={cell} inert={hidden(i)}>
                  <Tile b={b} on={sel === b.name} near={near} onClick={() => pick(b.name)} />
                </motion.li>
              ))}
              {/* две плитки-действия занимают все пустые места последнего ряда — стена без дыр на любой ширине */}
              <motion.li variants={cell} className={spanCls(0)} inert={hidden(BRANDS.length)}>
                <ActionTile href="/aromaty/" title="Все ароматы" note={`${aromas.length} ${plural(aromas.length)}`} icon="arrow" />
              </motion.li>
              <motion.li variants={cell} className={spanCls(1)} inert={hidden(BRANDS.length + 1)}>
                <ActionTile href={ORDER_TG} external title="Не нашли бренд?" note="Спросите в Telegram" noteShort="В Telegram" icon="tg" />
              </motion.li>
            </motion.ul>
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="brand-wall"
            className="group inline-flex min-h-12 items-center gap-3 rounded-full bg-card/80 px-8 text-[11px] font-medium uppercase tracking-[0.28em] text-ink shadow-sm ring-1 ring-ink/15 backdrop-blur-md transition-[box-shadow,color] duration-300 hover:text-gold hover:ring-gold/60"
          >
            {open ? "Свернуть бренды" : `Все бренды · ${BRANDS.length}`}
            <svg aria-hidden viewBox="0 0 24 24" className={`size-4 transition-transform duration-500 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>

        {/* ароматы выбранного бренда */}
        <div ref={panel} id="brand-items" aria-live="polite" className="scroll-mt-28">
          <AnimatePresence mode="wait" initial={false}>
            {brand && (
              <motion.div
                key={brand.name}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}
                transition={{ duration: 0.5, ease: EASE }}
                className="mt-14"
              >
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-gold/30 pb-4">
                  <h3 className="font-serif text-[clamp(1.6rem,3vw,2.2rem)] font-light leading-none text-ink">
                    {brand.name}{" "}
                    <span className="font-sans text-[12px] tracking-[0.12em] text-gold">
                      {brand.items.length} {plural(brand.items.length)}
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSel(null)}
                    className="inline-flex h-11 items-center gap-2 text-[11px] font-medium uppercase tracking-[0.24em] text-soft transition-colors hover:text-gold"
                  >
                    Свернуть
                    <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
                <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
                  {brand.items.map((a, i) => (
                    <motion.li
                      key={a.slug}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, ease: EASE, delay: reduce ? 0 : i * 0.06 }}
                    >
                      <AromaCard a={a} />
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const mask = (L: Logo) => `url(${BASE}/brands/${L.file}.webp)`;

/** плитка бренда: квадрат с фирменным логотипом; состояния rest / hover / on передаются вниз вариантами */
function Tile({ b, on, near, onClick }: { b: Brand; on: boolean; near: boolean; onClick: () => void }) {
  const reduce = useReducedMotion();
  const L = b.logo;
  const color = on ? "bg-ink" : "bg-ink/85 group-hover:bg-gold group-focus-visible:bg-gold";
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-controls="brand-items"
      aria-label={b.name}
      initial={false}
      animate={on ? "on" : "rest"}
      whileHover={on ? "on" : "hover"}
      whileFocus={on ? "on" : "hover"}
      whileTap={{ scale: 0.96 }}
      variants={{
        rest: { y: 0 },
        hover: { y: reduce ? 0 : -5 },
        on: { y: reduce ? 0 : -3 },
      }}
      transition={{ type: "spring", stiffness: 380, damping: 26 }}
      className={`group relative flex aspect-square w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl px-2 text-center outline-none ring-1 backdrop-blur-[2px] transition-[background-color,box-shadow] duration-500 focus-visible:ring-2 focus-visible:ring-gold sm:rounded-2xl sm:px-3 ${
        on
          ? "bg-[linear-gradient(160deg,#ecd6a6,#c19a58)] shadow-[0_24px_44px_-26px_rgba(110,80,30,0.7)] ring-gold/60"
          : "bg-card/75 shadow-[0_10px_30px_-26px_rgba(70,45,20,0.4)] ring-ink/[0.07] hover:shadow-[0_22px_40px_-26px_rgba(110,80,30,0.55)] hover:ring-gold/45"
      }`}
    >
      {/* блик, пробегающий по плитке при наведении */}
      <motion.span
        aria-hidden
        variants={{ rest: { x: "-120%" }, hover: { x: "120%" }, on: { x: "120%" } }}
        transition={{ duration: reduce ? 0 : 0.9, ease: EASE }}
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-18deg] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.6),transparent)]"
      />

      {/* тонкая золотая черта снизу — прочерчивается при наведении */}
      <motion.span
        aria-hidden
        variants={{ rest: { scaleX: 0 }, hover: { scaleX: 1 }, on: { scaleX: 1 } }}
        transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
        className={`pointer-events-none absolute inset-x-[22%] bottom-[14%] h-px origin-center ${on ? "bg-ink/40" : "bg-gold/70"}`}
      />

      {L ? (
        <motion.span
          aria-hidden
          variants={{ rest: { scale: 1 }, hover: { scale: reduce ? 1 : 1.05 }, on: { scale: 1 } }}
          transition={{ type: "spring", stiffness: 300, damping: 22 }}
          className={`relative block transition-colors duration-500 ${color}`}
          style={{
            ...logoBox(L),
            ...(near ? { WebkitMaskImage: mask(L), maskImage: mask(L) } : { opacity: 0 }),
            WebkitMaskSize: "contain",
            maskSize: "contain",
            WebkitMaskRepeat: "no-repeat",
            maskRepeat: "no-repeat",
            WebkitMaskPosition: "center",
            maskPosition: "center",
          }}
        />
      ) : null}

      {/* имя: у эмблемы — подпись под ней; если логотипа нет — имя набрано как надпись бренда */}
      {(!L || L.kind === "mark") && (
        <span
          aria-hidden
          className={`relative transition-colors duration-500 ${
            L
              ? "font-serif text-[clamp(0.78rem,1.4vw,1rem)] leading-tight"
              : "font-serif text-[2.4vw] uppercase leading-snug tracking-[0.05em] sm:text-[clamp(0.72rem,1.35vw,0.98rem)] sm:tracking-[0.2em]"
          } ${on ? "text-ink" : "text-ink/85 group-hover:text-gold"}`}
        >
          {b.name}
        </span>
      )}
    </motion.button>
  );
}

/** плитка-действие в конце стены: прозрачная, с золотой рамкой — чтобы отличалась от плиток брендов */
function ActionTile({
  href,
  title,
  note,
  noteShort,
  icon,
  external,
}: {
  href: string;
  title: string;
  note: string;
  /** короткая подпись для телефона */
  noteShort?: string;
  icon: "arrow" | "tg";
  external?: boolean;
}) {
  const reduce = useReducedMotion();
  const body = (
    <motion.span
      initial="rest"
      whileHover="hover"
      whileFocus="hover"
      whileTap={{ scale: 0.96 }}
      variants={{ rest: { y: 0 }, hover: { y: reduce ? 0 : -5 } }}
      transition={{ type: "spring", stiffness: 380, damping: 26 }}
      className="group relative flex h-[calc((100cqw_-_(var(--k,1)_-_1)*var(--g,16px))/var(--k,1))] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-gold/45 bg-paper/40 px-2 text-center backdrop-blur-[2px] transition-[background-color,box-shadow,border-color] duration-500 hover:border-gold hover:bg-card/80 hover:shadow-[0_22px_40px_-26px_rgba(110,80,30,0.55)] sm:gap-3 sm:rounded-2xl sm:px-3"
    >
      <span className="grid size-9 place-items-center rounded-full border border-gold/50 text-gold transition-colors duration-500 group-hover:bg-[linear-gradient(160deg,#e2c487,#a8803f)] group-hover:text-ink sm:size-11">
        {icon === "arrow" ? (
          <motion.svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-4 sm:size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            variants={{ rest: { x: 0 }, hover: { x: reduce ? 0 : 3 } }}
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </motion.svg>
        ) : (
          <motion.svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-4 sm:size-5"
            fill="currentColor"
            variants={{ rest: { rotate: 0 }, hover: { rotate: reduce ? 0 : -12 } }}
          >
            <path d="M21.4 3.6 2.9 10.7c-1.3.5-1.2 1.3-.2 1.6l4.7 1.5 1.8 5.6c.2.7.4.9.9.9.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.6ZM9.6 14.6l-.4 4.1-1.5-4.9 10.6-6.7-8.7 7.5Z" />
          </motion.svg>
        )}
      </span>
      <span className="font-serif text-[clamp(0.8rem,1.5vw,1.08rem)] leading-tight text-ink transition-colors duration-500 group-hover:text-gold">
        {title}
      </span>
      <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-soft sm:text-[10px] sm:tracking-[0.22em]">
        {noteShort ? (
          <>
            <span className="sm:hidden">{noteShort}</span>
            <span className="hidden sm:inline">{note}</span>
          </>
        ) : (
          note
        )}
      </span>
    </motion.span>
  );
  const cls = "block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold sm:rounded-2xl";
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {body}
    </Link>
  );
}
