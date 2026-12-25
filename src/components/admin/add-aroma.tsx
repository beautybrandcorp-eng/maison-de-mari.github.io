"use client";

import { useEffect, useMemo, useState } from "react";
import { aromas, GENDER_LABEL, type Gender } from "@/data/aromas";
import { hoverSrc } from "@/data/photos";
import { slugify, sum, type Api, type AromaRowEx } from "./data";
import { useBottleCut } from "@/lib/bottle-photo";
import { BottleImg } from "@/components/ui/bottle-img";
import { compressImage } from "./image";
import { StaffBadge, useMe } from "./staff";

const BRANDS = [...new Set(aromas.map((a) => a.brand))].sort((a, b) => a.localeCompare(b));

/** Что редактируем: аромат сайта (правка поверх него) или аромат, добавленный через админку */
export type EditTarget = {
  slug: string;
  isCatalog: boolean;
  hasEdit: boolean;
  aroma: {
    brand: string;
    name: string;
    gender: Gender;
    variants?: { label: string; price: number }[];
    usd?: { label: string; usd: number }[];
    bottle?: string;
    description: string;
    image: string;
    mood?: string;
    soldOut: boolean;
  };
  /** как в коде сайта — чтобы в базу шли только настоящие изменения */
  original?: { brand: string; name: string; description: string; gender: Gender };
  onDone: () => void;
};
type Row = { label: string; price: string };
const GENDERS: Gender[] = ["women", "men", "unisex"];

const num = (s: string) => Number(String(s).replace(/[^\d]/g, "")) || 0;

