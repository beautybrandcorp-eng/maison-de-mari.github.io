"use client";

import { useMemo, useSyncExternalStore } from "react";
import { hoverSrc, photoSrc } from "@/data/photos";
import { sum } from "./cart";
import { useAllAromas, useLiveStories, type StoryRow } from "./live";

/**
 * Истории на главной — как в Instagram: кружки под кнопками первого экрана, по нажатию — слайды на весь экран.
 * Сверху — истории из админки (живут 24 или 48 часов), за ними две постоянные: «Новинки» (сами собираются
 * из последних ароматов) и «Как заказать». Просмотренные слайды браузер помнит — кружок становится серым.
 */

export type Slide = {
  kind: "img" | "video" | "text";
  src?: string;
  /** кадр видео — для кружка и фона, пока видео грузится */
  poster?: string;
  /** подпись поверх фото или сам текст текстового слайда */
  text?: string;
  /** маленькая надпись над текстом текстового слайда («Шаг 1») */
  kicker?: string;
  href?: string;
  cta?: string;
};
export type Story = { id: string; title: string; cover?: string; icon?: "bag"; at?: string; slides: Slide[] };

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
  return { id: r.id, title: r.title, at: r.created_at, cover: coverOf(slides), slides };
}

export const coverOf = (slides: Slide[]) => slides.map((s) => (s.kind === "img" ? s.src : s.poster)).find(Boolean);

const HOW: Slide[] = [
  { kind: "text", kicker: "Шаг 1", text: "Выберите аромат и объём распива — 5 или 10 мл." },
  { kind: "text", kicker: "Шаг 2", text: "Положите в корзину и оформите заказ." },
  { kind: "text", kicker: "Шаг 3", text: "Заказ придёт нам в Telegram — менеджер подтвердит наличие, доставку и оплату." },
  { kind: "text", kicker: "Доставка", text: "Доставляем по Ташкенту. Стоимость и время менеджер назовёт, когда подтвердит заказ." },
].map((s) => ({ ...s, kind: "text" as const, href: "/aromaty/", cta: "Все ароматы" }));

/** все истории сайта: из админки, потом «Новинки» и «Как заказать» */
export function useSiteStories(): Story[] {
  const live = useLiveStories();
  const all = useAllAromas();
  return useMemo(() => {
    // новинки: добавленные в админке — первыми, дальше ароматы из кода по номеру поста в канале
    const fresh = [...all]
      .filter((a) => (a.extra ? a.photo : true))
      .sort((a, b) => (b.extra ? Infinity : b.post) - (a.extra ? Infinity : a.post))
      .slice(0, 6);
    const arrivals: Story = {
      id: "site-new",
      title: "Новинки",
      slides: fresh.map((a) => ({
        kind: "img",
        src: a.extra ? a.photo : (hoverSrc(a.slug) ?? photoSrc(a.slug)),
        text: [`${a.brand} — ${a.name}`, a.price > 0 && !a.ask ? `от ${sum(a.price)}` : ""].filter(Boolean).join("\n"),
        href: a.extra ? `/aromat/?s=${encodeURIComponent(a.slug)}` : `/aromaty/${a.slug}/`,
        cta: "Смотреть аромат",
      })),
    };
    arrivals.cover = arrivals.slides[0]?.src;
    const how: Story = { id: "site-how", title: "Как заказать", icon: "bag", slides: HOW };
    return [...live.map(rowToStory), ...(arrivals.slides.length ? [arrivals] : []), how];
  }, [live, all]);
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
