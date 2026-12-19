"use client";

import { aromas } from "@/data/aromas";
import type { AromaRow, NewsRow, OrderItem, StoryRow } from "@/lib/live";
import { changePassword, removeUploads, rest, upload } from "@/lib/supabase";
import { checkOfflinePassword, staffByName } from "./staff";

/**
 * Данные админки: заказы и чеки, отзывы, правки ароматов, уведомления, события аналитики.
 * Api — настоящая база (Supabase, таблицы mdm_*) или демо (примерные данные в памяти — пока база не подключена).
 */

export type OrderStatus = "new" | "confirmed" | "ready" | "done" | "cancelled";
export type AfterSale = "exchange" | "refund";
export type Order = {
  id: number;
  created_at: string;
  /** номер заказа и чека MDM-251211-4821 */
  code: string | null;
  name: string;
  phone: string;
  address: string | null;
  comment: string | null;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  note: string | null;
  /** когда и кто последней сохранила заметку менеджера (ставит база) */
  note_at?: string | null;
  note_by?: string | null;
  /** кто из сотрудниц последней меняла заказ */
  updated_by?: string | null;
  updated_at?: string | null;
  /** обмен или возврат по чеку */
  after_sale?: AfterSale | null;
  after_sale_note?: string | null;
  after_sale_at?: string | null;
  after_sale_by?: string | null;
};
export type OrderPatch = Partial<Pick<Order, "status" | "note" | "after_sale" | "after_sale_note" | "after_sale_at">>;

export type ReviewStatus = "pending" | "approved" | "rejected";
export type Review = {
  id: string;
  created_at: string;
  slug: string;
  name: string;
  rating: number;
  text: string;
  status: ReviewStatus;
  moderated_by?: string | null;
};

export type Event = { created_at: string; kind: "view" | "cart" | "fav" | "search"; slug: string | null };
/** просьба «Забыли пароль?» от сотрудницы — видит только администратор */
export type PasswordRequest = { name: string; created_at: string };
/** строка аромата с подписью, кто добавил */
export type AromaRowEx = AromaRow & { created_by?: string | null; created_at?: string };

export const ORDER_STATUS: Record<OrderStatus, { label: string; color: string }> = {
  new: { label: "Новый", color: "var(--a-gold)" },
  confirmed: { label: "Подтверждён", color: "var(--a-amber)" },
  ready: { label: "Собран", color: "var(--a-blue)" },
  done: { label: "Выдан", color: "var(--a-green)" },
  cancelled: { label: "Отменён", color: "var(--a-grey)" },
};
export const REVIEW_STATUS: Record<ReviewStatus, { label: string; color: string }> = {
  pending: { label: "На проверке", color: "var(--a-gold)" },
  approved: { label: "Опубликован", color: "var(--a-green)" },
  rejected: { label: "Отклонён", color: "var(--a-grey)" },
};

export type Api = {
  demo: boolean;
  orders(sinceIso: string): Promise<Order[]>;
  updateOrder(id: number, patch: OrderPatch): Promise<void>;
  reviews(): Promise<Review[]>;
  moderate(id: string, status: ReviewStatus | "delete"): Promise<void>;
  aromaRows(): Promise<AromaRowEx[]>;
  saveAroma(row: Partial<AromaRow> & { slug: string }): Promise<void>;
  deleteAroma(slug: string): Promise<void>;
  news(): Promise<NewsRow[]>;
  saveNews(row: Partial<NewsRow>): Promise<void>;
  deleteNews(id: string): Promise<void>;
  events(sinceIso: string): Promise<Event[]>;
  /** истории на главной (все, и с вышедшим сроком) */
  stories(): Promise<StoryRow[]>;
  saveStory(row: Partial<StoryRow>): Promise<void>;
  /** удалить историю вместе с её фото и видео; keep — файлы, которые есть и в других историях (их не трогаем) */
  deleteStory(row: StoryRow, keep?: Set<string>): Promise<void>;
  /** загрузить фото или видео; onProgress — доля 0…1 */
  upload(file: File, folder: string, onProgress?: (part: number) => void): Promise<string>;
  /** удалить загруженные файлы (заменённые при правке истории) */
  removeFiles(urls: string[]): Promise<void>;
  /** администратор: видит просьбы «Забыли пароль?» и ставит сотрудницам новые пароли */
  isOwner(): Promise<boolean>;
  /** сменить свой пароль (старый проверяется) */
  changePassword(current: string, next: string): Promise<void>;
  passwordRequests(): Promise<PasswordRequest[]>;
  /** новый пароль сотруднице — только администратор */
  setPassword(name: string, password: string): Promise<void>;
};

