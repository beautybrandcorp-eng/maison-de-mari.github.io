"use client";

import { useMemo, useSyncExternalStore } from "react";
import { aromas, type AromaWithImages, type Gender } from "@/data/aromas";
import { rest, supabaseEnabled } from "./supabase";

/**
 * Данные из админки на сайте (Supabase, таблицы mdm_*): правки цен и наличия, новые ароматы, уведомления, истории.
 * Сайт статический: эти данные подтягиваются в браузере: сразу показываем сохранённые (sessionStorage),
 * а свежие догружаем в фоне — при каждой загрузке страницы и при возвращении на вкладку (не чаще раза в FRESH).
 * Нет базы (ключи не заданы) или она недоступна — сайт работает как раньше, на данных из кода.
 * Здесь же — отправка заказа в базу и события для аналитики (без имён и телефонов).
 */

export type AromaRow = {
  slug: string;
  extra: boolean;
  brand: string | null;
  name: string | null;
  description: string | null;
  image: string | null;
  /** второе фото — карточка показывает его при наведении мышки (колонки может ещё не быть — тогда пусто) */
  mood?: string | null;
  variants: { label: string; price: number }[] | null;
  bottle: string | null;
  sold_out: boolean;
  published: boolean;
  /** для кого: у ароматов из кода пусто — как в коде */
  gender?: Gender | null;
  updated_by?: string | null;
  updated_at?: string | null;
  /** удалён в архив админки (30 дней), кто удалил; gone — удалён навсегда */
  deleted_at?: string | null;
  deleted_by?: string | null;
  gone?: boolean;
};
export type NewsRow = {
  id: string;
  created_at: string;
  tag: string;
  title: string;
  text: string;
  img: string | null;
  href: string | null;
  published: boolean;
  updated_by?: string | null;
};
/** слайд истории: фото, видео или только текст (src пустой) */
/** poster — кадр видео (для кружка и фона, пока видео грузится) */
export type StorySlide = { src?: string | null; kind?: "img" | "video"; poster?: string | null; text?: string | null };
/**
 * история на главной (как в Instagram): кружок с подписью, слайды листаются сами; кнопка-ссылка — на всех слайдах.
 * kind «highlight» — «Актуальное»: не исчезает (expires_at пустой), своя обложка (cover) и место в ряду (sort)
 */
export type StoryRow = {
  id: string;
  created_at: string;
  title: string;
  slides: StorySlide[];
  href: string | null;
  cta: string | null;
  published: boolean;
  expires_at: string | null;
  kind?: "story" | "highlight";
  cover?: string | null;
  sort?: number;
  updated_by?: string | null;
  updated_at?: string | null;
};

/** аромат с учётом админки: soldOut — «нет в наличии», photo — фото нового аромата, mood — второе фото (при наведении), extra — его нет в коде */
export type LiveAroma = AromaWithImages & { soldOut?: boolean; photo?: string; mood?: string; extra?: boolean };

type Remote = { aromas: AromaRow[]; news: NewsRow[]; stories: StoryRow[] };
const CACHE = "mdm-live-5";
/** при возвращении на вкладку данные моложе этого не перезапрашиваем (при загрузке страницы — всегда) */
const FRESH = 10_000;
let data: Remote | null = null;
let started = false;
/** когда данные последний раз пришли из базы */
let fetchedAt = 0;
let loading = false;
/** номер запроса: ответ, начатый до правки в админке, не должен затереть новое */
let turn = 0;
const subs = new Set<() => void>();

function load() {
  if (started || typeof window === "undefined" || !supabaseEnabled) return;
  started = true;
  try {
    const raw = window.sessionStorage.getItem(CACHE);
    if (raw) {
      data = (JSON.parse(raw) as { d: Remote }).d;
    }
  } catch {
    /* нет кэша — грузим */
  }
  refresh();
  if (!watching) {
    watching = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refresh();
    });
    // «Назад» в Safari возвращает страницу из памяти без загрузки
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) refresh();
    });
  }
}
let watching = false;

