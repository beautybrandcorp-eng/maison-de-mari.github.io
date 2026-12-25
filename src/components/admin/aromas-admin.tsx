"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { aromas, GENDER_LABEL, type Gender } from "@/data/aromas";
import { photoSrc } from "@/data/photos";
import { AddAroma, type EditTarget } from "./add-aroma";
import { sum, type Api, type AromaRowEx } from "./data";
import { StaffBadge } from "./staff";

type Item = {
  slug: string;
  brand: string;
  name: string;
  gender: Gender;
  image: string;
  /** второе фото, загруженное в админке */
  mood?: string;
  variants?: { label: string; price: number }[];
  usd?: { label: string; usd: number }[];
  bottle?: string;
  description: string;
  soldOut: boolean;
  origin: "catalog" | "edited" | "admin";
  /** на сайте не виден (кнопка «Скрыть») */
  hidden?: boolean;
  by?: string | null;
  createdBy?: string | null;
  original?: { brand: string; name: string; description: string; gender: Gender };
};

type Show = "all" | "stock" | "sold" | "hidden" | "edited" | "admin" | Gender;
const SHOW: [Show, string][] = [
  ["all", "Все ароматы"],
  ["stock", "В наличии"],
  ["sold", "Нет в наличии"],
  ["hidden", "Скрытые"],
  ["edited", "Изменённые"],
  ["admin", "Из админки"],
  ["women", GENDER_LABEL.women],
  ["men", GENDER_LABEL.men],
  ["unisex", GENDER_LABEL.unisex],
];

/** в архиве или удалён навсегда — в списке ароматов не показываем */
export const archived = (r?: AromaRowEx) => !!r && (!!r.deleted_at || !!r.gone);
/** строка меняет сам аромат (цены, название, наличие…), а не только скрывает его */
const changes = (r: AromaRowEx) => !!(r.brand || r.name || r.description || r.image || r.mood || r.variants?.length || r.bottle || r.sold_out || r.gender);

