"use client";

import { createContext, useContext } from "react";

/**
 * Сотрудницы бутика: свой логин (почта) и пароль у каждой — аккаунты в Supabase → Authentication → Users.
 * Имя попадает в базу само (триггеры в supabase/mdm.sql) — подделать его из браузера нельзя.
 * Чтобы добавить сотрудницу: строка здесь + аккаунт в Supabase + запись в таблице admins (см. supabase/mdm.sql).
 */
export type Staff = {
  name: string;
  login: string;
  role: string;
  color: string;
  /** портрет в public/staff: ИМЯ.webp — без фона, ИМЯ-face.webp — квадрат для кружка */
  photo?: string;
};

export const staffPhoto = (s: Staff, face = false) => (s.photo ? `/staff/${s.photo}${face ? "-face" : ""}.webp` : undefined);

export const STAFF: Staff[] = [
  { name: "Королева", login: "koroleva@maisondemari.uz", role: "Администратор", color: "#c9a468", photo: "koroleva" },
  { name: "Мари", login: "mari@maisondemari.uz", role: "Менеджер", color: "#c9828f" },
  { name: "Арина", login: "arina@maisondemari.uz", role: "Менеджер", color: "#8fb8c9" },
];

export const staffByName = (name?: string | null) => STAFF.find((s) => s.name === name);
export const staffByLogin = (login: string) => STAFF.find((s) => s.login === login.trim().toLowerCase());

/**
 * Пока база Supabase не подключена — вход по выданным паролям с проверкой в браузере.
 * В коде только отпечаток SHA-256 строки «логин:пароль», самих паролей здесь нет.
 * С базой пароли проверяет Supabase (те же аккаунты создаются там), а эти отпечатки не используются.
 */
const OFFLINE: Record<string, string> = {
  "koroleva@maisondemari.uz": "e2828b099a88020d07564796084301930ad877554eaff5509bd1d6807d33a459",
  "mari@maisondemari.uz": "d1d57fac6ab5f23073b3317469352d119c6802070ba1d79da5772ac99bdeb9be",
  "arina@maisondemari.uz": "6f7017df625b20a8836ad195ec7824377ce5de905617cb6322d65e87513cf81a",
};

export async function checkOfflinePassword(login: string, password: string): Promise<boolean> {
  const key = login.trim().toLowerCase();
  const want = OFFLINE[key];
  if (!want || !globalThis.crypto?.subtle) return false;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${key}:${password}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") === want;
}

/** Кто сейчас работает в админке */
export const MeContext = createContext<string>("");
export const useMe = () => useContext(MeContext);

export function Avatar({ name, size = 20 }: { name: string; size?: number }) {
  const s = staffByName(name);
  // в мелких значках лицо не разглядеть, там остаётся буква
  if (s?.photo && size >= 28)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- маленький готовый файл
      <img src={staffPhoto(s, true)} alt="" width={size} height={size} className="a-face shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    );
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-bold text-[#1b120f]"
      style={{ width: size, height: size, fontSize: size * 0.48, background: s?.color ?? "var(--a-muted)" }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Маленький значок «кто сделал»: кружок с буквой + имя (+ что сделала) */
export function StaffBadge({ name, action, title }: { name?: string | null; action?: string; title?: string }) {
  if (!name) return null;
  return (
    <span
      title={title ?? (action ? `${action}: ${name}` : name)}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--a-line)] bg-[var(--a-raised)]/60 py-0.5 pl-0.5 pr-2 text-[0.7rem] font-medium text-[var(--a-text)]"
    >
      <Avatar name={name} size={16} />
      {action ? <span className="text-[var(--a-muted)]">{action}</span> : null}
      {name}
    </span>
  );
}
