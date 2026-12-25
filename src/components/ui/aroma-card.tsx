"use client";

import Link from "next/link";
import { minSum, minUsd, type AromaWithImages } from "@/data/aromas";
import { sum } from "@/lib/cart";
import { hoverSrc, photoSrc } from "@/data/photos";
import { BottleImg } from "./bottle-img";
import { FavHeart } from "./fav-heart";
import { useLiveAroma, type LiveAroma } from "@/lib/live";

/**
 * Карточка аромата в сетках (семейства, поиск, избранное): фото флакона в арке, бренд, название, цена — ведёт на страницу аромата.
 * При наведении флакон сменяется атмосферным снимком из постов бутика (загружен в админке или есть в коде, см. HOVER в photos.ts).
 * Сердце в нижнем углу арки — отложить в избранное (место считаем от ширины карточки: арка 4:5 → высота 125cqw).
 */

export const priceFrom = (a: AromaWithImages) =>
  a.ask
    ? "цена по запросу"
    : a.usd
      ? `от ${minUsd(a)} $`
      : `от ${sum(minSum(a))}`;

/** арка карточки: полукруг во всю ширину; под флакон — отступы 24 px по бокам и снизу, 40 px сверху (классы bottle ниже) */
const CARD_ARCH = (w: number, h: number) => ({ maxW: w - 48, maxH: h - 64, rx: w / 2, ry: w / 2, base: h - 24 - w / 2 });

export const plural = (n: number) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return "аромат";
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "аромата";
  return "ароматов";
};

/** ссылка на аромат: у ароматов из кода — своя страница, у новых из админки — общая страница /aromat/?s=… */
export const aromaHref = (a: LiveAroma) =>
  a.extra ? `/aromat/?s=${encodeURIComponent(a.slug)}` : `/aromaty/${a.slug}/`;

export function AromaCard({ a: base }: { a: LiveAroma }) {
  // цены и наличие — с правками из админки
  const a = useLiveAroma(base);
  // второе фото из админки важнее снимка из кода
  const mood = a.mood ?? (a.extra ? null : hoverSrc(a.slug));
  const bottle = `absolute left-6 top-10 h-[calc(100%-4rem)] w-[calc(100%-3rem)] object-contain object-bottom drop-shadow-[0_14px_14px_rgba(40,25,10,.18)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 ${mood ? "pointer-fine:group-hover:opacity-0" : ""}`;
  return (
    <div className="group @container relative text-center">
      <Link href={aromaHref(a)} className="block focus-visible:outline-none">
        <span className="relative mx-auto block aspect-[4/5] w-full rounded-t-[999px] rounded-b-2xl bg-card/75 ring-1 ring-ink/[0.06] backdrop-blur-[2px] transition-shadow duration-500 group-hover:shadow-[0_18px_40px_-24px_rgba(90,60,25,0.5)] group-hover:ring-gold/40 group-has-[a:focus-visible]:ring-2 group-has-[a:focus-visible]:ring-gold">
          {/* Safari не берёт max-h-full от высоты, заданной пропорцией, — флакон вылезал за арку;
              поэтому картинка лежит в рамке с явными отступами, а арку режет clip-path (overflow-hidden с радиусом Safari теряет) */}
          <span className="absolute inset-0 [clip-path:inset(0_round_999px_999px_1rem_1rem)]">
            {a.photo ? (
              <BottleImg src={a.photo} className={bottle} arch={CARD_ARCH} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoSrc(a.slug)} alt="" loading="lazy" decoding="async" className={bottle} />
            )}
            {mood && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mood}
                alt=""
                loading="lazy"
                decoding="async"
                className="pointer-events-none absolute inset-0 size-full scale-[1.06] object-cover opacity-0 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-coarse:hidden group-hover:scale-100 group-hover:opacity-100"
              />
            )}
          </span>
        </span>
        <span className="mt-4 block text-[10px] font-medium uppercase tracking-[0.26em] text-gold">
          {a.brand}
        </span>
        <span className="mt-1 block font-serif text-[19px] leading-snug">
          {a.name}
        </span>
        <span className="mt-1 block text-[13px] text-soft">
          {a.soldOut ? "нет в наличии" : priceFrom(a)}
        </span>
      </Link>
      <FavHeart
        slug={a.slug}
        name={`${a.brand} ${a.name}`}
        className="absolute right-2.5 top-[calc(125cqw-3.5rem)]"
      />
    </div>
  );
}
