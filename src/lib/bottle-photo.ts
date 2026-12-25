"use client";

import { useEffect, useState } from "react";

/**
 * Что можно узнать о фото флакона в браузере: цвет ауры и где на снимке сам флакон.
 * Для окна аромата из каталога (perfume-shelf) и страницы аромата из админки (extra-aroma).
 */
const GOLD = "rgba(201,164,99,0.55)";

/** средний цвет флакона, насыщеннее и светлее — аура, а не грязь; null — непрозрачных точек нет */
function auraOf(img: HTMLImageElement): string | null {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 24;
  const x = cv.getContext("2d", { willReadFrequently: true });
  if (!x) return null;
  x.drawImage(img, 0, 0, 24, 24);
  const p = x.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 200) continue;
    const sat = Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
    const w = 1 + sat / 40; // цветное важнее серого стекла
    r += p[i] * w; g += p[i + 1] * w; b += p[i + 2] * w; n += w;
  }
  if (!n) return null;
  r /= n; g /= n; b /= n;
  const m = (r + g + b) / 3;
  const k = 2.1;
  const f = (v: number) => Math.round(Math.min(255, Math.max(0, m + (v - m) * k)) * 0.85 + 255 * 0.15);
  return `rgba(${f(r)},${f(g)},${f(b)},0.95)`;
}

/** цвет ауры по фото; пока не посчитан — золото */
export function useAura(src: string) {
  const [c, setC] = useState(GOLD);
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.src = src;
    img.onload = () => {
      const aura = alive && auraOf(img);
      if (aura) setC(aura);
    };
    return () => {
      alive = false;
    };
  }, [src]);
  return c;
}

/** флакон на снимке: доли от размера фото (без прозрачных и белых полей) и пропорция ширина/высота */
export type BottleBox = { x: number; y: number; w: number; h: number; ratio: number };

function boxOf(img: HTMLImageElement): BottleBox {
  const k = Math.min(1, 300 / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.max(1, Math.round(img.naturalWidth * k));
  const H = Math.max(1, Math.round(img.naturalHeight * k));
  const full = { x: 0, y: 0, w: 1, h: 1, ratio: W / H };
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d", { willReadFrequently: true });
  if (!c) return full;
  c.drawImage(img, 0, 0, W, H);
  const p = c.getImageData(0, 0, W, H).data;
  let l = W, t = H, r = -1, b = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (p[i + 3] < 40 || Math.min(p[i], p[i + 1], p[i + 2]) > 244) continue;
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
    }
  if (r - l < W * 0.05 || b - t < H * 0.05) return full;
  const w = r - l + 1;
  const h = b - t + 1;
  return { x: l / W, y: t / H, w: w / W, h: h / H, ratio: w / h };
}

/** фото из админки: цвет ауры и рамка флакона; box = null — ещё не посчитано */
export function useBottlePhoto(src?: string): { aura: string; box: BottleBox | null } {
  const [s, setS] = useState<{ src?: string; aura: string; box: BottleBox | null }>({ aura: GOLD, box: null });
  useEffect(() => {
    if (!src) return;
    let alive = true;
    const img = new Image();
    img.crossOrigin = "anonymous"; // фото лежит в Supabase — без этого точки не прочитать
    const whole = (ratio: number) => alive && setS({ src, aura: GOLD, box: { x: 0, y: 0, w: 1, h: 1, ratio } });
    img.onload = () => {
      if (!alive) return;
      try {
        setS({ src, aura: auraOf(img) ?? GOLD, box: boxOf(img) });
      } catch {
        whole(img.naturalWidth / img.naturalHeight);
      }
    };
    img.onerror = () => whole(2 / 3);
    img.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return s.src === src ? s : { aura: GOLD, box: null };
}
