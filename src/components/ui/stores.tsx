"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
import { CHANNEL_TG, PHONE, PHONE_TEL, STORES, WHATSAPP } from "@/lib/contacts";
import { SectionHead } from "./section-head";

/**
 * «Магазины в Ташкенте»: две карточки с адресом (золотая монета с меткой квартала, «Открыто» прямо сейчас,
 * «На карте» — Яндекс Карты, «Маршрут» — Google Карты), часы работы каждого магазина по дням с отметкой «сегодня»,
 * сколько осталось до закрытия или открытия, кнопка «Позвонить» и мессенджеры.
 * Время считаем по Ташкенту (UTC+5) в браузере и обновляем раз в 30 секунд; в готовой странице (до загрузки скриптов)
 * — просто часы работы без «открыто/закрыто».
 */
const EASE = [0.22, 1, 0.36, 1] as const;
const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dur = (m: number) => {
  const h = Math.floor(m / 60);
  return h ? `${h} ч${m % 60 ? ` ${m % 60} мин` : ""}` : `${m % 60} мин`;
};
const query = (a: string) => encodeURIComponent(`Ташкент, ${a}`);
const mapUrl = (a: string) => `https://yandex.uz/maps/10335/tashkent/?text=${query(a)}`;
const routeUrl = (a: string) => `https://www.google.com/maps/dir/?api=1&destination=${query(a)}`;

/* часы: номер получасового отрезка — меняется раз в 30 секунд, этого хватает для «до закрытия N мин» */
const STEP = 30_000;
const subs = new Set<() => void>();
let timer = 0;
function subscribe(f: () => void) {
  subs.add(f);
  if (!timer) timer = window.setInterval(() => subs.forEach((s) => s()), STEP);
  return () => {
    subs.delete(f);
    if (!subs.size) {
      window.clearInterval(timer);
      timer = 0;
    }
  };
}
const tick = () => Math.floor(Date.now() / STEP);
const noTick = () => -1;

type Store = (typeof STORES)[number];
type Status = { open: boolean; day: number; text: string; count: string; part: number };
function statusAt(now: number, [o, c]: Store["hours"]): Status {
  const t = new Date(now + 5 * 3600_000);
  const day = (t.getUTCDay() + 6) % 7;
  const min = t.getUTCHours() * 60 + t.getUTCMinutes();
  if (min >= o && min < c) return { open: true, day, text: `Открыто · ${hm(o)}–${hm(c)}`, count: `До закрытия ${dur(c - min)}`, part: (min - o) / (c - o) };
  if (min < o) return { open: false, day, text: `Закрыто · откроется в ${hm(o)}`, count: `До открытия ${dur(o - min)}`, part: 0 };
  return { open: false, day, text: `Закрыто · откроется завтра в ${hm(o)}`, count: `До открытия ${dur(24 * 60 - min + o)}`, part: 0 };
}

/** который час (мс); null — до загрузки скриптов */
function useNow(): number | null {
  const n = useSyncExternalStore(subscribe, tick, noTick);
  return n < 0 ? null : n * STEP;
}

export function Stores() {
  const reduce = useReducedMotion();
  const now = useNow();
  const rise = (i: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 22 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.8, ease: EASE, delay: i * 0.08 },
  });

  return (
    <section aria-labelledby="stores-title" className="mx-auto max-w-[1040px] px-5 py-20 sm:px-8 sm:py-24">
      <SectionHead id="stores-title" eyebrow="Приходите в гости" title="Магазины в Ташкенте" />
      <p className="mx-auto mt-5 max-w-[32rem] text-center text-[16px] leading-relaxed text-soft">Можно прийти, посмотреть и забрать заказ.</p>

      <ul className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5">
        {STORES.map((s, i) => (
          <motion.li key={s.badge} {...rise(i)} className={`group ${CARD} p-5 sm:p-6`}>
            <div className="flex items-center gap-4">
              <Coin label={s.badge} />
              <div className="min-w-0">
                <p className="font-serif text-[19px] leading-snug text-ink sm:text-[21px]">
                  {s.badge}, {s.address}
                </p>
                <StatusLine st={now === null ? null : statusAt(now, s.hours)} hours={s.hours} />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <a href={mapUrl(s.address)} target="_blank" rel="noopener" className={`${PILL} bg-card/80 text-ink ring-1 ring-ink/15 hover:text-gold hover:ring-gold/60`}>
                <Svg d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
                На карте
              </a>
              <a href={routeUrl(s.address)} target="_blank" rel="noopener" className={`${PILL} bg-ink text-night hover:bg-[#3a2f26] dark:hover:bg-[#d8cfc2]`}>
                <Svg d="M7 17 17 7M9 7h8v8" />
                Маршрут
              </a>
            </div>
          </motion.li>
        ))}
      </ul>

      <motion.div {...rise(2)} className={`mt-4 ${CARD} p-5 sm:mt-5 sm:p-6`}>
        <h3 className="font-serif text-[22px] leading-none text-ink sm:text-[24px]">Часы работы</h3>
        {STORES.map((s, i) => (
          <StoreHours key={s.badge} store={s} st={now === null ? null : statusAt(now, s.hours)} className={i ? "mt-7" : "mt-5"} />
        ))}
      </motion.div>

      <motion.div {...rise(3)} className="mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
        <a href={PHONE_TEL} className={`${PILL} h-[52px] w-full bg-ink px-7 text-night hover:bg-[#3a2f26] dark:hover:bg-[#d8cfc2] sm:w-auto`}>
          <Svg d="M5 4h3.5l1.5 4.5-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4.5 1.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z" />
          Позвонить: {PHONE}
        </a>
        <Social href={CHANNEL_TG} label="Telegram-канал бутика">
          <path d="M21 4 3 11.2l5.6 2L18 7.5l-7.4 7.2.1 5.3 3-3.6 4.4 3.3L21 4Z" />
        </Social>
        <Social href={WHATSAPP} label="Написать в WhatsApp">
          <path d="M4 20l1.2-3.9A8.2 8.2 0 1 1 8 18.8L4 20Z" />
          <path d="M9.2 8.6c.2-.4.5-.4.7-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .4-.1.6l-.4.5c.5 1 1.3 1.8 2.3 2.3l.5-.4c.2-.1.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.5c0 .2 0 .5-.4.7-.5.3-1.2.4-1.8.2a7.6 7.6 0 0 1-4.7-4.7c-.2-.6-.1-1.3.2-1.8Z" />
        </Social>
      </motion.div>
    </section>
  );
}

