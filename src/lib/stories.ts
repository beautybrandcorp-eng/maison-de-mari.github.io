"use client";

import { useBottleCut } from "./bottle-photo";
import { useMemo, useSyncExternalStore } from "react";
import { GENDER_LABEL, minUsd } from "@/data/aromas";
import { DETAILS } from "@/data/notes";
import { hoverSrc, photoSrc, thumbSrc } from "@/data/photos";
import { sum } from "./cart";
import { useAllAromas, useLiveStories, type LiveAroma, type StoryRow } from "./live";

/**
 * Истории на главной — как в Instagram: кружки под кнопками первого экрана, по нажатию — слайды на весь экран.
 * Сначала истории из админки (живут 24 или 48 часов), за ними постоянные: «Новинки» (сами собираются
 * из последних ароматов), «Актуальное» из админки (не исчезает) и «Как заказать».
 * Просмотренные слайды браузер помнит — кружок становится серым.
 */

export type Slide = {
  /** product — «пост» аромата: флакон в золотой арке, бренд, название и цена (Новинки) */
  kind: "img" | "video" | "text" | "product";
  src?: string;
  /** кадр видео — для кружка и фона, пока видео грузится */
  poster?: string;
  /** подпись поверх фото или сам текст текстового слайда */
  text?: string;
  /** маленькая надпись над текстом текстового слайда («Шаг 1») */
  kicker?: string;
  href?: string;
  cta?: string;
  /** для «поста» аромата: бренд, название, «семейство · для кого», цена; cut — флакон вырезан (прозрачный фон) */
  brand?: string;
  name?: string;
  meta?: string;
  price?: string;
  cut?: boolean;
};
/** highlight — постоянный кружок («Актуальное», «Новинки», «Как заказать»): стоит на своём месте в ряду, без «3 ч назад» */
export type Story = { id: string; title: string; cover?: string; coverFit?: "contain"; icon?: "bag"; at?: string; highlight?: boolean; slides: Slide[] };

/** история из админки → для показа; кнопка-ссылка одна на все слайды */
export function rowToStory(r: StoryRow): Story {
  const href = r.href?.trim() || undefined;
  const slides: Slide[] = r.slides.map((x) => ({
    kind: x.src ? (x.kind === "video" ? "video" : "img") : "text",
    src: x.src || undefined,
    poster: x.poster || undefined,
    text: x.text?.trim() || undefined,
    href,
    cta: href ? r.cta?.trim() || "Подробнее" : undefined,
  }));
  const highlight = r.kind === "highlight";
  return { id: r.id, title: r.title, at: highlight ? undefined : r.created_at, highlight, cover: r.cover || coverOf(slides), slides };
}

export const coverOf = (slides: Slide[]) => slides.map((s) => (s.kind === "img" ? s.src : s.poster)).find(Boolean);

const HOW: Slide[] = [
  { kind: "text", kicker: "Шаг 1", text: "Выберите аромат и объём распива: 5 или 10 мл." },
  { kind: "text", kicker: "Шаг 2", text: "Положите в корзину и оформите заказ." },
  { kind: "text", kicker: "Шаг 3", text: "Заказ придёт нам в Telegram, менеджер подтвердит наличие, доставку и оплату." },
  { kind: "text", kicker: "Доставка", text: "Доставляем по Ташкенту. Стоимость и время менеджер назовёт, когда подтвердит заказ." },
].map((s) => ({ ...s, kind: "text" as const, href: "/aromaty/", cta: "Все ароматы" }));

/** цена для «поста»: распив в сумах, флакон в долларах или «по запросу» */
const priceLine = (a: LiveAroma) =>
  a.soldOut ? "Нет в наличии" : a.usd?.length ? `Флакон от ${minUsd(a)} $` : a.price > 0 && !a.ask ? `Распив от ${sum(a.price)}` : "Цена по запросу";