/** свежие данные из базы в фоне; на экране до ответа остаётся то, что уже есть */
function refresh() {
  if (loading || Date.now() - fetchedAt < FRESH) return;
  loading = true;
  const my = ++turn;
  // не дольше 8 секунд (старые Safari не знают AbortSignal.timeout — там без ограничения)
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined;
  Promise.all([
    // правки ароматов из кода приходят все (и «скрыт», и «удалён» — чтобы их не показывать), новые — только опубликованные
    rest<AromaRow[]>("mdm_aromas?select=*", { signal }),
    rest<NewsRow[]>("mdm_news?select=*&published=eq.true&order=created_at.desc&limit=30", { signal }),
    // истории: база сама отдаёт только опубликованные и не истёкшие; нет таблицы — просто без историй
    // «Актуальное» — те же строки с kind=highlight и без срока
    rest<StoryRow[]>("mdm_stories?select=id,created_at,title,slides,href,cta,published,expires_at,kind,cover,sort&order=created_at.desc&limit=60", { signal }).catch(() => data?.stories ?? []),
  ])
    .then(([a, n, st]) => {
      if (my !== turn) return;
      loading = false;
      fetchedAt = Date.now();
      const next: Remote = { aromas: a ?? [], news: n ?? [], stories: st ?? [] };
      // ничего не поменялось — страницу не перерисовываем
      const same = data !== null && JSON.stringify(data) === JSON.stringify(next);
      if (!same) data = next;
      try {
        window.sessionStorage.setItem(CACHE, JSON.stringify({ d: next }));
      } catch {
        /* без кэша */
      }
      if (!same) subs.forEach((f) => f());
    })
    .catch(() => {
      if (my !== turn) return;
      loading = false;
      // база недоступна — остаёмся на сохранённых данных, а без них — на данных из кода (пустой ответ: витрины не ждут его бесконечно)
      if (data) return;
      data = { aromas: [], news: [], stories: [] };
      subs.forEach((f) => f());
    });
}

/** после правки в админке — сайт в этой вкладке сразу видит новое */
export function dropLiveCache() {
  try {
    window.sessionStorage.removeItem(CACHE);
  } catch {
    /* ничего */
  }
  started = false;
  data = null;
  fetchedAt = 0;
  loading = false;
  turn++;
  load();
}

function useRemote(): Remote | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      load();
      return () => subs.delete(f);
    },
    () => data,
    () => null,
  );
}

/** аромат убран с сайта в админке: скрыт, удалён в архив или удалён навсегда */
const off = (o: AromaRow) => !o.published || !!o.deleted_at || !!o.gone;

/** slug ароматов, которые на сайте не показываем (скрыты или удалены в админке) */
export function useHidden(): Set<string> {
  const r = useRemote();
  return useMemo(() => new Set((r?.aromas ?? []).filter(off).map((o) => o.slug)), [r]);
}

/** данные из админки уже пришли (или базы нет) — можно честно сказать «аромат не найден» */
export function useLiveLoaded(): boolean {
  return useRemote() !== null || !supabaseEnabled;
}

export function applyRow(a: AromaWithImages, o?: AromaRow): LiveAroma {
  if (!o) return a;
  const variants = o.variants?.length ? o.variants : a.variants;
  return {
    ...a,
    // название и описание, исправленные в админке (пусто — как в коде)
    brand: o.brand ?? a.brand,
    name: o.name ?? a.name,
    description: o.description ? { ru: o.description, uz: o.description } : a.description,
    variants,
    price: variants?.length ? Math.min(...variants.map((v) => v.price)) : a.price,
    bottle: o.bottle ?? a.bottle,
    gender: o.gender ?? a.gender,
    mood: o.mood ?? undefined,
    soldOut: o.sold_out,
  };
}

