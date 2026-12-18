"use client";

/**
 * Витрина ароматов — стеклянные полки по настроениям (по мотивам Product Shelf, Aakash Mehra); само стекло — по четвёртой
 * полке референса VITRINA.png. Ароматы раскладываются по полкам поровну, неполная полка — по центру.
 * Флаконы — наши фото. Нажатие: флакон перелетает со своего места на полке на страницу аромата и делает
 * оборот (перёд → бок → спина → перёд, по нашим фото сбоку и сзади). Его можно крутить пальцем: пока
 * держишь — 1:1, отпустил — докручивается с той же скоростью и встаёт лицом. Назад или Escape — флакон
 * возвращается на своё место. Пружины без отскока, при «уменьшить движение» — простое проявление.
 * Сверху — выбор «Для женщин / Для мужчин / Унисекс» (унисекс есть и в женских, и в мужских); ароматы, добавленные
 * через админку, стоят первой полкой «Новые поступления» и открываются своей страницей.
 */

import Link from "next/link";
import { setCovered } from "@/lib/cover";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { RevealText } from "./reveal-text";
import { SectionHead } from "./section-head";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { aromas as ALL, FRONT_ONLY, GENDER_LABEL, minSum, minUsd, type AromaWithImages, type Gender } from "@/data/aromas";
import { PHOTO, photoSrc, thumbSrc } from "@/data/photos";
import { DETAILS, NOTE, type Note } from "@/data/notes";
import { MOODS, MOOD_OF, MOOD_TITLE } from "@/data/moods";
import { cart, cartPanel, sum, useCart } from "@/lib/cart";
import { FavHeart } from "./fav-heart";
import { AromaReviews } from "./aroma-reviews";
import { useReviews } from "@/lib/reviews";
import { bottleIsOption, buyOptions } from "@/lib/buy";
import { track, useHidden, useLiveAroma, useLiveMap, type LiveAroma } from "@/lib/live";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { ORDER_TG as TG } from "@/lib/contacts";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SPRING = { type: "spring" as const, bounce: 0, duration: 0.55 };
/** фото флакона: у кого есть новое студийное (photos.ts) — оно со всех сторон, как у флаконов только со снимком спереди */
const img = (slug: string, view: "front" | "back" | "side") =>
  PHOTO.has(slug) ? photoSrc(slug) : `${BASE}/models/${slug}-${FRONT_ONLY.has(slug) ? "front" : view}.webp`;
/** облегчённое фото (640 px) — для полки, где флакон небольшой */
const thumb = thumbSrc;


/** Плоские флаконы — у них есть фото сбоку; толщина относительно ширины (для поворота) */
const FLAT: Record<string, number> = {
  "orto-parisi-boccanera": 0.45, "creed-spring-flower": 0.55, "gritti-tutu": 0.9, "ysl-libre-berry-crush": 0.42,
  "bvlgari-le-gemme-tygar": 0.6, "parfums-de-marly-althair": 0.5, "phlur-vanilla-skin": 0.62, "essential-parfums-bois-imperial": 0.55,
  "tom-ford-tobacco-vanille": 0.55, "creed-wild-vetiver": 0.55, "amouage-purpose-50": 0.45, "hormone-paris-this-is-not-caffeine": 0.45,
  "mfk-724": 0.6, "bleu-de-chanel-parfum": 0.38,
};

const priceFrom = (a: AromaWithImages) => (a.ask ? "цена по запросу" : a.usd ? `от ${minUsd(a)} $` : `от ${sum(minSum(a))}`);
const notes = (list: readonly Note[]) => list.map((n) => NOTE[n][0]).join(" · ");
/** флаконов на одной полке: на телефоне 3 (крупнее, подписи читаются), с планшета — 4 */
const NARROW = "(max-width: 639px)";
const subscribeNarrow = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePerShelf = () =>
  useSyncExternalStore(subscribeNarrow, () => (window.matchMedia(NARROW).matches ? 3 : 4), () => 4);

/** поровну по полкам: 13 при 4 на полке — 4 + 3 + 3 + 3, а не 4 + 4 + 4 + 1 (одинокого флакона на полке не бывает) */
const spread = <T,>(xs: T[], per: number) => {
  const rows = Math.ceil(xs.length / per);
  const base = Math.floor(xs.length / rows);
  const extra = xs.length % rows;
  const out: T[][] = [];
  for (let r = 0, i = 0; r < rows; r++) {
    const n = base + (r < extra ? 1 : 0);
    out.push(xs.slice(i, i + n));
    i += n;
  }
  return out;
};
/** для кого: «Все», «Для женщин», «Для мужчин», «Унисекс» */
type Who = "all" | Gender;
const WHO: [Who, string][] = [["all", "Все"], ["women", GENDER_LABEL.women], ["men", GENDER_LABEL.men], ["unisex", GENDER_LABEL.unisex]];
/** унисекс показываем и в женских, и в мужских */
const fits = (who: Who, g: Gender) => who === "all" || g === who || (who !== "unisex" && g === "unisex");
const aromasWord = (n: number) => {
  const d = n % 10, h = n % 100;
  return d === 1 && h !== 11 ? "аромат" : d >= 2 && d <= 4 && (h < 12 || h > 14) ? "аромата" : "ароматов";
};

