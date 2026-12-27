"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { cart, countOf, totalText, useCart } from "@/lib/cart";
import { DoneStep, FormStep, Row, plural } from "./cart-drawer";

/**
 * Корзина отдельной страницей (/korzina) — открывается сумкой в шапке.
 * Слева — список распивов (фото, объём, количество, удалить), справа — сумма заказа и оформление:
 * та же форма, что в панели корзины, заказ уходит сообщением в Telegram. Ниже — доставка и оплата.
 */
const EASE = [0.22, 1, 0.36, 1] as const;
const noop = () => () => {};

export function CartView() {
  const reduce = useReducedMotion();
  const items = useCart();
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [step, setStep] = useState<"list" | "form" | "done">("list");
  const n = countOf(items);

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.32em] text-soft">{client && n ? `${n} ${plural(n, "позиция", "позиции", "позиций")}` : "Распив 5 и 10 мл"}</p>
        <h1 className="mt-4 font-serif text-[clamp(2.4rem,5vw,3.8rem)] font-light leading-[1.05] text-ink">Корзина</h1>
      </header>

      {!client ? null : !items.length && step !== "done" ? (
        <Empty />
      ) : (
        <div className="mt-12 grid items-start gap-5 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-6">
          {/* список */}
          <section aria-label="Товары в корзине" className="overflow-hidden rounded-3xl bg-card/90 shadow-[0_30px_60px_-45px_rgba(70,45,20,0.5)] ring-1 ring-ink/[0.07] backdrop-blur-sm">
            <div className="flex items-center justify-between gap-4 border-b border-gold/20 px-5 py-4 sm:px-7">
              <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-soft">Ваш заказ</span>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    cart.clear();
                    setStep("list");
                  }}
                  className="-mr-2 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[12px] text-soft transition-colors hover:text-ink"
                >
                  <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7h16M9 7V5h6v2M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                  </svg>
                  Очистить
                </button>
              )}
            </div>
            {items.length ? (
              <ul className="px-5 sm:px-7">
                <AnimatePresence initial={false}>
                  {items.map((i) => (
                    <Row key={`${i.slug}|${i.label}`} item={i} />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <p className="px-7 py-10 text-[15px] text-soft">Корзина очищена — заказ уже ушёл в Telegram.</p>
            )}
          </section>

          {/* сумма и оформление */}
          <div className="space-y-5 lg:sticky lg:top-28">
            <section aria-label="Сумма заказа" className="overflow-hidden rounded-3xl bg-card/95 shadow-[0_30px_60px_-45px_rgba(70,45,20,0.5)] ring-1 ring-ink/[0.07]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className="flex flex-col"
                >
                  {step === "list" && <Summary onCheckout={() => setStep("form")} />}
                  {step === "form" && (
                    <>
                      <div className="flex items-center justify-between gap-3 border-b border-gold/20 px-5 py-4 sm:px-7">
                        <h2 className="font-serif text-[1.35rem] leading-none">Оформление</h2>
                        <button type="button" onClick={() => setStep("list")} className="-mr-2 min-h-11 rounded-full px-3 text-[12px] text-soft transition-colors hover:text-ink">
                          Назад
                        </button>
                      </div>
                      <FormStep items={items} onDone={() => setStep("done")} />
                    </>
                  )}
                  {step === "done" && <DoneStep onAgain={() => setStep("list")} />}
                </motion.div>
              </AnimatePresence>
            </section>

            <details className="group rounded-3xl bg-card/90 ring-1 ring-ink/[0.07] [&_summary::-webkit-details-marker]:hidden" open>
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 sm:px-7">
                <svg aria-hidden viewBox="0 0 24 24" className="size-5 text-gold" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
                  <circle cx="7" cy="17.5" r="1.6" />
                  <circle cx="17" cy="17.5" r="1.6" />
                </svg>
                <span className="flex-1 text-[14px]">Доставка и оплата</span>
                <svg aria-hidden viewBox="0 0 24 24" className="size-4 text-soft transition-transform duration-300 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <div className="space-y-2.5 px-5 pb-6 text-[14px] leading-relaxed text-soft sm:px-7">
                <p>Доставляем по Ташкенту. Стоимость и время менеджер назовёт, когда подтвердит заказ.</p>
                <p>Заказ придёт нам в Telegram — менеджер подтвердит наличие, доставку и оплату.</p>
                <p>Полные флаконы в наличии.</p>
              </div>
            </details>
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({ onCheckout }: { onCheckout: () => void }) {
  const items = useCart();
  const n = countOf(items);
  return (
    <div className="px-5 py-6 sm:px-7">
      <dl className="space-y-3 text-[14px]">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-soft">
            {n} {plural(n, "позиция", "позиции", "позиций")}
          </dt>
          <dd className="text-right tabular-nums">{totalText(items)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-soft">Доставка</dt>
          <dd className="text-right text-soft">уточнит менеджер</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-ink/10 pt-4">
          <dt className="text-[11px] font-medium uppercase tracking-[0.26em] text-ink">Итого</dt>
          <dd className="text-right font-serif text-[1.9rem] leading-none tabular-nums">{totalText(items)}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onCheckout}
        disabled={!items.length}
        className="group relative mt-6 h-[52px] w-full overflow-hidden rounded-full bg-ink text-[11px] font-medium uppercase tracking-[0.28em] text-night transition-colors duration-500 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-40"
      >
        <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />
        <span className="relative">Оформить заказ</span>
      </button>
      <Link href="/aromaty/" className="mt-4 flex min-h-11 items-center justify-center text-[12px] text-soft underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink">
        Продолжить выбор
      </Link>
    </div>
  );
}

function Empty() {
  return (
    <div className="mx-auto mt-14 flex max-w-[30rem] flex-col items-center text-center">
      <span className="grid size-20 place-items-center rounded-full bg-card/80 text-gold ring-1 ring-gold/30">
        <svg aria-hidden viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8h12l-1 12H7L6 8Z" />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </svg>
      </span>
      <p className="mt-6 font-serif text-[1.6rem] leading-snug">Корзина пока пуста</p>
      <p className="mt-3 text-[15px] leading-relaxed text-soft">Распив 5 и 10 мл — чтобы познакомиться с ароматом, прежде чем брать флакон.</p>
      <Link
        href="/aromaty/"
        className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-8 text-[11px] font-medium uppercase tracking-[0.26em] text-night transition-opacity hover:opacity-90"
      >
        Выбрать аромат
      </Link>
    </div>
  );
}
