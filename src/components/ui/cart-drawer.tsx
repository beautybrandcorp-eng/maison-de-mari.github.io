"use client";

import { photoSrc } from "@/data/photos";
import { BottleImg } from "./bottle-img";
import { PrivacyNote } from "./privacy-note";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { aromas } from "@/data/aromas";
import { cart, cartPanel, countOf, kindOf, lineMoney, totalOf, totalText, usdTotalOf, useCart, useCartOpen, type CartItem } from "@/lib/cart";
import { orderCode, submitOrder } from "@/lib/live";
import { receiptPopup, saveReceipt, type ReceiptData } from "@/lib/receipt";
import { MANAGERS, tgLink } from "@/lib/contacts";

/**
 * Корзина — панель справа (на телефоне во весь экран). Три шага:
 * список (фото, объём, количество, удалить, итог) → оформление (имя, телефон, адрес) →
 * готово: открывается Telegram выбранного менеджера (src/lib/contacts.ts) с готовым текстом заказа, текст заодно копируется
 * (если Telegram не подставит его сам — покупатель просто вставит).
 * Фокус внутри панели, Esc закрывает, фокус возвращается на кнопку корзины. Данные формы запоминаются в браузере.
 */

const FORM_KEY = "mdm-checkout";
const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1]; // как выдвижные панели iOS

const BY_SLUG = new Map(aromas.map((a) => [a.slug, a]));
export const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
};

type Form = { name: string; phone: string; address: string; note: string };
const EMPTY_FORM: Form = { name: "", phone: "+998 ", address: "", note: "" };

/** подпись позиции для базы и чека: у флакона — с ценой в долларах */
const orderLabel = (i: CartItem) => (i.usd ? `${i.label} · ${i.usd} $` : i.ask ? "цена по запросу" : i.label);

function orderText(list: CartItem[], f: Form, code: string) {
  const lines = list.map((i, n) => {
    const a = BY_SLUG.get(i.slug);
    return `${n + 1}. ${a ? `${a.brand} — ${a.name}` : (i.name ?? i.slug)}, ${kindOf(i).toLowerCase()} × ${i.qty} = ${lineMoney(i)}`;
  });
  return [
    `Заказ с сайта Maison De Mari · ${code}`,
    "",
    ...lines,
    "",
    `Итого: ${totalText(list)}`,
    "",
    `Имя: ${f.name.trim()}`,
    `Телефон: ${f.phone.trim()}`,
    `Адрес: ${f.address.trim()}`,
    ...(f.note.trim() ? [`Комментарий: ${f.note.trim()}`] : []),
  ].join("\n");
}

