"use client";

import { getAroma } from "@/data/aromas";
import { SITE } from "@/lib/site";

/**
 * Чек заказа. Хранится в самой ссылке (#…): QR-код на чеке открывает страницу /chek/,
 * где видно, что куплено, и можно попросить обмен. Копия — в браузере покупателя («Мои чеки»).
 * В админке (раздел «Чеки») сканер читает этот QR и находит заказ по номеру.
 */
export type ReceiptData = {
  /** номер чека и заказа, MDM-251211-4821 */
  c: string;
  /** дата ISO */
  d: string;
  /** адрес доставки */
  a: string;
  /** распивы: [slug, объём, штук, цена за штуку, название (для ароматов, добавленных в админке)] */
  i: [string, string, number, number, string?][];
  /** итог в сумах */
  t: number;
  /** флаконы под заказ: сумма в долларах */
  u?: number;
  /** есть позиции с ценой по запросу */
  q?: 1;
};

/** итог чека словами: «720 000 сум + 440 $», «+ по запросу» */
export function receiptTotal(r: ReceiptData) {
  const n = (x: number) => x.toLocaleString("ru-RU").replace(/ /g, "\u00a0");
  const parts = [r.t ? `${n(r.t)} сум` : "", r.u ? `${n(r.u)} $` : ""].filter(Boolean);
  if (r.q) parts.push(parts.length ? "по запросу" : "цена по запросу");
  return parts.join(" + ") || "0 сум";
}

const KEY = "mdm-receipts-v1";
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const toB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export const encodeReceipt = (r: ReceiptData) => toB64(JSON.stringify(r));

export function decodeReceipt(hash: string): ReceiptData | null {
  try {
    const r = JSON.parse(fromB64(hash.replace(/^#/, ""))) as ReceiptData;
    return r && typeof r.c === "string" && Array.isArray(r.i) ? r : null;
  } catch {
    return null;
  }
}

/** Ссылка в QR-коде: работает и на GitHub Pages, и на своём домене */
export function receiptUrl(r: ReceiptData) {
  const origin = typeof window === "undefined" ? SITE : window.location.origin;
  return `${origin}${BASE}/chek/#${encodeReceipt(r)}`;
}

export function saveReceipt(r: ReceiptData) {
  try {
    const list = loadReceipts().filter((x) => x.c !== r.c);
    localStorage.setItem(KEY, JSON.stringify([r, ...list].slice(0, 20)));
  } catch {
    /* хранилище недоступно — чек всё равно в QR */
  }
}

export function loadReceipts(): ReceiptData[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function receiptDate(iso: string) {
  return new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Строки чека: название аромата — из каталога сайта, у новых из админки — из самого чека */
export function receiptItems(r: ReceiptData) {
  return r.i.map(([slug, label, qty, price, name]) => {
    const a = getAroma(slug);
    return { name: a ? `${a.brand} ${a.name}` : (name ?? slug), variant: label, qty, price };
  });
}

/* ——— окно печати чека после заказа (OrderReceiptHost в макете сайта) ——— */
let shown: ReceiptData | null = null;
const subs = new Set<() => void>();
export const receiptPopup = {
  show(r: ReceiptData) {
    shown = r;
    subs.forEach((f) => f());
  },
  close() {
    shown = null;
    subs.forEach((f) => f());
  },
  get: () => shown,
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