const I = {
  edit: "M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Zm9.5-13.5 4 4",
  hide: "M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7a13 13 0 0 1-2.8 3.9M6.6 6.6A13.3 13.3 0 0 0 2.5 12c1 2.5 4.5 7 9.5 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2",
  show: "M2.5 12c1-2.5 4.5-7 9.5-7s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7s-8.5-4.5-9.5-7Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  trash: "M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3",
  open: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
};
function Ico({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/**
 * Ароматы: все ароматы сайта и добавленные через админку, поиск,
 * «Редактировать» (цены распива, флакон, наличие, название, описание) — правки сразу видны на сайте,
 * «Скрыть» — аромат остаётся здесь, но на сайте не виден, «Удалить» — в архив на 30 дней (оттуда можно вернуть).
 */
export function AromasAdmin({ api, rows, onAdd, onArchive, onChange }: { api: Api; rows: AromaRowEx[]; onAdd: () => void; onArchive: () => void; onChange: () => void }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // «… в архиве» с кнопкой «Вернуть» — несколько секунд после удаления
  const [gone, setGone] = useState<Item | null>(null);
  const goneTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reduce = useReducedMotion();
  useEffect(() => () => clearTimeout(goneTimer.current), []);

  const all = useMemo<Item[]>(() => {
    const by = new Map(rows.map((r) => [r.slug, r]));
    const catalog = aromas.flatMap((a): Item[] => {
      const r = by.get(a.slug);
      if (archived(r)) return [];
      const original = { brand: a.brand, name: a.name, description: a.description.ru, gender: a.gender };
      const base: Item = { slug: a.slug, brand: a.brand, name: a.name, gender: a.gender, image: photoSrc(a.slug), variants: a.variants, usd: a.usd, bottle: a.bottle, description: a.description.ru, soldOut: false, origin: "catalog", original };
      if (!r) return [base];
      return [
        {
          ...base,
          brand: r.brand ?? a.brand,
          name: r.name ?? a.name,
          gender: r.gender ?? a.gender,
          description: r.description ?? a.description.ru,
          variants: r.variants?.length ? r.variants : a.variants,
          bottle: r.bottle ?? a.bottle,
          mood: r.mood ?? undefined,
          soldOut: r.sold_out,
          origin: changes(r) ? "edited" : "catalog",
          hidden: !r.published,
          by: r.updated_by,
        },
      ];
    });
    const known = new Set(aromas.map((a) => a.slug));
    const added = rows
      .filter((r) => r.extra && !known.has(r.slug) && !archived(r))
      .map(
        (r): Item => ({
          slug: r.slug,
          brand: r.brand ?? "",
          name: r.name ?? r.slug,
          gender: r.gender ?? "unisex",
          image: r.image ?? "",
          mood: r.mood ?? undefined,
          variants: r.variants ?? undefined,
          bottle: r.bottle ?? undefined,
          description: r.description ?? "",
          soldOut: r.sold_out,
          origin: "admin",
          hidden: !r.published,
          createdBy: r.created_by,
          by: r.updated_by,
        }),
      );
    // сначала добавленные и изменённые сотрудницами — их видно сразу
    return [...added, ...catalog.filter((p) => p.origin === "edited"), ...catalog.filter((p) => p.origin === "catalog")];
  }, [rows]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return all.filter(
      (p) =>
        (show === "all" || (show === "stock" && !p.soldOut) || (show === "sold" && p.soldOut) || (show === "hidden" && p.hidden) || p.origin === show || p.gender === show) &&
        (!query || `${p.brand} ${p.name}`.toLowerCase().includes(query)),
    );
  }, [q, show, all]);
  const hiddenCount = all.filter((p) => p.hidden).length;

  const startEdit = (p: Item) => {
    document.getElementById("admin-root")?.scrollTo({ top: 0 });
    setEditing({
      slug: p.slug,
      isCatalog: p.origin !== "admin",
      hasEdit: p.origin === "edited",
      aroma: { brand: p.brand, name: p.name, gender: p.gender, variants: p.variants, usd: p.usd, bottle: p.bottle, description: p.description, image: p.image, mood: p.mood, soldOut: p.soldOut },
      original: p.original,
      onDone: () => setEditing(null),
    });
  };

  // одной кнопкой прямо из списка: наличие, скрыть/показать, удалить в архив
  const run = async (p: Item, row: Parameters<Api["saveAroma"]>[0]) => {
    setError("");
    setBusy(p.slug);
    try {
      await api.saveAroma(row);
      onChange();
      return true;
    } catch {
      setError("Изменение не сохранилось. Проверьте интернет и попробуйте ещё раз.");
      return false;
    } finally {
      setBusy(null);
    }
  };
  const extra = (p: Item) => p.origin === "admin";
  const toggleStock = (p: Item) => void run(p, { slug: p.slug, extra: extra(p), sold_out: !p.soldOut });
  const toggleHidden = (p: Item) => void run(p, { slug: p.slug, extra: extra(p), published: !!p.hidden });
  const remove = async (p: Item) => {
    if (!confirm(`Удалить «${p.brand} ${p.name}»?\n\nОн сразу исчезнет с сайта и 30 дней пролежит в разделе «Архив» — оттуда его можно вернуть. Потом удалится навсегда.`)) return;
    if (!(await run(p, { slug: p.slug, extra: extra(p), deleted_at: new Date().toISOString() }))) return;
    clearTimeout(goneTimer.current);
    setGone(p);
    goneTimer.current = setTimeout(() => setGone(null), 8000);
  };
  const undo = async () => {
    if (!gone) return;
    const p = gone;
    setGone(null);
    await run(p, { slug: p.slug, extra: extra(p), deleted_at: null });
  };

  if (editing) return <AddAroma key={editing.slug} api={api} rows={rows} onSaved={onChange} edit={editing} />;

  const price = (p: Item) =>
    p.variants?.length ? p.variants.map((v) => `${v.label} — ${sum(v.price)}`) : p.usd?.length ? p.usd.map((u) => `${u.label} — ${u.usd} $`) : ["по запросу"];
  const href = (p: Item) => (p.origin === "admin" ? `/aromat/?s=${p.slug}` : `/aromaty/${p.slug}/`);
  const stock = (p: Item, big?: boolean) => (
    <button
      type="button"
      onClick={() => toggleStock(p)}
      disabled={busy === p.slug}
      title={p.soldOut ? "Отметить: есть в наличии" : "Отметить: нет в наличии"}
      className={`a-chip hover:opacity-80 ${big ? "min-h-10 px-3.5" : ""}`}
      style={{ color: p.soldOut ? "var(--a-grey)" : "var(--a-green)", background: "color-mix(in srgb, currentColor 13%, transparent)" }}
    >
      {p.soldOut ? "Нет в наличии" : "В наличии"}
    </button>
  );
  const marks = (p: Item) => (
    <>
      {p.hidden ? <span className="a-chip shrink-0 text-[var(--a-muted)]">скрыт на сайте</span> : null}
      {p.origin === "edited" ? <span className="a-chip shrink-0 text-[var(--a-gold)]">изменён</span> : null}
      {p.origin === "admin" ? <span className="a-chip shrink-0 text-[var(--a-blue)]">из админки</span> : null}
      {p.createdBy ? <StaffBadge name={p.createdBy} action="добавила" /> : null}
      {p.by && p.by !== p.createdBy ? <StaffBadge name={p.by} action={p.origin === "edited" ? "изменила" : "правила"} /> : null}
    </>
  );
  const thumb = (p: Item, size: string) =>
    p.image ? (
      // eslint-disable-next-line @next/next/no-img-element -- маленькое превью
      <img src={p.image} alt="" loading="lazy" className={`${size} shrink-0 rounded-lg bg-white object-contain p-0.5 ${p.hidden ? "opacity-45" : ""}`} />
    ) : (
      <span className={`${size} shrink-0 rounded-lg bg-[var(--a-raised)]`} />
    );
  const hideLabel = (p: Item) => (p.hidden ? "Показать на сайте" : "Скрыть с сайта");

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-medium sm:text-4xl">Ароматы</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="a-btn a-btn-line" onClick={onArchive}>
            Архив
          </button>
          <button type="button" className="a-btn a-btn-gold" onClick={onAdd}>
            + Добавить аромат
          </button>
        </div>
      </div>
      <p className="a-panel mb-5 px-4 py-3 text-sm text-[var(--a-muted)]">
        Здесь все {all.length} ароматов сайта{hiddenCount ? `, из них скрыто: ${hiddenCount}` : ""}. «Редактировать» — цены распива, полный флакон, наличие, название,
        описание. «Скрыть» — аромат останется здесь, но на сайте его не будет. «Удалить» — в архив на 30 дней, оттуда его можно вернуть. Всё видно на сайте сразу.
      </p>
      {error ? (
        <p className="a-panel mb-4 border-[var(--a-rose)]/40 px-4 py-3 text-sm text-[var(--a-rose)]" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input className="a-input sm:max-w-sm" type="search" placeholder="Поиск по названию или бренду" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск ароматов" />
        <select className="a-input sm:max-w-56" value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Показать">
          {SHOW.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {/* телефон: карточки вместо широкой таблицы — всё видно без прокрутки вбок, кнопки под палец */}
      {list.length ? (
        <ul className="a-panel divide-y divide-[var(--a-line)] md:hidden">
          {list.map((p) => (
            <li key={p.slug} className="px-4 py-4">
              <div className="flex gap-3">
                {thumb(p, "size-14")}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-[var(--a-muted)]">
                    {p.brand} · {GENDER_LABEL[p.gender].toLowerCase()}
                  </p>
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="a-num mt-1 text-sm leading-snug">
                    {price(p).map((l) => (
                      <span key={l} className="block">
                        {l}
                      </span>
                    ))}
                    {p.bottle ? <span className="block text-xs text-[var(--a-muted)]">полный: {p.bottle}</span> : null}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {stock(p, true)}
                {marks(p)}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" className="a-btn a-btn-line min-w-0 flex-1" onClick={() => startEdit(p)}>
                  <Ico d={I.edit} />
                  Редактировать
                </button>
                <button type="button" className="a-btn a-btn-line size-10 shrink-0 px-0" onClick={() => toggleHidden(p)} disabled={busy === p.slug} aria-label={`${hideLabel(p)}: ${p.name}`} title={hideLabel(p)}>
                  <Ico d={p.hidden ? I.show : I.hide} />
                </button>
                <button type="button" className="a-btn a-btn-line size-10 shrink-0 px-0 hover:!text-[var(--a-rose)]" onClick={() => void remove(p)} disabled={busy === p.slug} aria-label={`Удалить ${p.name} в архив`} title="Удалить в архив">
                  <Ico d={I.trash} />
                </button>
                <a className="a-btn a-btn-line size-10 shrink-0 px-0" href={href(p)} target="_blank" rel="noopener" aria-label={`Открыть ${p.name} на сайте`} title="Открыть на сайте">
                  <Ico d={I.open} />
                </a>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="a-panel px-4 py-8 text-center text-sm text-[var(--a-muted)] md:hidden">Ничего не нашлось.</p>
      )}
      <div className="a-panel relative hidden overflow-x-auto md:block">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="text-xs text-[var(--a-muted)]">
            <tr className="border-b border-[var(--a-line)]">
              <th className="px-4 py-3 font-medium">Аромат</th>
              <th className="px-4 py-3 font-medium">Цена</th>
              <th className="px-4 py-3 font-medium">Наличие</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Действия</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--a-line)]">
            {list.map((p) => (
              <tr key={p.slug} className="hover:bg-[var(--a-raised)]/40">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {thumb(p, "size-11")}
                    <span className={`min-w-0 ${p.hidden ? "opacity-60" : ""}`}>
                      <span className="block text-xs text-[var(--a-muted)]">
                        {p.brand} · {GENDER_LABEL[p.gender].toLowerCase()}
                      </span>
                      <span className="block truncate">{p.name}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">{marks(p)}</span>
                  </div>
                </td>
                <td className="a-num px-4 py-2.5">
                  {price(p).map((l) => (
                    <span key={l} className="block whitespace-nowrap">
                      {l}
                    </span>
                  ))}
                  {p.bottle ? <span className="block whitespace-nowrap text-xs text-[var(--a-muted)]">полный: {p.bottle}</span> : null}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">{stock(p)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <button type="button" className="a-btn a-btn-line" onClick={() => startEdit(p)}>
                      <Ico d={I.edit} />
                      Редактировать
                    </button>
                    <button type="button" className="a-btn a-btn-line size-10 shrink-0 px-0" onClick={() => toggleHidden(p)} disabled={busy === p.slug} aria-label={`${hideLabel(p)}: ${p.name}`} title={hideLabel(p)}>
                      <Ico d={p.hidden ? I.show : I.hide} />
                    </button>
                    <button type="button" className="a-btn a-btn-line size-10 shrink-0 px-0 hover:!text-[var(--a-rose)]" onClick={() => void remove(p)} disabled={busy === p.slug} aria-label={`Удалить ${p.name} в архив`} title="Удалить в архив на 30 дней">
                      <Ico d={I.trash} />
                    </button>
                    <a className="a-btn a-btn-line size-10 shrink-0 px-0" href={href(p)} target="_blank" rel="noopener" aria-label={`Открыть ${p.name} на сайте`} title="Открыть на сайте">
                      <Ico d={I.open} />
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 ? <p className="px-4 py-8 text-center text-sm text-[var(--a-muted)]">Ничего не нашлось.</p> : null}
      </div>

      {/* после удаления: аромат в архиве — можно сразу вернуть или открыть архив */}
      <AnimatePresence>
        {gone ? (
          <motion.div
            key={gone.slug}
            role="status"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            className="a-panel fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-lg flex-wrap items-center gap-x-3 gap-y-2 border-[var(--a-line-strong)] px-4 py-3 text-sm shadow-2xl lg:bottom-6"
          >
            <span className="min-w-0 flex-1">
              «{gone.brand} {gone.name}» в архиве — на сайте его больше нет.
            </span>
            <button type="button" className="a-btn a-btn-line" onClick={() => void undo()}>
              Вернуть
            </button>
            <button type="button" className="a-btn a-btn-quiet" onClick={onArchive}>
              Архив
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