function Step({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="a-panel p-5 sm:p-6">
      <div className="flex gap-4">
        <span className="a-num grid size-8 shrink-0 place-items-center rounded-full border border-[var(--a-line-strong)] text-sm text-[var(--a-gold)]">{n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl">{title}</h2>
          <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-[var(--a-muted)]">{hint}</p>
          <div className="mt-5 space-y-4">{children}</div>
        </div>
      </div>
    </section>
  );
}

function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string; children: React.ReactNode; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-[var(--a-rose)]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[var(--a-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

/** кнопка-рамка «Выбрать фото» */
function PhotoPick({ label, error, onPick }: { label: string; error?: boolean; onPick: (p: { file: File; url: string }) => void }) {
  return (
    <label
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-6 text-center text-sm ${error ? "border-[var(--a-rose)]" : "border-[var(--a-line-strong)]"} hover:border-[var(--a-gold)]`}
    >
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && f.type.startsWith("image/")) onPick({ file: f, url: URL.createObjectURL(f) });
          e.target.value = "";
        }}
      />
      <span className="font-medium">{label}</span>
      <span className="text-xs text-[var(--a-muted)]">JPG, PNG или WebP</span>
    </label>
  );
}

/** половина шага «Фото»: заголовок, пояснение, выбор и миниатюра */
function PhotoPart({ title, tag, note, children }: { title: string; tag?: string; note: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--a-line)] p-4">
      <div className="sm:min-h-[6.5rem]">
        <p className="text-sm font-medium">
          {title}
          {tag ? <span className="ml-2 text-xs font-normal text-[var(--a-muted)]">{tag}</span> : null}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--a-muted)]">{note}</p>
      </div>
      {children}
    </div>
  );
}

/** миниатюра; arch — в форме арки карточки, снимок обрезан по ней (так его увидят на сайте) */
function PhotoThumb({ src, arch, unsaved, onRemove, removeLabel }: { src: string; arch?: boolean; unsaved?: boolean; onRemove?: () => void; removeLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className={`relative aspect-[4/5] w-32 overflow-hidden bg-[var(--a-raised)] ${arch ? "rounded-b-xl rounded-t-full" : "rounded-xl"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- локальное превью */}
        <img src={src} alt="" className={`size-full ${arch ? "object-cover" : "object-contain"}`} />
        {onRemove ? (
          <button type="button" className="absolute bottom-1 right-1 grid size-8 place-items-center rounded-full bg-black/60 text-xs text-white" onClick={onRemove} aria-label={removeLabel}>
            ✕
          </button>
        ) : null}
      </div>
      {unsaved ? (
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--a-gold)] px-3 py-1.5 text-xs font-medium text-[var(--a-gold)]">
          <span aria-hidden className="size-1.5 rounded-full bg-[var(--a-gold)]" />
          Ещё не сохранено
        </span>
      ) : null}
    </div>
  );
}

export function AddAroma({ api, rows, onSaved, edit }: { api: Api; rows: AromaRowEx[]; onSaved: () => void; edit?: EditTarget }) {
  const e0 = edit?.aroma;
  const me = useMe();
  const [brand, setBrand] = useState(e0?.brand ?? "");
  const [name, setName] = useState(e0?.name ?? "");
  // для кого: у нового аромата выбирают сами (на сайте от этого зависит раздел «Для женщин» / «Для мужчин»)
  const [gender, setGender] = useState<Gender | null>(e0?.gender ?? null);
  const [mode, setMode] = useState<"sum" | "ask">(e0 && !e0.variants?.length ? "ask" : "sum");
  const [variants, setVariants] = useState<Row[]>(
    e0?.variants?.length ? e0.variants.map((v) => ({ label: v.label, price: String(v.price) })) : [{ label: "5 ml", price: "" }, { label: "10 ml", price: "" }],
  );
  const [bottle, setBottle] = useState(e0?.bottle ?? "");
  const [soldOut, setSoldOut] = useState(e0?.soldOut ?? false);
  const [desc, setDesc] = useState(e0?.description ?? "");
  const [photo, setPhoto] = useState<{ file?: File; url: string } | null>(e0?.image ? { url: e0.image } : null);
  /** второе фото: показывается на карточке при наведении мышки */
  const [mood, setMood] = useState<{ file?: File; url: string } | null>(e0?.mood ? { url: e0.mood } : null);
  /** второе фото, которое сейчас в базе */
  const [savedMood, setSavedMood] = useState(e0?.mood ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");

  // как сайт обработает фото: это видно до публикации
  const cut = useBottleCut(photo?.url);

  const slug = edit ? edit.slug : slugify(`${brand} ${name}`);
  // у части ароматов сайта второе фото уже есть в коде — загруженное его заменит
  const moodShown = mood?.url ?? (edit?.isCatalog ? hoverSrc(edit.slug) : null);
  // фото выбрано или убрано, но ещё не сохранено — превью его уже показывает, поэтому говорим об этом прямо
  const unsaved = !!photo?.file || !!mood?.file || (!mood && !!savedMood);
  const saveLabel = edit ? "Сохранить изменения" : "Опубликовать аромат";
  const taken = !edit && (aromas.some((a) => a.slug === slug) || rows.some((r) => r.slug === slug));
  const photoLocked = !!edit?.isCatalog; // фото ароматов сайта стоят в 3D-витрине и на полках — меняются в коде
  // в архиве и удалённые навсегда здесь не показываем — они в разделе «Архив»
  const mine = rows.filter((r) => r.extra && !r.deleted_at && !r.gone);

  useEffect(() => () => void (photo?.file && URL.revokeObjectURL(photo.url)), [photo]);
  useEffect(() => () => void (mood?.file && URL.revokeObjectURL(mood.url)), [mood]);

  const priced = variants.filter((v) => v.label.trim() && num(v.price));
  const shownPrice = useMemo(() => {
    if (mode === "ask" || !priced.length) return e0?.usd?.length ? `${Math.min(...e0.usd.map((u) => u.usd))} $` : "Цена по запросу";
    const list = priced.map((v) => num(v.price));
    return `${list.length > 1 && new Set(list).size > 1 ? "от " : ""}${sum(Math.min(...list))}`;
  }, [mode, priced, e0]);

  function validate() {
    const e: Record<string, string> = {};
    if (!brand.trim()) e.brand = "Укажите бренд, например «Creed».";
    if (!name.trim()) e.name = "Укажите название аромата.";
    if (taken) e.name = "Такой аромат уже есть. Добавьте концентрацию или выпуск в название: «Aventus Absolu».";
    if (!gender) e.gender = "Выберите, для кого аромат: для женщин, для мужчин или унисекс.";
    if (mode === "sum" && !priced.length) e.price = "Укажите хотя бы один распив и цену в сумах.";
    if (mode === "sum" && variants.some((v) => v.label.trim() && v.price.trim() && !num(v.price))) e.price = "Цена — только цифры, например 225 000.";
    if (!desc.trim()) e.desc = "Напишите 1–2 предложения: ноты и характер.";
    if (!photo) e.photo = "Добавьте фото флакона.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function save() {
    setMessage("");
    if (!validate()) {
      setMessage("Исправьте поля, отмеченные выше.");
      return;
    }
    setState("saving");
    try {
      const image = photoLocked ? null : photo?.file ? await api.upload(await compressImage(photo.file), "aromas") : (photo?.url ?? null);
      // второе фото отправляем, только если его поменяли: без колонки mood в базе остальное сохраняется как раньше
      const moodRow: { mood?: string | null } = mood?.file ? { mood: await api.upload(await compressImage(mood.file, 1000), "aromas") } : !mood && savedMood ? { mood: null } : {};
      const o = edit?.original;
      const differs = (v: string, base?: string) => (o && v.trim() === base ? null : v.trim());
      const row = {
        slug,
        extra: !edit?.isCatalog,
        brand: differs(brand, o?.brand),
        name: differs(name, o?.name),
        description: differs(desc, o?.description),
        // у аромата из кода сохраняем, только если поменяли
        gender: o && gender === o.gender ? null : gender,
        image,
        ...moodRow,
        variants: mode === "sum" ? priced.map((v) => ({ label: v.label.trim(), price: num(v.price) })) : null,
        bottle: bottle.trim() || null,
        sold_out: soldOut,
        // новый аромат сразу на сайте; при правке «скрыт / показан» не трогаем — правка скрытого не показывает его
        ...(edit ? {} : { published: true }),
      };
      await api.saveAroma(row);
      setState("saved");
      const title = `${brand.trim()} ${name.trim()}`;
      setMessage(
        edit
          ? `Изменения «${title}» сохранены${me ? ` — ${me}` : ""}${api.demo ? "." : " и уже видны на сайте."}`
          : `Аромат «${title}» добавлен${me ? ` — ${me}` : ""}${api.demo ? "." : " и уже виден на сайте."}`,
      );
      if (!edit) {
        setBrand("");
        setName("");
        setGender(null);
        setVariants([{ label: "5 ml", price: "" }, { label: "10 ml", price: "" }]);
        setBottle("");
        setSoldOut(false);
        setDesc("");
        setPhoto(null);
        setMood(null);
      } else {
        // форма остаётся открытой: фото теперь из базы, повторное сохранение не загрузит их ещё раз
        if (photo?.file && image) setPhoto({ url: image });
        if ("mood" in moodRow) {
          setSavedMood(moodRow.mood ?? null);
          setMood(moodRow.mood ? { url: moodRow.mood } : null);
        }
      }
      onSaved();
    } catch (e) {
      setState("error");
      // в базе ещё нет колонки для второго фото
      if (e instanceof Error && /PGRST204|42703/.test(e.message) && e.message.includes("mood"))
        return setMessage("Второе фото пока нельзя сохранить: базу нужно обновить (файл supabase/mdm.sql). Уберите второе фото и сохраните аромат без него.");
      setMessage(`Не удалось сохранить (${e instanceof Error ? e.message : "ошибка"}). Проверьте интернет и что выполнен файл supabase/mdm.sql, затем попробуйте ещё раз.`);
    }
  }

  async function patch(r: AromaRowEx, change: { published: boolean } | "delete") {
    try {
      if (change === "delete") {
        if (!confirm(`Удалить «${r.brand} ${r.name}»?\n\nОн сразу исчезнет с сайта и 30 дней пролежит в разделе «Архив» — оттуда его можно вернуть.`)) return;
        await api.saveAroma({ slug: r.slug, extra: true, deleted_at: new Date().toISOString() });
      } else await api.saveAroma({ slug: r.slug, ...change });
      onSaved();
    } catch {
      setMessage("Изменение не сохранилось. Проверьте интернет и попробуйте ещё раз.");
    }
  }

  async function resetEdit() {
    if (!edit) return;
    setState("saving");
    try {
      // правки убираем, а «скрыт» и наличие в архиве не трогаем: скрытый аромат после сброса остаётся скрытым
      await api.saveAroma({ slug: edit.slug, extra: false, brand: null, name: null, gender: null, description: null, image: null, variants: null, bottle: null, sold_out: false, ...(savedMood ? { mood: null } : {}) });
      onSaved();
      edit.onDone();
    } catch {
      setState("error");
      setMessage("Не удалось вернуть исходный вид. Проверьте интернет и попробуйте ещё раз.");
    }
  }

  return (
    <>
      <div className="mb-6">
        {edit ? (
          <>
            <button type="button" onClick={edit.onDone} className="a-btn a-btn-quiet -ml-3 mb-2">
              ← К ароматам
            </button>
            <h1 className="font-display text-3xl font-medium sm:text-4xl">Редактировать аромат</h1>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-[var(--a-muted)]">
              {edit.isCatalog
                ? "Это аромат сайта. Ваши правки сохранятся поверх него и сразу появятся на сайте — на полках, в окне аромата, в поиске и в корзине. Вернуть исходный вид можно кнопкой внизу."
                : "Аромат, добавленный через админку. Измените что нужно и нажмите «Сохранить изменения» — сайт обновится сразу."}
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl font-medium sm:text-4xl">Добавить аромат</h1>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-[var(--a-muted)]">
              Заполните пять шагов — справа сразу видно, как карточка будет выглядеть на сайте. После «Опубликовать» аромат появляется в поиске, в избранном и на
              своей странице без пересборки сайта.
            </p>
          </>
        )}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Step n={1} title="Основное" hint="Бренд и название пишите латиницей, как на флаконе. Если важна концентрация или выпуск, добавьте в название: «Aventus Absolu», «Libre Intense».">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="ap-brand" label="Бренд" hint="Начните вводить — появятся бренды, которые уже есть на сайте." error={errors.brand}>
                <input id="ap-brand" className="a-input" list="ap-brands" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Creed" aria-invalid={!!errors.brand} />
                <datalist id="ap-brands">
                  {BRANDS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </Field>
              <Field id="ap-name" label="Название" error={errors.name} hint={edit ? "Адрес страницы при правке не меняется." : slug ? `Адрес страницы: /aromat/?s=${slug}` : undefined}>
                <input id="ap-name" className="a-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Aventus" aria-invalid={!!errors.name} />
              </Field>
            </div>
            {/* для кого: на сайте аромат попадёт в раздел «Для женщин» или «Для мужчин»; унисекс — в оба */}
            <div>
              <p id="ap-gender" className="mb-1.5 text-sm font-medium">
                Для кого
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:max-w-md" role="radiogroup" aria-labelledby="ap-gender" aria-invalid={!!errors.gender}>
                {GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={gender === g}
                    onClick={() => setGender(g)}
                    className={`a-tab min-h-11 rounded-full border px-2 text-sm text-[var(--a-muted)] ${errors.gender && !gender ? "border-[var(--a-rose)]" : "border-[var(--a-line)]"}`}
                  >
                    {GENDER_LABEL[g]}
                  </button>
                ))}
              </div>
              {errors.gender && !gender ? (
                <p className="mt-1.5 text-xs text-[var(--a-rose)]" role="alert">
                  {errors.gender}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-[var(--a-muted)]">На сайте аромат попадёт в раздел «Для женщин» или «Для мужчин». Унисекс — в оба.</p>
              )}
            </div>
          </Step>

          <Step
            n={2}
            title="Цена и наличие"
            hint="Распив — в сумах, только цифры (пробелы можно). Если у распивов разная цена, на карточке будет «от …». Без цен аромат показывается «по запросу» — заказ через Telegram."
          >
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Как продаётся">
              <button type="button" aria-pressed={mode === "sum"} onClick={() => setMode("sum")} className="a-tab rounded-full border border-[var(--a-line)] px-3.5 py-1.5 text-sm text-[var(--a-muted)]">
                Распив, в сумах
              </button>
              <button type="button" aria-pressed={mode === "ask"} onClick={() => setMode("ask")} className="a-tab rounded-full border border-[var(--a-line)] px-3.5 py-1.5 text-sm text-[var(--a-muted)]">
                Цена по запросу
              </button>
            </div>
            {mode === "sum" ? (
              <div>
                <p className="mb-2 text-xs text-[var(--a-muted)]">Например: «5 ml» 225 000, «10 ml» 450 000. Пустую строку можно убрать крестиком.</p>
                <div className="space-y-2">
                  {variants.map((r, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        className="a-input"
                        placeholder="5 ml"
                        value={r.label}
                        aria-label="Объём"
                        onChange={(e) => setVariants(variants.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                      />
                      <input
                        className="a-input a-num max-w-44"
                        inputMode="numeric"
                        placeholder="Цена, сум"
                        value={r.price}
                        aria-label="Цена, сум"
                        onChange={(e) => setVariants(variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))}
                      />
                      <button type="button" className="a-btn a-btn-quiet shrink-0" onClick={() => setVariants(variants.filter((_, j) => j !== i))} aria-label="Убрать распив">
                        ✕
                      </button>
                    </div>
                  ))}
                  <button type="button" className="a-btn a-btn-line" onClick={() => setVariants([...variants, { label: "", price: "" }])}>
                    + Добавить распив
                  </button>
                </div>
                {errors.price ? (
                  <p className="mt-2 text-xs text-[var(--a-rose)]" role="alert">
                    {errors.price}
                  </p>
                ) : null}
              </div>
            ) : e0?.usd?.length ? (
              <p className="text-sm text-[var(--a-muted)]">Цены флакона в долларах ({e0.usd.map((u) => `${u.label} — ${u.usd} $`).join(", ")}) меняются в коде сайта.</p>
            ) : null}
            <Field id="ap-bottle" label="Полный флакон под заказ (необязательно)" hint="Покажется строкой под ценой: «100 ml — 550 $».">
              <input id="ap-bottle" className="a-input" value={bottle} onChange={(e) => setBottle(e.target.value)} placeholder="100 ml — 550 $" />
            </Field>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={soldOut} onChange={(e) => setSoldOut(e.target.checked)} className="size-4 accent-[var(--a-gold)]" />
              Нет в наличии — на сайте будет пометка, в корзину не положить
            </label>
          </Step>

          <Step n={3} title="Описание" hint="1–2 предложения: главные ноты и характер шлейфа. Без эмодзи и номеров Telegram — кнопки заказа уже есть на странице.">
            <Field id="ap-desc" label="Описание" error={errors.desc}>
              <textarea
                id="ap-desc"
                className="a-input min-h-28 resize-y"
                maxLength={1000}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Ананас, берёза и амбра — свежий дымный шипр с фруктовой нотой."
                aria-invalid={!!errors.desc}
              />
            </Field>
          </Step>

          <Step
            n={4}
            title="Фото"
            hint={
              photoLocked
                ? "Главное фото ароматов сайта стоит в 3D-витрине и на полках — его меняют в коде сайта. Второе фото можно загрузить здесь."
                : "Вертикальные или квадратные, от 1000 px, без надписей и цен поверх. Белый фон у главного фото сайт уберёт сам — результат видно в превью карточки."
            }
          >
            <div className="grid gap-6 sm:grid-cols-2 sm:gap-5">
              {/* главное фото — флакон */}
              <PhotoPart title="Главное фото" note="Флакон на белом или вырезанном фоне. Стоит на полке, в карточке и на странице аромата.">
                {photoLocked ? null : <PhotoPick label={photo ? "Заменить главное фото" : "Выбрать главное фото"} error={!!errors.photo} onPick={setPhoto} />}
                {errors.photo ? (
                  <p className="text-xs text-[var(--a-rose)]" role="alert">
                    {errors.photo}
                  </p>
                ) : null}
                {cut && !cut.cut && !photoLocked ? (
                  <p className="text-xs text-[var(--a-rose)]" role="status">
                    Фон на этом фото не убрать автоматически: он не белый. Аромат можно опубликовать, но флакон будет с фоном и без отражения. Лучше взять фото на
                    чисто белом фоне или с вырезанным фоном (PNG).
                  </p>
                ) : null}
                {photo ? <PhotoThumb src={photo.url} unsaved={!!photo.file} onRemove={photoLocked ? undefined : () => setPhoto(null)} removeLabel="Убрать главное фото" /> : null}
              </PhotoPart>
              {/* второе фото — карточка показывает его при наведении мышки */}
              <PhotoPart title="Второе фото" tag="необязательно" note="Появляется, когда на карточку наводят мышку. Снимок с настроением: интерьер, ноты, коллаж. На телефоне его не видно.">
                <PhotoPick label={moodShown ? "Заменить второе фото" : "Выбрать второе фото"} onPick={setMood} />
                {moodShown ? <PhotoThumb src={moodShown} arch unsaved={!!mood?.file} onRemove={mood ? () => setMood(null) : undefined} removeLabel="Убрать второе фото" /> : null}
              </PhotoPart>
            </div>
          </Step>

          <Step
            n={5}
            title={edit ? "Проверка и сохранение" : "Проверка и публикация"}
            hint={edit ? "Проверьте превью справа и сохраните — изменения сразу появятся на сайте." : "Проверьте превью справа: бренд, название, цену и фото. После публикации аромат можно скрыть или удалить в списке ниже."}
          >
            {unsaved && state !== "saving" ? (
              <p className="rounded-xl border border-[var(--a-gold)] px-4 py-3 text-sm text-[var(--a-gold)]" role="status">
                {photo?.file || mood?.file ? "Фото выбрано, но ещё не сохранено" : "Второе фото убрано, но это ещё не сохранено"}. Нажмите «{saveLabel}».
              </p>
            ) : null}
            {/* «сохранено» от прошлого раза прячем, если с тех пор выбрали новое фото */}
            {message && !(state === "saved" && unsaved) ? (
              <p className={`rounded-xl px-4 py-3 text-sm ${state === "saved" ? "bg-[rgba(143,193,154,0.12)] text-[var(--a-green)]" : "bg-[rgba(210,122,143,0.1)] text-[var(--a-rose)]"}`} role="status">
                {message}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="a-btn a-btn-gold" disabled={state === "saving"}>
                {state === "saving" ? (edit ? "Сохраняем…" : "Публикуем…") : saveLabel}
              </button>
              {edit ? (
                <button type="button" className="a-btn a-btn-line" onClick={edit.onDone}>
                  {state === "saved" ? "Готово" : "Отмена"}
                </button>
              ) : null}
              {edit?.isCatalog && edit.hasEdit ? (
                <button type="button" className="a-btn a-btn-quiet hover:!text-[var(--a-rose)]" onClick={resetEdit} disabled={state === "saving"}>
                  Вернуть как в коде сайта
                </button>
              ) : null}
            </div>
          </Step>
        </form>

        {/* превью карточки — как на сайте */}
        <aside className="xl:sticky xl:top-6">
          <p className="mb-2 text-sm text-[var(--a-muted)]">Так карточка будет выглядеть на сайте{moodShown ? ". Наведите мышку, чтобы увидеть второе фото" : ""}</p>
          <div className="rounded-2xl bg-[#f7f4ef] p-4 text-[#1f1914]">
            <div className="group relative grid aspect-[4/5] place-items-center overflow-hidden rounded-xl bg-white">
              {photo ? (
                <BottleImg key={photo.url} src={photo.url} className="absolute inset-0 size-full object-contain p-3" />
              ) : (
                <span className="text-sm text-[#6e6357]">Фото флакона</span>
              )}
              {moodShown ? (
                // eslint-disable-next-line @next/next/no-img-element -- превью второго фото
                <img src={moodShown} alt="" className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
              ) : null}
              {soldOut ? <span className="absolute left-2.5 top-2.5 rounded-full bg-[#f7f4ef] px-2 py-0.5 text-xs font-semibold text-[#6e6357]">Нет в наличии</span> : null}
            </div>
            <p className="mt-3 text-[0.7rem] font-medium uppercase tracking-[0.2em] text-[#8a672f]">{brand || "Бренд"}</p>
            <p className="mt-1 font-serif text-[1.15rem] leading-snug">{name || "Название аромата"}</p>
            <p className="mt-2 text-sm tabular-nums">{shownPrice}</p>
            {bottle.trim() ? <p className="mt-1 text-xs text-[#6e6357]">Флакон: {bottle.trim()}</p> : null}
            {gender ? <p className="mt-1 text-xs text-[#6e6357]">{GENDER_LABEL[gender]}</p> : null}
            {desc.trim() ? <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#6e6357]">{desc.trim()}</p> : null}
          </div>
        </aside>
      </div>

      {edit ? null : (
        <section className="mt-10">
          <h2 className="font-display mb-3 text-xl">Добавленные через админку</h2>
          {mine.length ? (
            <ul className="a-panel divide-y divide-[var(--a-line)]">
              {mine.map((r) => (
                <li key={r.slug} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  {r.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- превью
                    <img src={r.image} alt="" className="size-11 rounded-lg bg-white object-contain" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-[var(--a-muted)]">
                      {r.brand}
                      {r.gender ? ` · ${GENDER_LABEL[r.gender].toLowerCase()}` : ""}
                    </span>
                    <span className="block truncate">{r.name}</span>
                  </span>
                  <StaffBadge name={r.created_by} action="добавила" />
                  {r.updated_by && r.updated_by !== r.created_by ? <StaffBadge name={r.updated_by} action="правила" /> : null}
                  <span className={r.published ? "a-chip text-[var(--a-green)]" : "a-chip text-[var(--a-muted)]"}>{r.published ? "На сайте" : "Скрыт"}</span>
                  <a className="a-btn a-btn-quiet" href={`/aromat/?s=${r.slug}`} target="_blank" rel="noopener">
                    Открыть
                  </a>
                  <button type="button" className="a-btn a-btn-line" onClick={() => void patch(r, { published: !r.published })}>
                    {r.published ? "Скрыть" : "Показать"}
                  </button>
                  <button type="button" className="a-btn a-btn-quiet hover:!text-[var(--a-rose)]" onClick={() => void patch(r, "delete")}>
                    Удалить
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-panel px-5 py-6 text-sm text-[var(--a-muted)]">Пока ничего не добавлено.</p>
          )}
        </section>
      )}
    </>
  );
}
