"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { aromas } from "@/data/aromas";
import type { StoryRow, StorySlide } from "@/lib/live";
import { coverOf, rowToStory, type Slide, type Story } from "@/lib/stories";
import { StoryViewer } from "@/components/ui/story-viewer";
import { storyFiles, type Api } from "./data";
import { compressImage, videoPoster } from "./image";
import { StaffBadge } from "./staff";

/**
 * Истории на главной (как в Instagram) — выкладывают сотрудницы, прямо с телефона:
 * «Снять фото» и «Снять видео» открывают камеру, «Из галереи» — готовые снимки. В одной истории до 20 слайдов
 * (фото, видео или просто текст), подпись под кружком, кнопка-ссылка на аромат или в Telegram.
 * История на сайте 24 или 48 часов, потом исчезает сама; в админке лежит ещё 7 дней — можно выложить снова,
 * дальше удаляется вместе с фото и видео (cleanupStories при входе в админку).
 */
const HOUR = 3600_000;
const KEEP_DAYS = 7;
const MAX_VIDEO_MB = 50;
const MAX_SLIDES = 20;

type DSlide = { key: string; kind: "img" | "video" | "text"; url?: string; file?: File; poster?: string; posterFile?: File | null; text: string };
/** hours 0 — срок не менять (можно, только если история ещё на сайте: canKeep) */
type Draft = { id?: string; title: string; slides: DSlide[]; href: string; cta: string; hours: 0 | 24 | 48; canKeep: boolean; expires_at: string | null; before?: StoryRow };

const key = () => Math.random().toString(36).slice(2, 9);
const when = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const left = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  return h ? `${h} ч${m % 60 ? ` ${m % 60} мин` : ""}` : `${m} мин`;
};

type State = "live" | "hidden" | "expired";
const stateOf = (r: StoryRow, now: number): State =>
  r.expires_at && Date.parse(r.expires_at) <= now ? "expired" : r.published ? "live" : "hidden";

/** истории, у которых срок вышел больше 7 дней назад, — удалить вместе с файлами (при входе в админку) */
export async function cleanupStories(api: Api, rows: StoryRow[]): Promise<StoryRow[]> {
  const edge = Date.now() - KEEP_DAYS * 24 * HOUR;
  const old = rows.filter((r) => r.expires_at && Date.parse(r.expires_at) < edge);
  await Promise.all(old.map((r) => api.deleteStory(r).catch(() => {})));
  return rows.filter((r) => !old.includes(r));
}