export function CartDrawer() {
  const open = useCartOpen();
  const items = useCart();
  const reduce = useReducedMotion();
  const [step, setStep] = useState<"list" | "form" | "done">("list");
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();

  // открытие: запоминаем, откуда открыли; страница под панелью не прокручивается; Esc закрывает
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true }), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cartPanel.close();
      if (e.key !== "Tab" || !panel.current) return;
      // фокус не уходит за пределы панели
      const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prevOverflow;
      opener.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // каждое открытие — со списка (кроме случая, когда только что оформили)
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open && step !== "done") setStep("list");
  }

  const n = countOf(items);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={() => cartPanel.close()}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="absolute inset-y-0 right-0 flex w-full flex-col bg-card text-ink shadow-[-30px_0_80px_-40px_rgba(40,25,10,.45)] sm:w-[27rem] sm:border-l sm:border-ink/10"
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: reduce ? 0.2 : 0.5, ease: EASE }}
          >
            {/* шапка */}
            <div className="flex items-center justify-between gap-3 border-b border-gold/25 px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-7">
              <div className="flex items-center gap-2">
                {step === "form" && (
                  <button type="button" onClick={() => setStep("list")} aria-label="Назад к корзине" className="-ml-2 grid size-11 place-items-center rounded-full text-soft transition-colors hover:text-ink">
                    <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
                  </button>
                )}
                <h2 id={titleId} className="font-serif text-[1.6rem] leading-none">
                  {step === "form" ? "Оформление" : step === "done" ? "Почти готово" : "Корзина"}
                </h2>
                {step === "list" && n > 0 && (
                  <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-soft">
                    {n} {plural(n, "позиция", "позиции", "позиций")}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-autofocus
                onClick={() => cartPanel.close()}
                aria-label="Закрыть корзину"
                className="-mr-2 grid size-11 place-items-center rounded-full text-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                <X className="size-5" strokeWidth={1.4} />
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                className="flex min-h-0 flex-1 flex-col"
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: step === "list" ? -16 : 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              >
                {step === "list" && <ListStep items={items} onCheckout={() => setStep("form")} />}
                {step === "form" && <FormStep items={items} onDone={() => setStep("done")} />}
                {step === "done" && <DoneStep onAgain={() => setStep("list")} />}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------- шаг 1: список ---------- */
function ListStep({ items, onCheckout }: { items: CartItem[]; onCheckout: () => void }) {
  if (!items.length)
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <svg aria-hidden viewBox="0 0 24 24" className="size-10 text-gold/70" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8h12l-1 12H7L6 8Z" />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </svg>
        <p className="mt-5 font-serif text-[1.35rem]">Корзина пока пуста</p>
        <p className="mt-2 max-w-[28ch] text-[15px] leading-relaxed text-soft">Распив 5 и 10 мл — чтобы познакомиться с ароматом, прежде чем брать флакон.</p>
        <Link
          href="/aromaty/"
          onClick={() => cartPanel.close()}
          className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-8 text-[11px] font-medium uppercase tracking-[0.26em] text-night transition-opacity hover:opacity-90"
        >
          Выбрать аромат
        </Link>
      </div>
    );

  return (
    <>
      <ul className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7">
        <AnimatePresence initial={false}>
          {items.map((i) => (
            <Row key={`${i.slug}|${i.label}`} item={i} />
          ))}
        </AnimatePresence>
      </ul>
      <div className="border-t border-gold/25 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-7">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-soft">Итого</span>
          <span className="text-right font-serif text-[1.9rem] leading-none tabular-nums">{totalText(items)}</span>
        </div>
        <p className="mt-2 text-[13px] leading-snug text-soft">Доставка по Ташкенту — стоимость и время уточнит менеджер.</p>
        <button
          type="button"
          onClick={onCheckout}
          className="group relative mt-5 h-[52px] w-full overflow-hidden rounded-full bg-ink text-[11px] font-medium uppercase tracking-[0.28em] text-night transition-colors duration-500 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          {/* золото заливает кнопку снизу при наведении — как в окне аромата */}
          <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />
          <span className="relative">Оформить заказ</span>
        </button>
      </div>
    </>
  );
}

export function Row({ item: i }: { item: CartItem }) {
  const a = BY_SLUG.get(i.slug);
  const photo = "max-h-24 max-w-16 object-contain drop-shadow-[0_10px_12px_rgba(40,25,10,.18)]";
  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
      transition={{ duration: 0.25 }}
      className="flex gap-4 border-b border-ink/10 py-5 last:border-b-0"
    >
      <div className="grid h-24 w-16 shrink-0 place-items-center">
        {i.img && !a ? (
          <BottleImg src={i.img} className={photo} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={i.img ?? photoSrc(i.slug)} alt="" loading="lazy" className={photo} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium uppercase tracking-[0.24em] text-gold">{a?.brand}</p>
            <p className="mt-1 font-serif text-[1.1rem] leading-tight">{a?.name ?? i.name ?? i.slug}</p>
            <p className="mt-1 text-[13px] text-soft">{kindOf(i)}</p>
          </div>
          <button
            type="button"
            onClick={() => cart.remove(i.slug, i.label)}
            aria-label={`Убрать ${a ? a.name : ""} ${i.label} из корзины`}
            className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-soft/80 transition-colors hover:text-ink"
          >
            <X className="size-4" strokeWidth={1.4} />
          </button>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <div className="flex items-center rounded-full ring-1 ring-ink/12" role="group" aria-label="Количество">
            <button type="button" aria-label="Меньше" disabled={i.qty <= 1} onClick={() => cart.setQty(i.slug, i.label, i.qty - 1)} className="grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink disabled:text-ink/20">
              <Minus className="size-4" strokeWidth={1.4} />
            </button>
            <span className="w-6 text-center font-serif text-[18px] tabular-nums" aria-live="polite">
              {i.qty}
            </span>
            <button type="button" aria-label="Больше" disabled={i.qty >= cart.max} onClick={() => cart.setQty(i.slug, i.label, i.qty + 1)} className="grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink disabled:text-ink/20">
              <Plus className="size-4" strokeWidth={1.4} />
            </button>
          </div>
          <span className="text-right font-serif text-[1.15rem] tabular-nums">{lineMoney(i)}</span>
        </div>
      </div>
    </motion.li>
  );
}

/* ---------- шаг 2: оформление ---------- */
export function FormStep({ items, onDone }: { items: CartItem[]; onDone: () => void }) {
  const [f, setF] = useState<Form>(() => {
    try {
      const raw = window.localStorage.getItem(FORM_KEY);
      return raw ? { ...EMPTY_FORM, ...(JSON.parse(raw) as Partial<Form>), note: "" } : EMPTY_FORM;
    } catch {
      return EMPTY_FORM;
    }
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const set = (k: keyof Form) => (v: string) => {
    setF((p) => ({ ...p, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // кому отправить: кнопка, которой отправили форму (Enter — первая, основной менеджер)
    const chosen = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    const to = MANAGERS.find((m) => m === chosen) ?? MANAGERS[0];
    const err: typeof errors = {};
    if (f.name.trim().length < 2) err.name = "Как к вам обращаться?";
    const digits = f.phone.replace(/\D/g, "");
    if (digits.length < 9) err.phone = "Телефон нужен, чтобы менеджер связался с вами";
    if (f.address.trim().length < 4) err.address = "Куда доставить: район, улица, дом";
    setErrors(err);
    const bad = (Object.keys(err) as (keyof Form)[])[0];
    if (bad) {
      document.getElementById(`co-${bad}`)?.focus();
      return;
    }
    try {
      window.localStorage.setItem(FORM_KEY, JSON.stringify({ name: f.name, phone: f.phone, address: f.address }));
    } catch {
      /* не запомним — не страшно */
    }
    // номер заказа — в сообщении и в базе (админка → Заказы), по нему менеджер находит заказ
    const code = orderCode();
    const text = orderText(items, f, code);
    void submitOrder({
      code,
      name: f.name.trim(),
      phone: f.phone.trim(),
      address: f.address.trim(),
      comment: f.note.trim(),
      items: items.map((i) => {
        const a = BY_SLUG.get(i.slug);
        return { slug: i.slug, name: a ? `${a.brand} — ${a.name}` : (i.name ?? i.slug), label: orderLabel(i), qty: i.qty, price: i.price };
      }),
      total: totalOf(items),
    });
    navigator.clipboard?.writeText(text).catch(() => {});
    window.open(tgLink(to, text), "_blank", "noopener");
    window.sessionStorage.setItem("mdm-last-order", text);
    window.sessionStorage.setItem("mdm-last-manager", to);
    // чек с QR-кодом для обмена: принтер печатает его сразу, копия — в «Моих чеках»
    const receipt: ReceiptData = {
      c: code,
      d: new Date().toISOString(),
      a: f.address.trim(),
      i: items.map((i) => [i.slug, orderLabel(i), i.qty, i.price, ...(BY_SLUG.has(i.slug) ? [] : [i.name ?? i.slug])] as ReceiptData["i"][number]),
      t: totalOf(items),
      ...(usdTotalOf(items) ? { u: usdTotalOf(items) } : {}),
      ...(items.some((i) => i.ask) ? { q: 1 as const } : {}),
    };
    saveReceipt(receipt);
    receiptPopup.show(receipt);
    onDone();
  };

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7">
        <p className="text-[14px] leading-relaxed text-soft">
          Заказ уйдёт сообщением в Telegram одному из менеджеров — выберите внизу, кому отправить. Менеджер подтвердит наличие, доставку и оплату.
        </p>
        <Field id="co-name" label="Имя" error={errors.name}>
          {(p) => <input {...p} type="text" autoComplete="name" value={f.name} onChange={(e) => set("name")(e.target.value)} />}
        </Field>
        <Field id="co-phone" label="Телефон" error={errors.phone}>
          {(p) => <input {...p} type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone")(e.target.value)} />}
        </Field>
        <Field id="co-address" label="Адрес доставки по Ташкенту" error={errors.address}>
          {(p) => <input {...p} type="text" autoComplete="street-address" value={f.address} onChange={(e) => set("address")(e.target.value)} />}
        </Field>
        <Field id="co-note" label="Комментарий" hint="Необязательно: удобное время, ориентир">
          {(p) => <textarea {...p} rows={2} value={f.note} onChange={(e) => set("note")(e.target.value)} className={`${p.className} h-auto resize-none py-3`} />}
        </Field>
      </div>
      <div className="border-t border-gold/25 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-7">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-soft">К оплате</span>
          <span className="text-right font-serif text-[1.6rem] leading-none tabular-nums">{totalText(items)}</span>
        </div>
        <button
          type="submit"
          value={MANAGERS[0]}
          className="group relative mt-5 inline-flex h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-ink text-[11px] font-medium uppercase tracking-[0.28em] text-night transition-colors duration-500 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />
          <TgIcon />
          <span className="relative">
            Отправить <span className="text-[13px] normal-case tracking-[0.02em]">@{MANAGERS[0]}</span>
          </span>
        </button>
        <button
          type="submit"
          value={MANAGERS[1]}
          className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[11px] font-medium uppercase tracking-[0.28em] text-ink ring-1 ring-ink/15 transition-colors hover:ring-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <TgIcon />
          <span>
            Отправить <span className="text-[13px] normal-case tracking-[0.02em]">@{MANAGERS[1]}</span>
          </span>
        </button>
        <PrivacyNote kind="order" className="mt-3 text-center" />
      </div>
    </form>
  );
}

type FieldProps = { id: string; className: string; "aria-invalid"?: boolean; "aria-describedby"?: string };
function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: (p: FieldProps) => ReactNode }) {
  const desc = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-[11px] font-medium uppercase tracking-[0.22em] text-soft">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": desc,
        className: `mt-2 block h-12 w-full rounded-xl bg-night px-4 text-[16px] text-ink ring-1 outline-none transition-shadow placeholder:text-soft/60 focus:ring-2 ${
          error ? "ring-[#b4533a] focus:ring-[#b4533a]" : "ring-ink/12 focus:ring-gold"
        }`,
      })}
      {error ? (
        <p id={`${id}-err`} className="mt-1.5 text-[13px] text-[#a3452e]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ---------- шаг 3: готово ---------- */
export function DoneStep({ onAgain }: { onAgain: () => void }) {
  const [text] = useState(() => {
    try {
      return window.sessionStorage.getItem("mdm-last-order") ?? "";
    } catch {
      return "";
    }
  });
  const [to] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem("mdm-last-manager") ?? MANAGERS[0];
    } catch {
      return MANAGERS[0];
    }
  });
  const other = MANAGERS.find((m) => m !== to) ?? MANAGERS[1];
  const [copied, setCopied] = useState(false);
  const link = tgLink(to, text);
  return (
    <div className="flex flex-1 flex-col px-5 py-8 sm:px-7">
      <p className="font-serif text-[1.35rem] leading-snug">Осталось отправить сообщение в Telegram.</p>
      <p className="mt-3 text-[15px] leading-relaxed text-soft">
        Мы открыли чат менеджера <span className="text-ink">@{to}</span> с текстом заказа. Если поле сообщения пустое — текст уже скопирован, просто вставьте его и отправьте.
      </p>
      <pre className="no-scrollbar mt-6 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-night p-4 font-sans text-[13px] leading-relaxed text-ink/85 ring-1 ring-ink/10">{text}</pre>
      <div className="mt-6 flex flex-col gap-3">
        <a
          href={link}
          target="_blank"
          rel="noopener"
          className="inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-ink text-[11px] font-medium uppercase tracking-[0.28em] text-night transition-opacity hover:opacity-90"
        >
          <TgIcon />
          Открыть Telegram
        </a>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {});
          }}
          className="inline-flex h-12 items-center justify-center rounded-full text-[11px] font-medium uppercase tracking-[0.26em] text-ink ring-1 ring-ink/15 transition-colors hover:ring-gold/60"
          aria-live="polite"
        >
          {copied ? "Текст скопирован" : "Скопировать текст заказа"}
        </button>
        <a
          href={tgLink(other, text)}
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-11 items-center justify-center text-[13px] text-soft underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink"
        >
          Отправить другому менеджеру — @{other}
        </a>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink/10 pt-5">
        <button type="button" onClick={onAgain} className="min-h-11 text-[12px] text-soft underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink">
          Вернуться к корзине
        </button>
        <button
          type="button"
          onClick={() => {
            cart.clear();
            cartPanel.close();
          }}
          className="min-h-11 text-[12px] text-soft underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink"
        >
          Заказ отправлен — очистить корзину
        </button>
      </div>
    </div>
  );
}

export function TgIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="relative size-4" fill="currentColor">
      <path d="M21.5 4.3 18.4 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.6 13 2 11.6c-1-.3-1-1 .2-1.5L20.1 3.2c.8-.3 1.6.2 1.4 1.1Z" />
    </svg>
  );
}

export default CartDrawer;
