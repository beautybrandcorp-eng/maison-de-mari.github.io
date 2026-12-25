"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cart, cartPanel, useCart } from "@/lib/cart";
import { bottleIsOption, buyOptions } from "@/lib/buy";
import { track, useAllAromas, useLiveLoaded } from "@/lib/live";
import { FavHeart } from "./fav-heart";
import { AromaReviews } from "./aroma-reviews";
import { useReviews } from "@/lib/reviews";
import { ORDER_TG as TG } from "@/lib/contacts";
import { GENDER_LABEL } from "@/data/aromas";

/**
 * Страница нового аромата из админки (/aromat/?s=slug): сайт статический, своей страницы у такого аромата нет —
 * данные приходят из базы в браузере. Фото, бренд, название, описание, распив с ценами, «в корзину», избранное.
 */
const EASE = [0.22, 1, 0.36, 1] as const;
const noop = () => () => {};

export function ExtraAroma() {
  const reduce = useReducedMotion();
  const slug = useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get("s") ?? "",
    () => "",
  );
  const all = useAllAromas();
  const loaded = useLiveLoaded();
  const a = all.find((x) => x.slug === slug && x.extra);
  const [v, setV] = useState(0);
  const items = useCart();

  // фоновое обновление данных — не новый просмотр
  const found = a?.slug;
  useEffect(() => {
    if (found) track("view", found);
  }, [found]);

  if (!a)
    return (
      <div className="mx-auto max-w-[30rem] px-5 text-center">
        <p className="font-serif text-[1.6rem] leading-snug text-ink">{slug && !loaded ? "Загружаем аромат…" : "Этого аромата сейчас нет на сайте"}</p>
        <Link href="/aromaty/" className="mt-6 inline-flex min-h-11 items-center text-[12px] text-soft underline decoration-ink/20 underline-offset-4 hover:text-ink">
          Ко всем ароматам
        </Link>
      </div>
    );

  // распив, флакон под заказ или «по запросу» — всё кладётся в корзину
  const variants = buyOptions(a, { name: `${a.brand} — ${a.name}`, img: a.photo }, false);
  const variant = variants[v];
  const inCart = !!variant && items.some((i) => i.slug === a.slug && i.label === variant.label);

  return (
    <div className="mx-auto grid max-w-[1100px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
      <motion.div
        initial={{ opacity: 0, y: reduce ? 0 : 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: EASE }}
        className="relative mx-auto aspect-[4/5] w-full max-w-[26rem] overflow-hidden rounded-t-[999px] rounded-b-3xl bg-card/80 ring-1 ring-ink/[0.07]"
      >
        {a.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.photo} alt={`${a.brand} ${a.name}`} className="absolute inset-0 size-full object-cover" />
        )}
      </motion.div>

      <motion.div initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}>
        <Link href="/aromaty/" className="mb-8 inline-flex min-h-11 items-center text-[11px] font-medium uppercase tracking-[0.26em] text-soft transition-colors hover:text-ink">
          ← Ко всем ароматам
        </Link>
        <div className="flex items-center justify-between gap-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.36em] text-gold">{a.brand}</p>
          <FavHeart slug={a.slug} name={`${a.brand} ${a.name}`} className="-my-3" />
        </div>
        <h1 className="mt-3 font-serif text-[clamp(2.4rem,4.6vw,3.6rem)] leading-[1.02] text-ink">{a.name}</h1>
        <p className="mt-2 font-serif text-[17px] italic text-soft">{GENDER_LABEL[a.gender].toLowerCase()}</p>
        {a.description.ru && <p className="mt-5 max-w-[36rem] text-[16px] leading-relaxed text-soft">{a.description.ru}</p>}

        {variant && (
          <>
            <div className="mt-9 flex flex-wrap gap-x-8 gap-y-3" role="radiogroup" aria-label="Что заказать">
              {variants.map((x, i) => (
                <button
                  key={x.label}
                  type="button"
                  role="radio"
                  aria-checked={i === v}
                  onClick={() => setV(i)}
                  className={`relative pb-2 text-left transition-colors ${i === v ? "text-ink" : "text-soft hover:text-ink"}`}
                >
                  <span className="block text-[10px] font-medium uppercase tracking-[0.26em]">{x.title}</span>
                  <span className="mt-1 block font-serif text-[22px] tabular-nums">{x.price()}</span>
                  {i === v && <span className="absolute inset-x-0 bottom-0 h-px bg-gold" />}
                </button>
              ))}
            </div>
            {a.soldOut && !inCart ? (
              <a href={TG} target="_blank" rel="noopener" className="mt-8 inline-flex h-[52px] w-full items-center justify-center rounded-full text-[11px] font-medium uppercase tracking-[0.24em] text-soft ring-1 ring-ink/15 transition-colors hover:text-ink sm:w-auto sm:px-10">
                Нет в наличии · спросить
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (inCart) return cartPanel.open();
                  cart.add(variant.item);
                  track("cart", a.slug);
                }}
                className={`group relative mt-8 h-[52px] w-full overflow-hidden rounded-full text-[11px] font-medium uppercase tracking-[0.28em] transition-colors duration-500 sm:w-auto sm:px-12 ${
                  inCart ? "text-gold ring-1 ring-gold/60" : "bg-ink text-night hover:text-ink"
                }`}
              >
                {!inCart && <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />}
                <span className="relative">{inCart ? "В корзине · открыть" : `В корзину · ${variant.price()}`}</span>
              </button>
            )}
          </>
        )}
        {a.bottle && !bottleIsOption(a) && <p className="mt-5 font-serif text-[15px] italic text-soft">Полный флакон — <span className="not-italic text-ink/85">{a.bottle}</span></p>}

        <section aria-labelledby="extra-reviews" className="mt-12 border-t border-ink/10 pt-6 text-[15px] leading-relaxed text-ink/80">
          <h2 id="extra-reviews" className="mb-5 font-serif text-[19px] text-ink">
            Отзывы
          </h2>
          <ExtraReviews slug={a.slug} title={`${a.brand} ${a.name}`} />
        </section>
      </motion.div>
    </div>
  );
}

function ExtraReviews({ slug, title }: { slug: string; title: string }) {
  const r = useReviews(slug);
  return <AromaReviews slug={slug} title={title} list={r.list} failed={r.failed} />;
}