export function StoriesAdmin({ api, stories, onChange }: { api: Api; stories: StoryRow[]; onChange: () => void }) {
  const [edit, setEdit] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [view, setView] = useState<Story | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const groups = useMemo(() => {
    const live = stories.filter((r) => stateOf(r, now) === "live");
    return { live, rest: stories.filter((r) => !live.includes(r)) };
  }, [stories, now]);

  const act = async (id: string, f: () => Promise<void>) => {
    setBusy(id);
    setError("");
    try {
      await f();
      onChange();
    } catch {
      setError("Не сохранилось. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setBusy("");
    }
  };
  const start = (r?: StoryRow) =>
    setEdit(
      r
        ? {
            id: r.id,
            title: r.title,
            slides: r.slides.map((s) => ({ key: key(), kind: s.src ? (s.kind === "video" ? "video" : "img") : "text", url: s.src ?? undefined, poster: s.poster ?? undefined, text: s.text ?? "" })),
            href: r.href ?? "",
            cta: r.cta ?? "",
            hours: stateOf(r, Date.now()) === "live" ? 0 : 24,
            canKeep: stateOf(r, Date.now()) === "live" && !!r.expires_at,
            expires_at: r.expires_at,
            before: r,
          }
        : { title: "", slides: [], href: "", cta: "", hours: 24, canKeep: false, expires_at: null },
    );

  const item = (r: StoryRow) => {
    const st = stateOf(r, now);
    const exp = r.expires_at ? Date.parse(r.expires_at) : 0;
    const cover = coverOf(rowToStory(r).slides);
    const videos = r.slides.filter((s) => s.kind === "video").length;
    return (
      <li key={r.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 ${st === "live" ? "" : "opacity-75"}`}>
        <button type="button" onClick={() => setView(rowToStory(r))} aria-label={`Посмотреть «${r.title}»`} className="shrink-0 rounded-full">
          <Circle src={cover} live={st === "live"} size="size-14" />
        </button>
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate font-medium">{r.title}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--a-muted)]">
            {st === "live" ? (
              <span className="a-chip text-[var(--a-green)]">{exp ? `на сайте ещё ${left(exp - now)}` : "на сайте"}</span>
            ) : st === "hidden" ? (
              <span className="a-chip text-[var(--a-muted)]">скрыта</span>
            ) : (
              <span className="a-chip text-[var(--a-amber)]">срок вышел {when(exp)}</span>
            )}
            <span>
              {r.slides.length} {plural(r.slides.length, "слайд", "слайда", "слайдов")}
              {videos ? ` · видео: ${videos}` : ""}
            </span>
            <StaffBadge name={r.updated_by} action="выложила" />
          </p>
          {st === "expired" ? <p className="mt-1 text-xs text-[var(--a-muted)]">Удалится сама {when(exp + KEEP_DAYS * 24 * HOUR)}, если не выложить снова.</p> : null}
        </div>
        <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
          {st === "live" ? (
            <button type="button" className="a-btn a-btn-line" disabled={busy === r.id} onClick={() => act(r.id, () => api.saveStory({ id: r.id, published: false }))}>
              Убрать с сайта
            </button>
          ) : (
            <button
              type="button"
              className="a-btn a-btn-gold"
              disabled={busy === r.id}
              onClick={() => act(r.id, () => api.saveStory({ id: r.id, published: true, expires_at: st === "expired" ? new Date(Date.now() + 24 * HOUR).toISOString() : r.expires_at }))}
            >
              {st === "expired" ? "Выложить снова на 24 ч" : "Вернуть на сайт"}
            </button>
          )}
          <button type="button" className="a-btn a-btn-line" onClick={() => start(r)}>
            Изменить
          </button>
          <button
            type="button"
            className="a-btn a-btn-quiet hover:!text-[var(--a-rose)]"
            disabled={busy === r.id}
            onClick={() => {
              if (confirm(`Удалить историю «${r.title}» вместе с фото и видео?`)) void act(r.id, () => api.deleteStory(r));
            }}
          >
            Удалить
          </button>
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-medium sm:text-4xl">Истории</h1>
        {!edit ? (
          <button type="button" className="a-btn a-btn-gold" onClick={() => start()}>
            + Новая история
          </button>
        ) : null}
      </div>
      <p className="a-panel mb-5 px-4 py-3 text-sm text-[var(--a-muted)]">
        Кружки на главной под кнопками — как в Instagram. Снимите фото или видео прямо с телефона: история будет на сайте 24 или 48 часов и исчезнет сама.
        После ваших историй сайт всегда показывает «Новинки» и «Как заказать».
      </p>

      {edit ? (
        <Editor
          api={api}
          draft={edit}
          onPreview={setView}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            onChange();
          }}
        />
      ) : null}

      {error ? (
        <p className="a-panel mb-4 border-[var(--a-rose)]/40 px-4 py-3 text-sm text-[var(--a-rose)]" role="alert">
          {error}
        </p>
      ) : null}

      <h2 className="mb-2 mt-2 text-sm font-semibold text-[var(--a-muted)]">Сейчас на сайте</h2>
      {groups.live.length ? (
        <ul className="a-panel mb-6 divide-y divide-[var(--a-line)]">{groups.live.map(item)}</ul>
      ) : (
        <p className="a-panel mb-6 px-5 py-8 text-center text-sm text-[var(--a-muted)]">Своих историй на сайте нет — там только «Новинки» и «Как заказать».</p>
      )}
      {groups.rest.length ? (
        <>
          <h2 className="mb-2 text-sm font-semibold text-[var(--a-muted)]">Скрытые и прошедшие</h2>
          <ul className="a-panel divide-y divide-[var(--a-line)]">{groups.rest.map(item)}</ul>
        </>
      ) : null}

      {view ? <StoryViewer stories={[view]} start={0} preview onClose={() => setView(null)} /> : null}
    </>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

function Circle({ src, live, size }: { src?: string; live: boolean; size: string }) {
  return (
    <span className={`relative grid ${size} place-items-center rounded-full`}>
      <span aria-hidden className={`absolute inset-0 rounded-full ${live ? "bg-[conic-gradient(from_200deg,#7d5a22,#d9b56c,#fff1cf,#b48a3e,#e9cf8f,#7d5a22)]" : "ring-1 ring-[var(--a-line-strong)]"}`} />
      <span className="relative size-[calc(100%-6px)] overflow-hidden rounded-full border-2 border-[var(--a-panel)] bg-[var(--a-raised)]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- обложка истории
          <img src={src} alt="" className="size-full object-cover" />
        ) : null}
      </span>
    </span>
  );
}

/* ---------- новая история / правка ---------- */

function Editor({ api, draft, onClose, onSaved, onPreview }: { api: Api; draft: Draft; onClose: () => void; onSaved: () => void; onPreview: (s: Story) => void }) {
  const [d, setD] = useState(draft);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<{ n: number; of: number; part: number } | null>(null);
  const photoIn = useRef<HTMLInputElement>(null);
  const videoIn = useRef<HTMLInputElement>(null);
  const galleryIn = useRef<HTMLInputElement>(null);
  // адреса предпросмотра снятых фото и видео — освобождаем, когда форма закрыта
  const blobs = useRef<string[]>([]);
  useEffect(() => () => blobs.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const blob = (f: File) => {
    const u = URL.createObjectURL(f);
    blobs.current.push(u);
    return u;
  };

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setErr("");
    const files = [...list].slice(0, MAX_SLIDES - d.slides.length);
    const next: DSlide[] = [];
    for (const f of files) {
      if (f.type.startsWith("video/")) {
        if (f.size > MAX_VIDEO_MB * 1024 * 1024) {
          setErr(`Видео больше ${MAX_VIDEO_MB} МБ — снимите покороче (до 30 секунд).`);
          continue;
        }
        const posterFile = await videoPoster(f);
        next.push({ key: key(), kind: "video", file: f, url: blob(f), posterFile, poster: posterFile ? blob(posterFile) : undefined, text: "" });
      } else if (f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)) {
        next.push({ key: key(), kind: "img", file: f, url: blob(f), text: "" });
      }
    }
    setD((cur) => ({ ...cur, slides: [...cur.slides, ...next].slice(0, MAX_SLIDES) }));
  };
  const setSlide = (k: string, patch: Partial<DSlide>) => setD((cur) => ({ ...cur, slides: cur.slides.map((s) => (s.key === k ? { ...s, ...patch } : s)) }));
  const move = (i: number, by: number) =>
    setD((cur) => {
      const s = [...cur.slides];
      const j = i + by;
      if (j < 0 || j >= s.length) return cur;
      [s[i], s[j]] = [s[j], s[i]];
      return { ...cur, slides: s };
    });
  const drop = (k: string) => setD((cur) => ({ ...cur, slides: cur.slides.filter((s) => s.key !== k) }));

  const href = d.href.trim();
  const story = (): Story => {
    const slides: Slide[] = d.slides.map((s) => ({
      kind: s.kind,
      src: s.kind === "text" ? undefined : s.url,
      poster: s.poster,
      text: s.text.trim() || undefined,
      href: href || undefined,
      cta: href ? d.cta.trim() || "Подробнее" : undefined,
    }));
    return { id: d.id ?? "preview", title: d.title.trim() || "История", cover: coverOf(slides), slides };
  };

  const check = () => {
    if (!d.slides.length) return "Добавьте хотя бы одно фото, видео или текст.";
    if (d.slides.some((s) => s.kind === "text" && !s.text.trim())) return "У текстового слайда нет текста.";
    if (!d.title.trim()) return "Подпишите кружок — например «Новинка» или «Акция».";
    if (href && !/^(https?:\/\/|\/)/.test(href)) return "Ссылка — страница сайта (/aromaty/…) или полный адрес https://…";
    return "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = check();
    if (problem) return setErr(problem);
    setErr("");
    const toUpload = d.slides.filter((s) => s.file).length;
    let n = 0;
    setBusy({ n: 0, of: toUpload, part: 0 });
    try {
      const out: StorySlide[] = [];
      for (const s of d.slides) {
        if (s.kind === "text") {
          out.push({ text: s.text.trim() });
          continue;
        }
        let src = s.url ?? null;
        let poster = s.poster ?? null;
        if (s.file) {
          n++;
          setBusy({ n, of: toUpload, part: 0 });
          const file = s.kind === "img" ? await compressImage(s.file, 1440).catch(() => s.file!) : s.file;
          src = await api.upload(file, "stories", (part) => setBusy({ n, of: toUpload, part }));
          poster = s.posterFile ? await api.upload(s.posterFile, "stories").catch(() => null) : null;
        }
        out.push({ src, kind: s.kind, poster, text: s.text.trim() || null });
      }
      const expires_at = d.hours ? new Date(Date.now() + d.hours * HOUR).toISOString() : d.expires_at;
      await api.saveStory({
        ...(d.id ? { id: d.id } : {}),
        title: d.title.trim().slice(0, 24),
        slides: out,
        href: href || null,
        cta: href ? d.cta.trim().slice(0, 30) || null : null,
        published: true,
        expires_at,
      });
      // фото и видео, убранные из истории при правке, — удаляем из хранилища
      if (d.before) {
        const kept = new Set(storyFiles({ slides: out }));
        const gone = storyFiles(d.before).filter((u) => !kept.has(u));
        if (gone.length) void api.removeFiles(gone);
      }
      onSaved();
    } catch {
      setErr("Не загрузилось — проверьте интернет и попробуйте ещё раз.");
    } finally {
      setBusy(null);
    }
  };

  const pick = "a-btn a-btn-line min-h-12 flex-1 basis-36 gap-2";
  return (
    <form onSubmit={submit} noValidate className="a-panel mb-6 grid gap-5 border-[var(--a-line-strong)] p-4 sm:p-6">
      <h2 className="font-display text-xl">{d.id ? "Изменить историю" : "Новая история"}</h2>

      {/* снять или выбрать: на телефоне «Снять» сразу открывает камеру */}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Фото и видео</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${pick} [@media(pointer:fine)]:hidden`} onClick={() => photoIn.current?.click()} disabled={d.slides.length >= MAX_SLIDES}>
            <Icon d="M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
            Снять фото
          </button>
          <button type="button" className={`${pick} [@media(pointer:fine)]:hidden`} onClick={() => videoIn.current?.click()} disabled={d.slides.length >= MAX_SLIDES}>
            <Icon d="M3 7h12v10H3V7Zm12 4 6-3v8l-6-3" />
            Снять видео
          </button>
          <button type="button" className={pick} onClick={() => galleryIn.current?.click()} disabled={d.slides.length >= MAX_SLIDES}>
            <Icon d="M4 5h16v14H4V5Zm0 10 5-5 4 4 3-3 4 4M15 9h.01" />
            <span className="[@media(pointer:fine)]:hidden">Из галереи</span>
            <span className="hidden [@media(pointer:fine)]:inline">Выбрать фото или видео</span>
          </button>
          <button
            type="button"
            className={pick}
            disabled={d.slides.length >= MAX_SLIDES}
            onClick={() => setD((cur) => ({ ...cur, slides: [...cur.slides, { key: key(), kind: "text", text: "" }] }))}
          >
            <Icon d="M5 6h14M12 6v13M9 19h6" />
            Слайд с текстом
          </button>
        </div>
        <input ref={photoIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void add(e.target.files).then(() => (e.target.value = ""))} />
        <input ref={videoIn} type="file" accept="video/*" capture="environment" hidden onChange={(e) => void add(e.target.files).then(() => (e.target.value = ""))} />
        <input ref={galleryIn} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => void add(e.target.files).then(() => (e.target.value = ""))} />
        <p className="mt-2 text-xs text-[var(--a-muted)]">До {MAX_SLIDES} слайдов. Видео — до {MAX_VIDEO_MB} МБ (примерно 30 секунд). Слайды идут по порядку, стрелками можно переставить.</p>
      </fieldset>

      {d.slides.length ? (
        <ol className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {d.slides.map((s, i) => (
            <li key={s.key} className="w-40 shrink-0 snap-start">
              <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-[radial-gradient(120%_80%_at_50%_0%,#3a2c1f,#120e0b)] ring-1 ring-[var(--a-line)]">
                {s.kind === "img" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- предпросмотр снимка
                  <img src={s.url} alt="" className="size-full object-cover" />
                ) : s.kind === "video" ? (
                  <video src={s.url} poster={s.poster} muted playsInline preload="metadata" className="size-full object-cover" />
                ) : (
                  <p className="grid size-full place-items-center p-3 text-center font-serif text-[15px] leading-snug text-[#f4ede2]">{s.text || "Текст слайда"}</p>
                )}
                <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {i + 1}
                  {s.kind === "video" ? " · видео" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => drop(s.key)}
                  aria-label={`Убрать слайд ${i + 1}`}
                  className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
                >
                  <Icon d="M6 6l12 12M18 6 6 18" />
                </button>
                <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Слайд ${i + 1} раньше`} className="grid size-9 place-items-center rounded-full bg-black/55 text-white disabled:opacity-30">
                    <Icon d="M15 5l-7 7 7 7" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === d.slides.length - 1}
                    aria-label={`Слайд ${i + 1} позже`}
                    className="grid size-9 place-items-center rounded-full bg-black/55 text-white disabled:opacity-30"
                  >
                    <Icon d="M9 5l7 7-7 7" />
                  </button>
                </div>
              </div>
              <label className="sr-only" htmlFor={`st-${s.key}`}>
                {s.kind === "text" ? `Текст слайда ${i + 1}` : `Подпись к слайду ${i + 1}`}
              </label>
              <textarea
                id={`st-${s.key}`}
                value={s.text}
                maxLength={300}
                rows={2}
                onChange={(e) => setSlide(s.key, { text: e.target.value })}
                placeholder={s.kind === "text" ? "Текст слайда" : "Подпись (необязательно)"}
                className="a-input mt-2 min-h-16 resize-none !px-3 !py-2 text-sm"
              />
            </li>
          ))}
        </ol>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="st-title" className="mb-1.5 block text-sm font-medium">
            Подпись под кружком
          </label>
          <input id="st-title" value={d.title} maxLength={24} onChange={(e) => setD({ ...d, title: e.target.value })} className="a-input" placeholder="Новинка, Акция, −20%…" />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Сколько показывать на сайте</legend>
          <div className="flex flex-wrap gap-1.5">
            {(d.canKeep ? ([0, 24, 48] as const) : ([24, 48] as const)).map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={d.hours === h}
                onClick={() => setD({ ...d, hours: h })}
                className="a-tab min-h-10 rounded-full border border-[var(--a-line)] px-4 text-sm text-[var(--a-muted)] hover:text-[var(--a-text)]"
              >
                {h === 24 ? "24 часа" : h === 48 ? "48 часов" : `как было — до ${when(Date.parse(d.expires_at!))}`}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="st-href" className="mb-1.5 block text-sm font-medium">
            Кнопка на слайдах — ссылка (необязательно)
          </label>
          <input id="st-href" list="st-pages" value={d.href} onChange={(e) => setD({ ...d, href: e.target.value })} className="a-input" placeholder="/aromaty/… или https://t.me/…" />
          <datalist id="st-pages">
            <option value="/aromaty/">Все ароматы</option>
            <option value="/vitrina/">Витрина</option>
            {aromas.map((a) => (
              <option key={a.slug} value={`/aromaty/${a.slug}/`}>
                {a.brand} — {a.name}
              </option>
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="st-cta" className="mb-1.5 block text-sm font-medium">
            Надпись на кнопке
          </label>
          <input id="st-cta" value={d.cta} maxLength={30} onChange={(e) => setD({ ...d, cta: e.target.value })} className="a-input" placeholder="Подробнее" disabled={!href} />
        </div>
      </div>

      {busy ? (
        <div role="status" className="grid gap-2 text-sm">
          <span>{busy.of ? `Загружаем ${busy.n} из ${busy.of}…${busy.part ? ` ${Math.round(busy.part * 100)}%` : ""}` : "Сохраняем…"}</span>
          <span className="h-1.5 overflow-hidden rounded-full bg-[var(--a-raised)]">
            <span className="block h-full rounded-full bg-[var(--a-gold)] transition-[width]" style={{ width: `${busy.of ? ((busy.n - 1 + busy.part) / busy.of) * 100 : 100}%` }} />
          </span>
        </div>
      ) : null}
      {err ? (
        <p role="alert" className="text-sm text-[var(--a-rose)]">
          {err}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className="a-btn a-btn-line" disabled={!!busy}>
          Отмена
        </button>
        <button
          type="button"
          className="a-btn a-btn-line"
          disabled={!d.slides.length || !!busy}
          onClick={() => onPreview(story())}
        >
          Посмотреть
        </button>
        <button type="submit" disabled={!!busy} className="a-btn a-btn-gold">
          {busy ? "Загружаем…" : d.id ? "Сохранить" : "Выложить"}
        </button>
      </div>
    </form>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