const minimal = { Prefer: "return=minimal" };

export function liveApi(token: string, email: string): Api {
  const r = <T>(path: string, init: RequestInit = {}) => rest<T>(path, { ...init, token });
  return {
    demo: false,
    orders: (since) => r<Order[]>(`mdm_orders?select=*&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc&limit=2000`),
    updateOrder: (id, patch) => r(`mdm_orders?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(patch), headers: minimal }),
    // таблицы отзывов может ещё не быть — тогда раздел просто пустой
    reviews: () => r<Review[]>("mdm_reviews?select=*&order=created_at.desc&limit=500").catch(() => []),
    moderate: (id, status) =>
      r(`mdm_reviews?id=eq.${id}`, status === "delete" ? { method: "DELETE", headers: minimal } : { method: "PATCH", body: JSON.stringify({ status }), headers: minimal }),
    aromaRows: () => r<AromaRowEx[]>("mdm_aromas?select=*&order=created_at.desc"),
    saveAroma: (row) =>
      r("mdm_aromas?on_conflict=slug", { method: "POST", body: JSON.stringify(row), headers: { Prefer: "resolution=merge-duplicates,return=minimal" } }),
    deleteAroma: (slug) => r(`mdm_aromas?slug=eq.${encodeURIComponent(slug)}`, { method: "DELETE", headers: minimal }),
    news: () => r<NewsRow[]>("mdm_news?select=*&order=created_at.desc"),
    saveNews: (row) =>
      row.id
        ? r(`mdm_news?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify(row), headers: minimal })
        : r("mdm_news", { method: "POST", body: JSON.stringify(row), headers: minimal }),
    deleteNews: (id) => r(`mdm_news?id=eq.${id}`, { method: "DELETE", headers: minimal }),
    events: (since) =>
      r<Event[]>(`mdm_events?select=created_at,kind,slug&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc&limit=20000`).catch(() => []),
    stories: () => r<StoryRow[]>("mdm_stories?select=*&order=created_at.desc").catch(() => []),
    saveStory: (row) =>
      row.id
        ? r(`mdm_stories?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify(row), headers: minimal })
        : r("mdm_stories", { method: "POST", body: JSON.stringify(row), headers: minimal }),
    deleteStory: async (row, keep) => {
      await r(`mdm_stories?id=eq.${row.id}`, { method: "DELETE", headers: minimal });
      await removeUploads(storyFiles(row).filter((u) => !keep?.has(u)), token);
    },
    upload: (file, folder, onProgress) => upload(file, token, folder, onProgress),
    removeFiles: (urls) => removeUploads(urls, token),
    // функций паролей может ещё не быть (старый mdm.sql) — тогда раздел просто без них
    isOwner: () => r<boolean>("rpc/am_owner", { method: "POST", body: "{}" }).catch(() => false),
    changePassword: (current, next) => changePassword(email, current, next),
    passwordRequests: () => r<PasswordRequest[]>("mdm_password_requests?select=*&order=created_at.desc").catch(() => []),
    setPassword: (name, password) => r("rpc/mdm_set_password", { method: "POST", body: JSON.stringify({ p_name: name, p_password: password }), headers: minimal }),
  };
}

/* ---------- демо: правдоподобные примерные данные за 90 дней, ничего не сохраняется ---------- */

const NAMES = ["Дилфуза", "Азиз", "Камила", "Шахзод", "Нигора", "Тимур", "Мадина", "Жасур", "Лола", "Рустам", "Севинч", "Бехруз"];
const STREETS = ["Чиланзар, 9 кв.", "Юнусабад, 4", "Мирзо-Улугбек, ул. Буюк Ипак Йули", "Яккасарай, ул. Шота Руставели", "Сергели, 7", "Шайхантахур, ул. Навои"];
const STAFF_NAMES = ["Королева", "Мари", "Арина"];

function rnd(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const p2 = (n: number) => String(n).padStart(2, "0");
/** номер как на сайте: MDM-ГГММДД-XXXX (дата по Ташкенту) */
function codeFor(at: Date, n: number) {
  const d = new Date(at.getTime() + 5 * 3600_000);
  return `MDM-${String(d.getUTCFullYear()).slice(2)}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}-${n}`;
}

export function demoApi(me: string): Api {
  const R = rnd(42);
  const now = Date.now();
  const sellable = aromas.filter((a) => a.variants?.length);
  // «популярность» аромата — спрос неравномерный, как в жизни
  const weight = sellable.map((_, i) => 0.3 + ((i * 37) % 11) / 4);
  const totalW = weight.reduce((a, b) => a + b, 0);
  const pick = () => {
    let x = R() * totalW;
    for (let i = 0; i < sellable.length; i++) if ((x -= weight[i]) <= 0) return sellable[i];
    return sellable[0];
  };
  // постоянные покупатели — часть телефонов повторяется
  const clients = Array.from({ length: 70 }, (_, k) => ({
    name: NAMES[k % NAMES.length],
    phone: `+998 9${Math.floor(R() * 10)} ${100 + Math.floor(R() * 900)} ${10 + Math.floor(R() * 90)} ${10 + Math.floor(R() * 90)}`,
    address: STREETS[Math.floor(R() * STREETS.length)],
  }));

  let orders: Order[] = [];
  for (let d = 89; d >= 0; d--) {
    const dayStart = Math.floor((now - d * 864e5) / 864e5) * 864e5;
    const weekday = new Date(dayStart).getUTCDay();
    const n = Math.round((weekday === 0 || weekday === 6 ? 2.6 : 1.7) * (0.6 + R() * 0.9) * (1 + (89 - d) / 140));
    for (let k = 0; k < n; k++) {
      // 10:00–21:59 по Ташкенту
      const at = new Date(dayStart + (10 + Math.floor(R() * 12) - 5) * 3600_000 + R() * 3600_000);
      if (at.getTime() > now) continue;
      const items: OrderItem[] = Array.from({ length: 1 + Math.floor(R() * 2.2) }, () => {
        const a = pick();
        const v = a.variants![Math.floor(R() * a.variants!.length)];
        return { slug: a.slug, name: `${a.brand} — ${a.name}`, label: v.label, qty: R() < 0.15 ? 2 : 1, price: v.price };
      });
      const age = (now - at.getTime()) / 864e5;
      const status: OrderStatus = age < 0.5 ? (R() < 0.7 ? "new" : "confirmed") : age < 2 ? (R() < 0.5 ? "ready" : "confirmed") : R() < 0.94 ? "done" : "cancelled";
      const c = clients[Math.floor(Math.pow(R(), 1.4) * clients.length)];
      const by = status === "new" ? null : STAFF_NAMES[Math.floor(R() * 3)];
      orders.push({
        id: 1000 + orders.length,
        created_at: at.toISOString(),
        code: codeFor(at, 1000 + Math.floor(R() * 9000)),
        name: `Пример: ${c.name}`,
        phone: c.phone,
        address: c.address,
        comment: R() < 0.2 ? "Позвонить за час до доставки" : null,
        items,
        total: items.reduce((s, i) => s + i.price * i.qty, 0),
        status,
        note: null,
        updated_by: by,
        updated_at: by ? new Date(at.getTime() + 2 * 3600_000).toISOString() : null,
      });
    }
  }
  // пара свежих заказов «Новый» — как будто пришли только что
  for (const [h, k] of [[0.4, 1], [1.6, 2]] as const) {
    const at = new Date(now - h * 3600_000);
    const a = pick();
    const items: OrderItem[] = a.variants!.slice(0, k).map((v) => ({ slug: a.slug, name: `${a.brand} — ${a.name}`, label: v.label, qty: 1, price: v.price }));
    const c = clients[k * 7];
    orders.push({ id: 1000 + orders.length, created_at: at.toISOString(), code: codeFor(at, 4821 + k), name: `Пример: ${c.name}`, phone: c.phone, address: c.address, comment: k === 1 ? "Позвонить за час до доставки" : null, items, total: items.reduce((s, i) => s + i.price, 0), status: "new", note: null });
  }
  orders.sort((x, y) => y.created_at.localeCompare(x.created_at));
  // пара обращений по чекам — чтобы раздел «Чеки» было видно в деле
  const done = orders.filter((o) => o.status === "done");
  if (done[3]) Object.assign(done[3], { after_sale: "exchange", after_sale_note: "Пример: поменяли 5 ml на 10 ml, доплата 360 000", after_sale_at: new Date(now - 3 * 3600_000).toISOString(), after_sale_by: "Мари" });
  if (done[9]) Object.assign(done[9], { after_sale: "refund", after_sale_note: "Пример: флакон пришёл с трещиной, вернули деньги", after_sale_at: new Date(now - 30 * 3600_000).toISOString(), after_sale_by: "Арина" });

  const ago = (h: number) => new Date(now - h * 3600_000).toISOString();
  const s0 = sellable[0]?.slug ?? aromas[0].slug;
  const s1 = sellable[3]?.slug ?? aromas[1].slug;
  const s2 = sellable[7]?.slug ?? aromas[2].slug;
  let reviews: Review[] = [
    { id: "d1", created_at: ago(2), slug: s0, name: "Пример", rating: 5, text: "Пример отзыва: шлейф держится весь день, на второй день ещё слышно на шарфе.", status: "pending" },
    { id: "d2", created_at: ago(9), slug: s1, name: "Пример", rating: 4, text: "Пример отзыва: взяла распив 5 мл на пробу — теперь хочу флакон.", status: "pending" },
    { id: "d3", created_at: ago(40), slug: s2, name: "Пример", rating: 5, text: "Пример отзыва: доставили в тот же день, всё аккуратно упаковано.", status: "approved", moderated_by: "Королева" },
  ];
  let rows: AromaRowEx[] = [];
  let news: NewsRow[] = [
    { id: "demo-1", created_at: ago(48), tag: "Акция", title: "−10% на второй распив", text: "До конца недели: второй распив в заказе — со скидкой 10%.", img: null, href: "https://t.me/Maisondemari", published: true, updated_by: "Королева" },
  ];
  let stories: StoryRow[] = [];
  // просьб о новом пароле без базы не бывает
  const requests: PasswordRequest[] = [];
  const events: Event[] = [];
  for (let k = 0; k < 2700; k++) {
    const a = R() < 0.25 ? aromas[Math.floor(R() * aromas.length)] : pick();
    const x = R();
    events.push({
      created_at: new Date(now - Math.floor(R() * 90 * 864e5)).toISOString(),
      kind: x < 0.72 ? "view" : x < 0.86 ? "cart" : x < 0.95 ? "fav" : "search",
      slug: x >= 0.95 ? ["роза", "ваниль", "creed", "табак", "уд", "жасмин", "lattafa"][Math.floor(R() * 7)] : a.slug,
    });
  }
  const wait = <T>(v: T) => new Promise<T>((res) => setTimeout(() => res(structuredClone(v)), 120));
  const stamp = () => ({ updated_by: me || null, updated_at: new Date().toISOString() });
  const noteStamp = (patch: OrderPatch) => ("note" in patch ? { note_at: patch.note ? new Date().toISOString() : null, note_by: patch.note ? me || null : null } : {});
  return {
    demo: true,
    orders: (since) => wait(orders.filter((o) => o.created_at >= since)),
    updateOrder: async (id, patch) => {
      orders = orders.map((o) =>
        o.id === id ? { ...o, ...patch, ...stamp(), ...noteStamp(patch), ...("after_sale" in patch ? { after_sale_by: patch.after_sale ? me || null : null } : {}) } : o,
      );
    },
    reviews: () => wait(reviews),
    moderate: async (id, status) => {
      reviews = status === "delete" ? reviews.filter((r) => r.id !== id) : reviews.map((r) => (r.id === id ? { ...r, status, moderated_by: me || null } : r));
    },
    aromaRows: () => wait(rows),
    saveAroma: async (row) => {
      const cur = rows.find((x) => x.slug === row.slug);
      const base: AromaRowEx = { slug: row.slug, extra: false, brand: null, name: null, description: null, image: null, variants: null, bottle: null, sold_out: false, published: true, created_at: new Date().toISOString(), created_by: me || null };
      // как триггер в базе: время и автор удаления в архив ставятся сами, срок не сдвигается
      const del =
        row.deleted_at === undefined
          ? {}
          : row.deleted_at === null
            ? { deleted_at: null, deleted_by: null }
            : cur?.deleted_at
              ? { deleted_at: cur.deleted_at, deleted_by: cur.deleted_by }
              : { deleted_at: new Date().toISOString(), deleted_by: me || null };
      rows = [{ ...base, ...cur, ...row, ...del, ...stamp() }, ...rows.filter((x) => x.slug !== row.slug)];
    },
    deleteAroma: async (slug) => {
      rows = rows.filter((x) => x.slug !== slug);
    },
    news: () => wait(news),
    saveNews: async (row) => {
      if (row.id) news = news.map((n) => (n.id === row.id ? { ...n, ...row, updated_by: me || null } : n));
      else news = [{ id: `demo-${Date.now()}`, created_at: new Date().toISOString(), tag: "Новость", title: "", text: "", img: null, href: null, published: true, ...row, updated_by: me || null } as NewsRow, ...news];
    },
    deleteNews: async (id) => {
      news = news.filter((n) => n.id !== id);
    },
    events: (since) => wait(events.filter((e) => e.created_at >= since)),
    stories: () => wait(stories),
    saveStory: async (row) => {
      if (row.id) stories = stories.map((x) => (x.id === row.id ? { ...x, ...row, updated_by: me || null, updated_at: new Date().toISOString() } : x));
      else
        stories = [
          { id: `demo-${Date.now()}`, created_at: new Date().toISOString(), title: "", slides: [], href: null, cta: null, published: true, expires_at: null, ...row, updated_by: me || null } as StoryRow,
          ...stories,
        ];
    },
    deleteStory: async (row) => {
      stories = stories.filter((x) => x.id !== row.id);
    },
    upload: async (file, _folder, onProgress) => {
      onProgress?.(1);
      return URL.createObjectURL(file);
    },
    removeFiles: async () => {},
    isOwner: async () => staffByName(me)?.role === "Администратор",
    // пароли без базы хранить негде: текущий проверяем, но сменить можно только после подключения Supabase
    changePassword: async (current) => {
      const login = staffByName(me)?.login ?? "";
      if (!(await checkOfflinePassword(login, current))) throw new Error("wrong");
      throw new Error("no_database");
    },
    passwordRequests: () => wait(requests),
    setPassword: async () => {
      throw new Error("no_database");
    },
  };
}

/** короткий slug из бренда и названия: «Creed Aventus» → creed-aventus */
export function slugify(s: string) {
  const map: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ы: "y", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h" };
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split("")
    .map((c) => map[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** все файлы истории: фото, видео и кадры-обложки видео */
export const storyFiles = (row: Pick<StoryRow, "slides">) => row.slides.flatMap((s) => [s.src, s.poster]).filter((u): u is string => !!u);

export const sum = (n: number) => `${Math.round(n).toLocaleString("ru-RU").replace(/\s/g, " ")} сум`;
export const when = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