export function rowToAroma(o: AromaRow): LiveAroma {
  const variants = o.variants ?? [];
  return {
    slug: o.slug,
    brand: o.brand ?? "",
    name: o.name ?? o.slug,
    gender: o.gender ?? "unisex",
    price: variants.length ? Math.min(...variants.map((v) => v.price)) : 0,
    variants: variants.length ? variants : undefined,
    bottle: o.bottle ?? undefined,
    ask: !variants.length,
    description: { ru: o.description ?? "", uz: o.description ?? "" },
    post: 0,
    images: o.image ? [o.image] : [],
    photo: o.image ?? undefined,
    mood: o.mood ?? undefined,
    soldOut: o.sold_out,
    extra: true,
  };
}

/** один аромат с правками из админки */
export function useLiveAroma<T extends AromaWithImages>(a: T): T & LiveAroma {
  const r = useRemote();
  return useMemo(() => {
    const o = r?.aromas.find((x) => x.slug === a.slug && !x.extra);
    return applyRow(a, o) as T & LiveAroma;
  }, [r, a]);
}

/** все ароматы на сайте: из кода (с правками) и новые из админки, без скрытых и удалённых — для поиска и избранного */
export function useAllAromas(): LiveAroma[] {
  const r = useRemote();
  return useMemo(() => {
    const by = new Map((r?.aromas ?? []).map((x) => [x.slug, x]));
    const base = aromas.filter((a) => !(by.has(a.slug) && off(by.get(a.slug)!))).map((a) => applyRow(a, by.get(a.slug)));
    const known = new Set(aromas.map((a) => a.slug));
    const extra = (r?.aromas ?? []).filter((x) => x.extra && !known.has(x.slug) && !off(x)).map(rowToAroma);
    return [...extra, ...base];
  }, [r]);
}

/** уведомления из админки (новые сверху) */
export function useLiveNews(): NewsRow[] {
  return useRemote()?.news ?? [];
}

const NO_STORIES: StoryRow[] = [];
const unexpired = (list: StoryRow[], now = Date.now()) => list.filter((x) => x.slides?.length && (!x.expires_at || Date.parse(x.expires_at) > now));
/** истории из админки (новые сверху); срок ещё раз проверяем здесь — вкладка может быть открыта долго */
export function useLiveStories(): StoryRow[] {
  const r = useRemote();
  return useMemo(() => unexpired(r?.stories ?? NO_STORIES), [r]);
}

/* ---------- в базу ---------- */

/** событие для аналитики: открыли аромат, положили в корзину, в избранное, искали */
export function track(kind: "view" | "cart" | "fav" | "search", slug?: string) {
  if (!supabaseEnabled) return;
  rest("mdm_events", { method: "POST", body: JSON.stringify({ kind, slug: slug?.slice(0, 120) ?? null }), headers: { Prefer: "return=minimal" } }).catch(() => {});
}

export type OrderItem = { slug: string; name: string; label: string; qty: number; price: number };

/** заказ из корзины — в базу (админка → Заказы). Telegram остаётся главным каналом: ошибка базы заказ не ломает */
export function submitOrder(o: { code: string; name: string; phone: string; address: string; comment: string; items: OrderItem[]; total: number }) {
  if (!supabaseEnabled) return Promise.resolve(false);
  return rest("mdm_orders", {
    method: "POST",
    body: JSON.stringify({ ...o, address: o.address || null, comment: o.comment || null, status: "new" }),
    headers: { Prefer: "return=minimal" },
  })
    .then(() => true)
    .catch(() => false);
}

/** номер заказа: MDM-ГГММДД-XXXX — им удобно найти заказ в админке */
export function orderCode(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `MDM-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
}

/** slug → аромат с правками: для списков (полки, витрина) */
export function useLiveMap(): Map<string, LiveAroma> {
  const all = useAllAromas();
  return useMemo(() => new Map(all.map((a) => [a.slug, a])), [all]);
}