/** место флакона на полке — как в полном ряду; неполный ряд стоит по центру полки */
const SLOT = "w-[calc((100%_-_2rem)/3)] shrink-0 sm:w-[calc((100%_-_6rem)/4)]";

// ───────────────────────── флакон, который можно повернуть

/**
 * Поворот из фото: spin в оборотах (1 = 360°). Перёд и спина сменяют друг друга; у плоских флаконов
 * на ребре видно фото сбоку, а перёд/спина при этом сужаются (как настоящая коробка в перспективе).
 */
function TurnableBottle({ a, spin, priority }: { a: AromaWithImages; spin?: MotionValue<number>; priority?: boolean }) {
  const fallback = useMotionValue(0);
  const s = spin ?? fallback;
  const depth = PHOTO.has(a.slug) ? undefined : FLAT[a.slug];
  const flat = depth !== undefined;
  const cos = useTransform(s, (v) => Math.cos(v * Math.PI * 2));
  // круглый флакон: силуэт не меняется, перёд плавно перетекает в спину (сумма всегда 1 — не пропадает)
  const frontO = useTransform(cos, (c) => (flat ? (c > 0 ? smooth(0.25, 0.6, c) : 0) : smooth(-0.2, 0.2, c)));
  const backO = useTransform(cos, (c) => (flat ? (c < 0 ? smooth(0.25, 0.6, -c) : 0) : 1 - smooth(-0.2, 0.2, c)));
  const sideO = useTransform(cos, (c) => (flat ? 1 - smooth(0.25, 0.6, Math.abs(c)) : 0));
  const faceX = useTransform(cos, (c) => (flat ? Math.max(Math.abs(c), depth) : 1));
  const sideX = useTransform(s, (v) => (flat ? Math.max(Math.abs(Math.sin(v * Math.PI * 2)), 0.3) : 1));
  const loading = priority ? "eager" : "lazy";
  return (
    <div className="relative size-full">
      <motion.img src={img(a.slug, "front")} alt="" loading={loading} draggable={false} style={{ opacity: frontO, scaleX: faceX }} className="absolute inset-0 size-full object-contain object-bottom" />
      <motion.img src={img(a.slug, "back")} alt="" loading="lazy" draggable={false} style={{ opacity: backO, scaleX: faceX }} className="absolute inset-0 size-full object-contain object-bottom" />
      {flat && <motion.img src={img(a.slug, "side")} alt="" loading="lazy" draggable={false} style={{ opacity: sideO, scaleX: sideX }} className="absolute inset-0 size-full object-contain object-bottom" />}
    </div>
  );
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ───────────────────────── полки

/** initial — аромат, открытый сразу (страница /aromaty/<slug>: ссылка, которой поделились) */
export function PerfumeShelf({ items: all = ALL, initial = null }: { items?: AromaWithImages[]; initial?: string | null }) {
  const root = useRef<HTMLElement>(null);
  // скрытые и удалённые в админке ароматы на полках не стоят
  const off = useHidden();
  // цены, наличие и «для кого» — с правками из админки
  const live = useLiveMap();
  const [who, setWho] = useState<Who>("all");
  const items = useMemo(() => all.filter((a) => !off.has(a.slug)), [all, off]);
  const shown = useMemo(() => items.filter((a) => fits(who, (live.get(a.slug) ?? a).gender)), [items, who, live]);
  // добавленные через админку — своя полка «Новые поступления» (скрытые и удалённые сюда не попадают)
  const extras = useMemo(() => [...live.values()].filter((a) => a.extra && fits(who, a.gender)), [live, who]);
  const price = (a: AromaWithImages) => {
    const l: LiveAroma = live.get(a.slug) ?? a;
    return l.soldOut ? "нет в наличии" : priceFrom(l);
  };

  // полки появляются при прокрутке: флаконы поднимаются волной, подписи проявляются, по стеклу бежит блик;
  // ряды чуть отстают от страницы (параллакс) — появляется глубина
  const per = usePerShelf();
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.utils.toArray<HTMLElement>("[data-shelf-row]").forEach((row) => {
          const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: "top 88%", once: true } });
          // тихо: сначала стекло полки прочерчивается от центра к краям, затем флаконы проступают из лёгкой дымки
          // и чуть опускаются на стекло (от центра полки к краям), по стеклу проходит блик, последними — подписи
          const bottles = gsap.utils.toArray<HTMLElement>(row.querySelectorAll("[data-shelf-bottle]"));
          tl.from(row.querySelector("[data-shelf-glass]"), { scaleX: 0, transformOrigin: "50% 50%", duration: 1.3, ease: "expo.out" })
            .from(bottles, { y: -14, autoAlpha: 0, filter: "blur(8px)", duration: 1.6, ease: "expo.out", stagger: { each: 0.14, from: "center" }, clearProps: "filter" }, 0.25)
            .fromTo(
              row.querySelector("[data-shelf-glint]"),
              { xPercent: -120, autoAlpha: 1 },
              { xPercent: 950, duration: 1.8, ease: "sine.inOut", onComplete: function () { gsap.set(this.targets(), { autoAlpha: 0 }); } },
              0.7,
            )
            .from(row.querySelectorAll("[data-shelf-label]"), { autoAlpha: 0, y: 6, duration: 1.1, ease: "power2.out", stagger: { each: 0.12, from: "center" } }, 0.85);
          gsap.fromTo(row, { y: 34 }, { y: -34, ease: "none", scrollTrigger: { trigger: row, start: "top bottom", end: "bottom top", scrub: true } });
        });
      });
      return () => mm.revert();
    },
    // ряды перестраиваются при смене числа флаконов на полке (телефон ↔ планшет) и при выборе «для кого» —
    // анимации заводятся заново: видимые полки снова проявляются с новыми флаконами
    { scope: root, dependencies: [per, who, extras.length], revertOnUpdate: true },
  );
  const [openId, setOpenId] = useState<string | null>(initial);
  // адрес в строке браузера — у открытого аромата свой (им можно поделиться), закрыли — снова все ароматы
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (openId === initial) return;
    }
    const want = `${BASE}/aromaty/${openId ? `${openId}/` : ""}`;
    if (window.location.pathname !== want) window.history.replaceState(window.history.state, "", want);
  }, [openId, initial]);
  const open = items.find((a) => a.slug === openId) ?? null;
  // на странице аромата (/aromaty/<slug>) главный заголовок — название аромата, а не «Ароматы»: так его находят в поиске
  const ownPage = initial !== null && openId === initial;

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    // когда фон окна стал непрозрачным — витрина, снег и рельеф под ним засыпают
    const t = setTimeout(() => setCovered(true), 350);
    return () => {
      clearTimeout(t);
      setCovered(false);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [openId]);

  return (
    <section ref={root} id="shelf" aria-labelledby="shelf-title" className="relative w-full scroll-mt-0 text-ink">
      <LayoutGroup>
        <div className="mx-auto w-full max-w-[1100px] px-4 pt-20 pb-16 sm:px-6">
          {/* полки — своя страница (/aromaty), поэтому главный заголовок страницы; «Витрина» — это 3D-страница /vitrina */}
          <SectionHead as={ownPage ? "h2" : "h1"} id="shelf-title" eyebrow="Полки по настроению" title="Ароматы" className="mb-8" />

          {/* для кого: ползунок-подложка переезжает к выбранному; унисекс — и в женских, и в мужских */}
          <div className="mb-14 flex flex-col items-center gap-3">
            <div role="group" aria-label="Для кого" className="inline-flex max-w-full rounded-full bg-card/70 p-1 ring-1 ring-ink/12 backdrop-blur-sm">
              {WHO.map(([k, label]) => {
                const on = who === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setWho(k)}
                    className={`relative min-h-11 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:px-6 sm:text-[14px] ${
                      on ? "text-night" : "text-ink/70 hover:text-ink"
                    }`}
                  >
                    {on && <motion.span layoutId="shelf-who" aria-hidden className="absolute inset-0 rounded-full bg-ink" transition={SPRING} />}
                    <span className="relative">{label}</span>
                  </button>
                );
              })}
            </div>
            <p aria-live="polite" className="text-[11px] font-medium uppercase tracking-[0.24em] text-soft">
              {shown.length + extras.length} {aromasWord(shown.length + extras.length)}
            </p>
          </div>

          {extras.length ? (
            <div id="mood-new" className="mb-6 scroll-mt-24">
              <h2 className="mb-6 flex items-center gap-4 text-[11px] font-medium uppercase tracking-[0.3em] text-gold">
                <RevealText text="Новые поступления" stagger={0.1} />
                <span aria-hidden className="h-px flex-1 bg-gold/40" />
              </h2>
              {spread(extras, per).map((row, r) => (
                <div key={r} data-shelf-row className="relative mb-14">
                  <ul className="relative z-10 flex items-end justify-center gap-4 px-3 sm:gap-8 sm:px-8">
                    {row.map((a) => (
                      <li key={a.slug} data-shelf-bottle className={`flex flex-col items-center ${SLOT}`}>
                        {/* аромат из админки — одно фото; открывается своей страницей */}
                        <motion.div whileHover={{ y: -6 }} transition={SPRING} className="w-full max-w-[170px]">
                          <Link
                            href={`/aromat/?s=${encodeURIComponent(a.slug)}`}
                            aria-label={`${a.brand} ${a.name}, ${price(a)}`}
                            className="relative block aspect-[2/3] w-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold"
                          >
                            {a.photo ? (
                              // eslint-disable-next-line @next/next/no-img-element -- фото из админки (Supabase)
                              <img
                                src={a.photo}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                draggable={false}
                                // светлый фон фото растворяется в стене (multiply); в тёмной теме — фото как есть
                                className="absolute inset-0 size-full rounded-xl object-contain object-bottom mix-blend-multiply dark:mix-blend-normal"
                              />
                            ) : null}
                          </Link>
                        </motion.div>
                      </li>
                    ))}
                  </ul>
                  <GlassShelf />
                  <div className="mt-6 flex justify-center gap-4 px-3 sm:gap-8 sm:px-8">
                    {row.map((a) => (
                      <div key={a.slug} data-shelf-label className={`min-w-0 text-center ${SLOT}`}>
                        <div className="line-clamp-2 text-[10px] font-medium uppercase leading-snug tracking-[0.14em] text-gold sm:truncate sm:text-[11px] sm:tracking-[0.2em]">{a.brand}</div>
                        <div className="mt-1 line-clamp-2 font-serif text-[16px] leading-tight sm:line-clamp-1 sm:text-[19px]">{a.name}</div>
                        <div className="mt-0.5 text-[12px] text-soft tabular-nums sm:text-[13px]">{price(a)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {MOODS.map((mood) => {
            const list = shown.filter((a) => MOOD_OF[a.slug] === mood);
            if (!list.length) return null;
            return (
              <div key={mood} id={`mood-${mood}`} className="mb-6 scroll-mt-24">
                <h2 className="mb-6 flex items-center gap-4 text-[11px] font-medium uppercase tracking-[0.3em] text-gold">
                  <RevealText text={MOOD_TITLE[mood]} stagger={0.1} />
                  <span aria-hidden className="h-px flex-1 bg-gold/40" />
                </h2>
                {spread(list, per).map((row, r) => (
                  <div key={r} data-shelf-row className="relative mb-14">
                    <ul className="relative z-10 flex items-end justify-center gap-4 px-3 sm:gap-8 sm:px-8">
                      {row.map((a) => (
                        <li key={a.slug} data-shelf-bottle className={`flex flex-col items-center ${SLOT}`}>
                          {openId === a.slug ? (
                            <div className="aspect-[2/3] w-full max-w-[170px]" />
                          ) : (
                            <motion.button
                              layoutId={`shelf-${a.slug}`}
                              type="button"
                              onClick={() => setOpenId(a.slug)}
                              aria-label={`${a.brand} ${a.name}, ${price(a)}`}
                              transition={SPRING}
                              whileHover={{ y: -6 }}
                              className="relative aspect-[2/3] w-full max-w-[170px] cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold"
                            >
                              {/* на полке — одна лёгкая картинка; фото для поворота грузятся только на странице аромата */}
                              {/* eslint-disable-next-line @next/next/no-img-element -- статический экспорт, картинки уже подготовлены */}
                              <img
                                src={thumb(a.slug)}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                draggable={false}
                                className="absolute inset-0 size-full object-contain object-bottom"
                              />
                              {/* отражение в стекле полки (как на четвёртой полке референса): полоска под флаконом — обрезана рамкой (надёжно и в Safari) и тает вниз */}
                              <span aria-hidden className="refl-shelf pointer-events-none absolute inset-x-0 top-full h-[18%] overflow-hidden opacity-40">
                                {/* eslint-disable-next-line @next/next/no-img-element -- то же фото, отражённое */}
                                <img
                                  src={thumb(a.slug)}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  // низ флакона — у верхнего края полоски; переворот вокруг этого края — отражение уходит вниз
                                  className="absolute inset-x-0 bottom-full h-[556%] w-full object-contain object-bottom"
                                  style={{ transformOrigin: "50% 100%", transform: "scaleY(-1)" }}
                                />
                              </span>
                            </motion.button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <GlassShelf />
                    <div className="mt-6 flex justify-center gap-4 px-3 sm:gap-8 sm:px-8">
                      {row.map((a) => (
                        <div key={a.slug} data-shelf-label className={`min-w-0 text-center ${SLOT}`}>
                          <div className="line-clamp-2 text-[10px] font-medium uppercase leading-snug tracking-[0.14em] text-gold sm:truncate sm:text-[11px] sm:tracking-[0.2em]">{a.brand}</div>
                          <div className="mt-1 line-clamp-2 font-serif text-[16px] leading-tight sm:line-clamp-1 sm:text-[19px]">{a.name}</div>
                          <div className="mt-0.5 text-[12px] text-soft tabular-nums sm:text-[13px]">{price(a)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <AnimatePresence>{open && <AromaPage key={open.slug} a={open} main={ownPage} onClose={() => setOpenId(null)} />}</AnimatePresence>
      </LayoutGroup>
    </section>
  );
}

/**
 * Стеклянная полка — четвёртая полка референса VITRINA.png (на травертине): прозрачное стекло, видное чуть сверху.
 * Верх прозрачный, сквозь него видна стена; у стены — тонкая линия заднего края, торцы скошены перспективой;
 * флаконы стоят на стекле чуть глубже передней кромки. Кромка тонкая, серо-зелёная (#aeb6a5 → #636e5a → #878f79),
 * с бликом сверху и снизу. Латунные держатели — цилиндры по центру кромки на 5% длины полки от краёв, стекло
 * проходит сквозь них. Под полкой тёплая тень, в стекле отражаются флаконы и держатели.
 * Размеры — в единицах --u (1 px на планшете и шире, 0,7 px на телефоне), пропорции сняты с референса.
 */
function GlassShelf() {
  const brass = "bg-[linear-gradient(to_right,#5f401e,#9a6c3e_12%,#e9cfa2_30%,#b98d5c_46%,#7a5530_72%,#4c341a)]";
  return (
    <div aria-hidden data-shelf-glass className="relative isolate -mt-[calc(var(--u)*10)] h-[calc(var(--u)*30)] [--u:0.7px] sm:[--u:1px]">
      {/* тень полки на стене: тёплая, ровная по всей длине, тает вниз */}
      <div className="absolute inset-x-0 top-[calc(var(--u)*21)] h-[calc(var(--u)*30)] bg-[linear-gradient(to_bottom,rgba(120,90,60,0.16),rgba(120,90,60,0.06)_45%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]" />
      {/* блик, который пробегает по стеклу, когда полка появляется (GSAP): обрезан точно по стеклу — верх со скошенными
          торцами и кромка, — а к концам полки тает, чтобы за краем стекла не вспыхивал светлый уголок */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[calc(var(--u)*21)] overflow-hidden [clip-path:polygon(2.4%_0,97.6%_0,100%_calc(var(--u)*15),100%_100%,0_100%,0_calc(var(--u)*15))] [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <div data-shelf-glint className="invisible absolute inset-y-0 left-0 w-[12%] skew-x-[-30deg] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.9),transparent)]" />
      </div>
      {/* верх стекла: почти невидим — стена просвечивает; тонкий контур заднего края и скошенных перспективой торцов */}
      <svg viewBox="0 0 100 15" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[calc(var(--u)*15)] w-full overflow-visible">
        <polygon points="2.4,0.5 97.6,0.5 100,15 0,15" fill="rgba(255,253,248,0.1)" stroke="rgba(112,124,104,0.4)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* передняя кромка: блик сверху, серо-зелёное стекло, блик снизу */}
      <div className="absolute inset-x-0 top-[calc(var(--u)*15)] h-[calc(var(--u)*6)] bg-[linear-gradient(to_bottom,#c2bba8,#aeb6a5_20%,#8a9885_40%,#636e5a_58%,#737e66_74%,#878f79)]" />
      <div className="absolute inset-x-0 top-[calc(var(--u)*15)] h-px bg-white/70" />
      <div className="absolute inset-x-0 top-[calc(var(--u)*21)] h-px bg-[rgba(236,230,214,0.85)]" />
      {/* латунные держатели: цилиндр по центру кромки, сквозь него проходит стекло; ниже — его отражение */}
      {["left-[5%] -translate-x-1/2", "right-[5%] translate-x-1/2"].map((pos) => (
        // держатель — перед стеклом и над бликом: блик по латуни не проходит
        <div key={pos} className={`absolute top-[calc(var(--u)*7)] z-20 ${pos} w-[calc(var(--u)*20)]`}>
          <div className={`relative h-[calc(var(--u)*23)] rounded-[calc(var(--u)*3)] ${brass} shadow-[calc(var(--u)*3)_calc(var(--u)*4)_calc(var(--u)*6)_rgba(80,60,40,0.25)]`}>
            <div className="absolute inset-x-0 top-0 h-[calc(var(--u)*3)] rounded-t-[calc(var(--u)*3)] bg-[linear-gradient(to_right,#b98d5c,#f3dfba_35%,#d6b386_60%,#a07448)]" />
            <div className="absolute inset-x-0 top-[calc(var(--u)*8)] h-[calc(var(--u)*6)] bg-[rgba(176,186,168,0.55)]" />
          </div>
          <div className={`mt-px h-[calc(var(--u)*16)] rounded-b-[calc(var(--u)*3)] opacity-30 ${brass} [mask-image:linear-gradient(to_bottom,black,transparent)]`} />
        </div>
      ))}
    </div>
  );
}

// ───────────────────────── страница аромата

// проявление строк правой части: по очереди, из лёгкой дымки; линии прочерчиваются слева направо
const pageList = {
  hidden: { transition: { staggerChildren: 0.03, staggerDirection: -1 } },
  show: { transition: { delayChildren: 0.25, staggerChildren: 0.09 } },
};
const pageItem = {
  hidden: { opacity: 0, y: 12, filter: "blur(6px)", transition: { duration: 0.2 } },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const } },
};
const pageLine = {
  hidden: { scaleX: 0, transition: { duration: 0.2 } },
  show: { scaleX: 1, transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const } },
};

/** цвет ауры — средний цвет флакона на фото, насыщеннее и светлее; пока не посчитан — золото */
function useAura(slug: string) {
  const [c, setC] = useState("rgba(201,164,99,0.55)");
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.src = thumb(slug);
    img.onload = () => {
      if (!alive) return;
      const cv = document.createElement("canvas");
      cv.width = cv.height = 24;
      const x = cv.getContext("2d", { willReadFrequently: true });
      if (!x) return;
      x.drawImage(img, 0, 0, 24, 24);
      const p = x.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] < 200) continue;
        const sat = Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
        const w = 1 + sat / 40; // цветное важнее серого стекла
        r += p[i] * w; g += p[i + 1] * w; b += p[i + 2] * w; n += w;
      }
      if (!n) return;
      r /= n; g /= n; b /= n;
      // насыщеннее и светлее — аура, а не грязь
      const m = (r + g + b) / 3;
      const k = 2.1;
      const f = (v: number) => Math.round(Math.min(255, Math.max(0, m + (v - m) * k)) * 0.85 + 255 * 0.15);
      setC(`rgba(${f(r)},${f(g)},${f(b)},0.95)`);
    };
    return () => {
      alive = false;
    };
  }, [slug]);
  return c;
}

/** «Поделиться»: на телефоне — системное меню (Telegram и др.), на компьютере — ссылка копируется */
function ShareButton({ a }: { a: AromaWithImages }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}${BASE}/aromaty/${a.slug}/`;
    const title = `${a.brand} ${a.name} — Maison De Mari`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
    } catch {
      /* отменили меню — ничего */
    }
  };
  return (
    <motion.button
      variants={pageItem}
      type="button"
      onClick={share}
      className="group absolute right-0 top-0 inline-flex min-h-11 items-center gap-2 px-1 text-[11px] font-medium uppercase tracking-[0.26em] text-soft transition-colors hover:text-ink"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
        <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      </svg>
      <span aria-live="polite">{done ? "Ссылка скопирована" : "Поделиться"}</span>
    </motion.button>
  );
}

function AromaPage({ a: base, main, onClose }: { a: AromaWithImages; main: boolean; onClose: () => void }) {
  // цены и наличие — с правками из админки
  const a = useLiveAroma(base);
  const reduce = useReducedMotion();
  useEffect(() => track("view", base.slug), [base.slug]);
  const spin = useMotionValue(0);
  const d = DETAILS[a.slug];
  // распив, полный флакон или «по запросу» — всё кладётся в корзину
  const variants = buyOptions(a);
  const [v, setV] = useState(0);
  const [qty, setQty] = useState(1);
  const [section, setSection] = useState<string | null>("Ноты");
  const items = useCart();
  const variant = variants[v];
  const inCart = !!variant && items.some((i) => i.slug === a.slug && i.label === variant.label);
  const closeRef = useRef<HTMLButtonElement>(null);
  const aura = useAura(a.slug);
  const reviews = useReviews(a.slug);
  const drag = useRef<{ x: number; v: number; samples: { x: number; t: number }[] } | null>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    if (reduce) return;
    // один оборот при появлении
    const c = animate(spin, 1, { duration: 1.4, ease: [0.25, 0.1, 0.25, 1], delay: 0.15 });
    return () => c.stop();
  }, [spin, reduce]);

  // крутить пальцем: пока держишь — 1:1, отпустил — докручивается и встаёт лицом
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    spin.stop();
    drag.current = { x: e.clientX, v: spin.get(), samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const dr = drag.current;
    if (!dr) return;
    spin.set(dr.v - (e.clientX - dr.x) / 420);
    dr.samples.push({ x: e.clientX, t: e.timeStamp });
    if (dr.samples.length > 5) dr.samples.shift();
  };
  const onUp = () => {
    const dr = drag.current;
    drag.current = null;
    if (!dr) return;
    const f = dr.samples[0];
    const l = dr.samples[dr.samples.length - 1];
    const vx = l.t > f.t ? ((l.x - f.x) / (l.t - f.t)) * 1000 : 0;
    const velocity = -vx / 420;
    const projected = spin.get() + ((velocity / 1000) * 0.998) / (1 - 0.998);
    animate(spin, Math.round(projected), { type: "spring", bounce: 0, duration: 0.9, velocity });
  };

  // уже в корзине — кнопка открывает корзину; иначе кладёт выбранное количество
  const add = () => {
    if (!variant) return;
    if (inCart) return cartPanel.open();
    if (a.soldOut) return;
    cart.add(variant.item, qty);
    track("cart", a.slug);
  };

  const sections: [string, React.ReactNode][] = [
    ...(d
      ? ([
          [
            "Ноты",
            <ul key="n" className="flex flex-col gap-3">
              {(
                [
                  ["Верх", d.top, 10],
                  ["Сердце", d.heart, 17],
                  ["База", d.base, 24],
                ] as const
              )
                .filter(([, list]) => list.length)
                .map(([k, list, w]) => (
                  <li key={k} className="grid grid-cols-[26px_5.2rem_1fr] items-baseline gap-x-2">
                    <span aria-hidden className="flex justify-center self-center">
                      <span className="h-[3px] rounded-full bg-gold/75" style={{ width: w }} />
                    </span>
                    <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-soft">{k}</span>
                    <span className="font-serif text-[16px] text-ink">{notes(list)}</span>
                  </li>
                ))}
            </ul>,
          ],
          ["Когда носить", <p key="w">{d.wear.ru}</p>],
        ] as [string, React.ReactNode][])
      : []),
    ["Отзывы", <AromaReviews key="r" slug={a.slug} title={`${a.brand} ${a.name}`} list={reviews.list} failed={reviews.failed} />],
    ["Как заказать", <p key="o">Распив и полный флакон кладутся в корзину, заказ уходит менеджеру в Telegram. Доставка по Ташкенту.</p>],
  ];

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`${a.brand} ${a.name}`} className="no-scrollbar fixed inset-0 z-50 overflow-y-auto overflow-x-hidden overscroll-contain">
      <motion.div className="fixed inset-0 bg-night" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
      <div className="relative mx-auto grid min-h-full max-w-[1100px] grid-cols-1 items-center gap-8 px-5 pt-16 pb-12 md:grid-cols-[1.05fr_1fr] md:gap-14">
        {/* сцена аромата — тихо и изящно: едва заметное сияние цвета аромата, тонкая золотая дуга, светлая ниша и отражение */}
        <div className="relative flex flex-col items-center justify-center md:h-[calc(100dvh-7rem)]">
          <div className="relative">
            {/* сияние: очень мягкое, цвет аромата едва угадывается */}
            <motion.span
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 1.2, delay: 0.3 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="pointer-events-none absolute left-1/2 top-[44%] aspect-square h-[82%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[60px]"
              style={{ background: `radial-gradient(circle, ${aura} 0%, transparent 68%)`, opacity: 0.45 }}
            />
            {/* арка-ниша: волосяная золотая линия, сверху — полукруг, как витринная ниша бутика */}
            <motion.svg
              aria-hidden
              viewBox="0 0 200 300"
              preserveAspectRatio="none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 1, delay: 0.35 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="pointer-events-none absolute left-1/2 top-[-4%] h-[100%] w-[112%] -translate-x-1/2 overflow-visible"
            >
              <path
                d="M8,300 L8,100 A92,92 0 0 1 192,100 L192,300"
                fill="none"
                stroke="var(--color-gold)"
                strokeOpacity="0.5"
                strokeWidth="0.6"
                vectorEffect="non-scaling-stroke"
              />
            </motion.svg>

            <motion.div
              layoutId={`shelf-${a.slug}`}
              transition={SPRING}
              className="relative z-10 aspect-[2/3] h-[42vh] cursor-grab touch-none select-none active:cursor-grabbing md:h-[56vh]"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <TurnableBottle a={a} spin={spin} priority />
            </motion.div>

            {/* отражение флакона на глянцевом полу, быстро тает */}
            <motion.div
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.14, transition: { duration: 0.8, delay: 0.5 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className="refl-page pointer-events-none absolute left-0 top-full h-[16%] w-full -scale-y-100 overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- то же фото, отражённое */}
              <img src={img(a.slug, "front")} alt="" draggable={false} className="absolute bottom-0 left-0 h-[625%] w-full object-contain object-bottom" />
            </motion.div>
            {/* пол: тонкая линия и мягкая тень под флаконом */}
            <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-[3%] w-[64%] -translate-x-1/2 translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-ink)_20%,transparent),transparent)]" />
            <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-px w-[150%] -translate-x-1/2 bg-[linear-gradient(to_right,transparent,color-mix(in_srgb,var(--color-gold)_55%,transparent),transparent)]" />
          </div>

        </div>

        {/* правая часть — тихий «паспорт» аромата: строки проявляются по очереди из лёгкой дымки, золотые линии прочерчиваются */}
        <motion.div variants={pageList} initial="hidden" animate="show" exit="hidden" className="relative z-20 flex flex-col">
          <motion.button
            variants={pageItem}
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="group -ml-1 mb-8 inline-flex min-h-11 items-center gap-2 self-start px-1 text-[11px] font-medium uppercase tracking-[0.26em] text-soft transition-colors hover:text-ink"
          >
            <ChevronLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" strokeWidth={1.5} /> Ко всем ароматам
          </motion.button>
          <ShareButton a={a} />

          <motion.div variants={pageItem} className="flex items-center justify-between gap-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.36em] text-gold">{a.brand}</p>
            {/* в избранное — страница /izbrannoe */}
            <FavHeart slug={a.slug} name={`${a.brand} ${a.name}`} className="-my-3" />
          </motion.div>
          <RevealText as={main ? "h1" : "h2"} text={a.name} inView={false} ink inkTime={3} delay={0.3} className="mt-3 font-serif text-[clamp(2.4rem,4.6vw,3.6rem)] font-normal leading-[1.02] tracking-[-0.01em]" />
          {/* концентрация, семейство и для кого: «Eau de Parfum · цветочный · для женщин» */}
          <motion.p variants={pageItem} className="mt-2 font-serif text-[17px] italic text-soft">
            {[d?.conc, d?.family.ru, GENDER_LABEL[a.gender].toLowerCase()].filter(Boolean).join(" · ")}
          </motion.p>

          <motion.span variants={pageLine} aria-hidden className="mt-7 block h-px w-full origin-left bg-[linear-gradient(to_right,var(--color-gold),color-mix(in_srgb,var(--color-gold)_10%,transparent))] opacity-60" />

          <motion.p variants={pageItem} className="mt-6 max-w-[50ch] font-serif text-[18px] italic leading-relaxed text-ink/90">
            {a.description.ru}
          </motion.p>

          {variant && (
            <>
              {/* объём — строки, а не кнопки: выбранная подчёркнута золотом, подчёркивание переезжает */}
              <motion.div variants={pageItem} role="radiogroup" aria-label="Что заказать" className="mt-9 flex flex-wrap gap-x-8 gap-y-3">
                {variants.map((x, i) => {
                  const on = i === v;
                  return (
                    <button
                      key={x.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setV(i)}
                      className={`relative pb-2 text-left transition-colors duration-300 ${on ? "text-ink" : "text-soft hover:text-ink"}`}
                    >
                      <span className="block text-[10px] font-medium uppercase tracking-[0.26em]">{x.title}</span>
                      <span className="mt-1 block font-serif text-[22px] tabular-nums">{x.price()}</span>
                      {on && <motion.span layoutId={`vol-line-${a.slug}`} className="absolute inset-x-0 bottom-0 h-px bg-gold" transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} />}
                    </button>
                  );
                })}
              </motion.div>

              <motion.div variants={pageItem} className="mt-8 flex items-center gap-5">
                <div className="flex items-center gap-1 text-ink" aria-label="Количество">
                  <button type="button" aria-label="Меньше" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty === 1} className="grid size-10 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink disabled:text-ink/20">
                    <Minus className="size-4" strokeWidth={1.4} />
                  </button>
                  <span className="w-6 text-center font-serif text-[20px] tabular-nums" aria-live="polite">
                    {qty}
                  </span>
                  <button type="button" aria-label="Больше" onClick={() => setQty((q) => Math.min(9, q + 1))} className="grid size-10 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink">
                    <Plus className="size-4" strokeWidth={1.4} />
                  </button>
                </div>
                {a.soldOut && !inCart ? (
                  <a
                    href={TG}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex h-[52px] flex-1 items-center justify-center rounded-full text-[11px] font-medium uppercase tracking-[0.24em] text-soft ring-1 ring-ink/15 transition-colors hover:text-ink"
                  >
                    Нет в наличии · спросить
                  </a>
                ) : (
                <button
                  type="button"
                  onClick={add}
                  className={`group relative h-[52px] flex-1 overflow-hidden rounded-full text-[11px] font-medium uppercase tracking-[0.28em] transition-[color,box-shadow] duration-500 ${
                    inCart ? "text-gold ring-1 ring-gold/60" : "bg-ink text-night hover:text-ink"
                  }`}
                >
                  {/* золото заливает кнопку снизу при наведении */}
                  {!inCart && <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />}
                  <span className="relative" aria-live="polite">
                    {inCart ? "В корзине · открыть" : `В корзину · ${variant.price(qty)}`}
                  </span>
                </button>
                )}
              </motion.div>
            </>
          )}
          {a.bottle && !bottleIsOption(a) && (
            <motion.p variants={pageItem} className="mt-5 font-serif text-[15px] italic text-soft">
              Полный флакон — <span className="not-italic text-ink/85">{a.bottle}</span>
            </motion.p>
          )}

          {/* разделы: заголовки шрифтом Times, тонкие линии, плюс превращается в минус */}
          <motion.div variants={pageItem} className="mt-10">
            {sections.map(([title, body]) => {
              const isOpen = section === title;
              return (
                <div key={title} className="border-t border-ink/10 last:border-b">
                  <button type="button" aria-expanded={isOpen} onClick={() => setSection(isOpen ? null : title)} className="flex min-h-14 w-full items-center justify-between py-3 text-left font-serif text-[19px]">
                    <span>
                      {title}
                      {title === "Отзывы" && reviews.list?.length ? <span className="ml-2 text-[15px] tabular-nums text-soft">{reviews.list.length}</span> : null}
                    </span>
                    <span aria-hidden className="relative size-3.5">
                      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/60" />
                      <span className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/60 transition-transform duration-500 ${isOpen ? "scale-y-0" : ""}`} />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                        <div className="pb-6 text-[15px] leading-relaxed text-ink/80">{body}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default PerfumeShelf;