const CARD =
  "relative overflow-hidden rounded-[28px] bg-card/80 bg-[radial-gradient(120%_90%_at_0%_0%,rgb(233_207_143/0.16),transparent_60%)] ring-1 ring-gold/25 shadow-[0_22px_44px_-30px_rgb(80_55_20/0.5)] backdrop-blur-sm";
const PILL =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-[11px] font-medium uppercase tracking-[0.2em] transition-[color,background-color,box-shadow] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:tracking-[0.24em]";
const CHIP = "inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-ink";

/** часы одного магазина по дням с отметкой «сегодня» и сколько осталось до закрытия или открытия */
function StoreHours({ store, st, className }: { store: Store; st: Status | null; className: string }) {
  const [o, c] = store.hours;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-serif text-[18px] leading-none text-ink sm:text-[20px]">{store.badge}</h4>
        {st ? (
          <div className="flex flex-wrap gap-2">
            <span className={`${CHIP} ${st.open ? "bg-[#3d8450]/10" : "bg-[#b0485e]/10"}`}>
              <Dot open={st.open} />
              {st.text}
            </span>
            <span className={`${CHIP} bg-card ring-1 ring-ink/10`}>
              <Ring part={st.part} open={st.open} />
              {st.count}
            </span>
          </div>
        ) : null}
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {DAYS.map((d, i) => {
          const today = st?.day === i;
          return (
            <li
              key={d}
              aria-current={today ? "date" : undefined}
              style={{ background: `color-mix(in srgb, var(--color-gold) ${i === 6 ? 30 : 7 + i * 3.5}%, var(--color-card))` }}
              className={`relative rounded-2xl px-0.5 pb-3 pt-3 text-center transition-transform duration-500 sm:px-1 ${
                today ? "-translate-y-1 ring-2 ring-gold shadow-[0_12px_26px_-14px_rgb(138_103_47/0.7)]" : ""
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{d}</p>
              <p className="mt-1.5 text-[11px] leading-[1.35] tabular-nums text-ink/80 sm:text-[13px]">
                {hm(o)}
                <br />
                {hm(c)}
              </p>
              {today ? (
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
                  {/* на телефоне плитка узкая — вместо слова золотая точка */}
                  <span aria-hidden className="mx-auto block size-1.5 rounded-full bg-gold sm:hidden" />
                  <span className="sr-only sm:not-sr-only">сегодня</span>
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** золотая монета с меткой квартала; по ней изредка пробегает блик, как по главной кнопке */
function Coin({ label }: { label: string }) {
  return (
    <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_32%_26%,#fff6dc_0%,#ecd093_28%,#c49a4c_62%,#8a6427_100%)] shadow-[inset_0_-3px_6px_rgb(90_60_20/0.35),inset_0_2px_4px_rgb(255_255_255/0.6),0_6px_14px_-6px_rgb(120_85_30/0.6)] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-[8deg] sm:size-16">
      <span aria-hidden className="absolute inset-[3px] rounded-full ring-1 ring-[#fff3d2]/50" />
      <span aria-hidden className="mdm-sheen pointer-events-none absolute inset-0" />
      <span className="relative font-serif text-[19px] text-[#3b2a12] [text-shadow:0_1px_0_rgb(255_240_200/0.6)] sm:text-[21px]">{label}</span>
    </span>
  );
}

function Dot({ open }: { open: boolean }) {
  return (
    <span aria-hidden className="relative flex size-2">
      {open ? <span className="absolute inset-0 rounded-full bg-[#3d8450] opacity-60 motion-safe:animate-ping" /> : null}
      <span className={`relative size-2 rounded-full ${open ? "bg-[#3d8450]" : "bg-[#b0485e]"}`} />
    </span>
  );
}

function StatusLine({ st, hours: [o, c] }: { st: Status | null; hours: Store["hours"] }) {
  if (!st) return <p className="mt-1.5 text-[13px] text-soft">Ежедневно {hm(o)}–{hm(c)}</p>;
  return (
    <p className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-ink/85">
      <Dot open={st.open} />
      {st.text}
    </p>
  );
}

/** кольцо: сколько рабочего дня уже прошло */
function Ring({ part, open }: { part: number; open: boolean }) {
  const c = 2 * Math.PI * 7;
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="size-[18px] -rotate-90">
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.2" />
      {open ? <circle cx="9" cy="9" r="7" fill="none" stroke="var(--color-gold)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * part} /> : null}
    </svg>
  );
}

function Social({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      aria-label={label}
      title={label}
      className="grid size-[52px] place-items-center rounded-full bg-card/80 text-ink ring-1 ring-ink/15 transition-[color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:text-gold hover:ring-gold/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </a>
  );
}

function Svg({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