/** все истории сайта: из админки, потом «Новинки», «Актуальное» и «Как заказать» */
export function useSiteStories(): Story[] {
  const live = useLiveStories();
  const all = useAllAromas();
  // обложка «Новинок» — первый новый аромат, с вырезанным фоном
  const cover = useBottleCut(all.find((a) => a.extra && a.photo)?.photo);
  return useMemo(() => {
    // новинки: добавленные в админке — первыми, дальше ароматы из кода по номеру поста в канале
    const fresh = [...all]
      .filter((a) => (a.extra ? a.photo : true))
      .sort((a, b) => (b.extra ? Infinity : b.post) - (a.extra ? Infinity : a.post))
      .slice(0, 6);
    // каждый слайд — «пост» аромата: студийный флакон целиком (1400 px, прозрачный фон), не растянутый на весь экран
    const arrivals: Story = {
      id: "site-new",
      title: "Новинки",
      highlight: true,
      slides: fresh.map((a) => ({
        kind: "product",
        src: a.extra ? a.photo : photoSrc(a.slug),
        cut: !a.extra,
        kicker: "Новинка",
        brand: a.brand,
        name: a.name,
        meta: [a.extra ? "" : DETAILS[a.slug]?.family.ru, GENDER_LABEL[a.gender].toLowerCase()].filter(Boolean).join(" · "),
        price: priceLine(a),
        href: a.extra ? `/aromat/?s=${encodeURIComponent(a.slug)}` : `/aromaty/${a.slug}/`,
        cta: "Смотреть аромат",
      })),
    };
    // кружок «Новинки»: атмосферный снимок первого аромата, если есть, иначе сам флакон целиком
    const first = fresh[0];
    if (first) {
      const mood = first.extra ? null : hoverSrc(first.slug);
      arrivals.cover = first.extra ? (cover?.url ?? first.photo) : (mood ?? thumbSrc(first.slug));
      if (first.extra ? cover?.cut : !mood) arrivals.coverFit = "contain";
    }
    const how: Story = { id: "site-how", title: "Как заказать", icon: "bag", highlight: true, slides: HOW };
    const rows = live.map(rowToStory);
    // актуальное — в порядке, который задали в админке
    const sortOf = new Map(live.map((r) => [r.id, r.sort ?? 0]));
    const highlights = rows.filter((s) => s.highlight).sort((a, b) => (sortOf.get(a.id) ?? 0) - (sortOf.get(b.id) ?? 0));
    return [...rows.filter((s) => !s.highlight), ...(arrivals.slides.length ? [arrivals] : []), ...highlights, how];
  }, [live, all, cover]);
}

/* ---------- просмотренные слайды (в этом браузере) ---------- */

const SEEN_KEY = "mdm-stories-seen";
const NONE = new Set<string>();
let seen: Set<string> | null = null;
const subs = new Set<() => void>();

function readSeen(): Set<string> {
  if (seen) return seen;
  try {
    seen = new Set(JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    seen = new Set();
  }
  return seen;
}

export const slideKey = (s: Story, i: number) => `${s.id}:${s.slides[i]?.src ?? s.slides[i]?.text ?? i}`;

export function markSeen(key: string) {
  const cur = readSeen();
  if (cur.has(key)) return;
  // помним последние 400 слайдов — истории из админки всё равно живут не больше двух суток
  seen = new Set([...cur, key].slice(-400));
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    /* без памяти */
  }
  subs.forEach((f) => f());
}

export function useSeen(): Set<string> {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    readSeen,
    () => NONE,
  );
}

export const isSeen = (s: Story, set: Set<string>) => s.slides.every((_, i) => set.has(slideKey(s, i)));
/** с какого слайда открывать: с первого непросмотренного (всё видели — с начала) */
export const firstUnseen = (s: Story, set: Set<string>) => Math.max(0, s.slides.findIndex((_, i) => !set.has(slideKey(s, i))));
export const seenNow = () => (typeof window === "undefined" ? NONE : readSeen());

/** «5 мин», «3 ч», «1 д» — сколько назад выложили */
export function ago(iso?: string): string {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (m < 1) return "только что";
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} ч` : `${Math.floor(h / 24)} д`;
}
