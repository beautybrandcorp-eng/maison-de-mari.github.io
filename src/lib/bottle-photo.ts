"use client";

import { useEffect, useState } from "react";

/**
 * Фото флакона в браузере: цвет ауры и обработка фото из админки под вид каталога.
 * Сотрудница загружает обычное фото, а полки, карточки, страница аромата, корзина и истории показывают готовый вырез.
 */
const GOLD = "rgba(201,164,99,0.55)";

/** средний цвет флакона, насыщеннее и светлее — аура, а не грязь; null — непрозрачных точек нет */
function auraOf(img: CanvasImageSource): string | null {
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

/**
 * Обработанное фото. cut — фон убран: флакон стоит на полу сцены, с отражением;
 * cut = false — фон не белый и не прозрачный (снимок в интерьере и т. п.), фото показываем как есть.
 */
export type BottleCut = { url: string; cut: boolean; aura: string; shape?: BottleShape };

/** силуэт: ratio — ширина/высота; rows — [высота от пола, полуширина] в долях высоты флакона */
export type BottleShape = { ratio: number; rows: [number, number][] };

const MAX = 1000;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** меняет точки на месте; возвращает рамку флакона или null, если фон не вырезать */
function cutPixels(p: Uint8ClampedArray, W: number, H: number): [number, number, number, number] | null {
  const N = W * H;
  let clear = 0;
  for (let i = 0; i < N; i++) if (p[i * 4 + 3] < 40) clear++;
  // фон уже вырезан — снимаем только белый контур у края (до 2% размера), иначе белый фон целиком
  const limit = clear > N * 0.05 ? Math.round(Math.max(W, H) * 0.02) : Infinity;
  /** 0 — флакон; иначе расстояние от прозрачного или края снимка + 1 */
  const gone = new Int32Array(N);
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  const isClear = (i: number) => p[i * 4 + 3] < 40;
  const isWhite = (i: number) => {
    const o = i * 4;
    const lo = Math.min(p[o], p[o + 1], p[o + 2]);
    return lo >= 240 && Math.max(p[o], p[o + 1], p[o + 2]) - lo <= 14;
  };
  const seed = (i: number) => {
    if (!gone[i] && (isClear(i) || isWhite(i))) {
      gone[i] = 1;
      queue[tail++] = i;
    }
  };
  let edge = 0;
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  edge = tail;
  if (edge < (W + H) * 2 * 0.5) return null;
  for (let i = 0; i < N; i++) if (!gone[i] && isClear(i)) { gone[i] = 1; queue[tail++] = i; }
  while (head < tail) {
    const i = queue[head++];
    if (gone[i] > limit) continue;
    const x = i % W;
    const go = (j: number) => {
      if (!gone[j] && isWhite(j)) {
        gone[j] = gone[i] + 1;
        queue[tail++] = j;
      }
    };
    if (x > 0) go(i - 1);
    if (x < W - 1) go(i + 1);
    if (i >= W) go(i - W);
    if (i < N - W) go(i + W);
  }
  let l = W, t = H, r = -1, b = -1;
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    if (gone[i]) {
      p[o + 3] = 0;
      continue;
    }
    const x = i % W, y = (i - x) / W;
    // у самого края в цвет подмешан белый фон — убираем его полностью; внутри светлое стекло просвечивает наполовину
    let rim = false;
    for (let dy = -2; dy <= 2 && !rim; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && X < W && Y >= 0 && Y < H && gone[Y * W + X]) { rim = true; break; }
      }
    const m = Math.min(p[o], p[o + 1], p[o + 2]) / 255;
    const pure = 1 - m;
    const a = rim ? Math.max(pure, 0.02) : 1 - smooth(0.78, 0.97, m) * (1 - Math.max(pure, 0.5));
    if (a < 1) for (let c = 0; c < 3; c++) p[o + c] = (p[o + c] - 255 * (1 - a)) / a;
    p[o + 3] *= a;
    if (p[o + 3] > 40) {
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
    }
  }
  return r - l < W * 0.05 || b - t < H * 0.05 ? null : [l, t, r - l + 1, b - t + 1];
}

function shapeOf(p: Uint8ClampedArray, W: number, [l, t, w, h]: [number, number, number, number]): BottleShape {
  const N = 80;
  const half = new Array<number>(N).fill(0);
  for (let y = 0; y < h; y++) {
    const k = Math.floor((y / h) * N);
    for (let x = 0; x < w; x++) if (p[((t + y) * W + l + x) * 4 + 3] > 40) half[k] = Math.max(half[k], Math.abs(x + 0.5 - w / 2));
  }
  return { ratio: w / h, rows: half.map((v, k) => [1 - k / N, v / h]) };
}

/** арка, в которой стоит флакон: рамка под него (maxW × maxH), полудуга rx × ry и высота её основания над полом */
export type Arch = { maxW: number; maxH: number; rx: number; ry: number; base: number };

/** во сколько раз уменьшить флакон, вписанный в рамку, чтобы он целиком — с широкой крышкой — стоял внутри арки с небольшим зазором */
export function archScale({ ratio, rows }: BottleShape, { maxW, maxH, rx, ry, base }: Arch): number {
  const full = Math.min(maxH, maxW / ratio);
  const GAP = 0.94;
  const fits = (h: number) => rows.every(([up, half]) => Math.hypot((half * h) / rx, Math.max(0, up * h - base) / ry) <= GAP);
  let s = 1;
  while (s > 0.4 && !fits(full * s)) s -= 0.005;
  return s;
}

/** то же для арки, размер которой зависит от экрана: ref — на саму арку, geo — её геометрия по ширине и высоте */
export function useArchScale(shape: BottleShape | undefined, geo?: (w: number, h: number) => Arch) {
  const [el, ref] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!el || !shape || !geo) return;
    const ro = new ResizeObserver(() => el.clientWidth && setScale(archScale(shape, geo(el.clientWidth, el.clientHeight))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, shape, geo]);
  return [ref, shape && geo ? scale : 1] as const;
}

async function prepare(src: string): Promise<BottleCut> {
  const raw: BottleCut = { url: src, cut: false, aura: GOLD };
  try {
    const img = new Image();
    img.crossOrigin = "anonymous"; // фото лежит в Supabase — без этого точки не прочитать
    img.src = src;
    await img.decode();
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.naturalWidth * k));
    cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    const c = cv.getContext("2d", { willReadFrequently: true })!;
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, 0, cv.width, cv.height);
    raw.aura = auraOf(img) ?? GOLD;
    const d = c.getImageData(0, 0, cv.width, cv.height);
    const box = cutPixels(d.data, cv.width, cv.height);
    if (!box) return raw;
    const shape = shapeOf(d.data, cv.width, box);
    const out = document.createElement("canvas");
    out.width = box[2];
    out.height = box[3];
    out.getContext("2d")!.putImageData(d, -box[0], -box[1]);
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
    return blob ? { url: URL.createObjectURL(blob), cut: true, aura: raw.aura, shape } : raw;
  } catch {
    return raw; // не вышло — фото как загрузили
  }
}

/** одно фото обрабатываем один раз за визит, по очереди — чтобы страница не подвисала */
const cache = new Map<string, Promise<BottleCut>>();
let last: Promise<unknown> = Promise.resolve();
function bottleCut(src: string) {
  let r = cache.get(src);
  if (!r) {
    r = last.then(() => prepare(src));
    last = r;
    cache.set(src, r);
  }
  return r;
}

/** готовое фото флакона из админки; null — ещё обрабатывается */
export function useBottleCut(src?: string): BottleCut | null {
  const [s, setS] = useState<{ src: string; cut: BottleCut } | null>(null);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    void bottleCut(src).then((cut) => alive && setS({ src, cut }));
    return () => {
      alive = false;
    };
  }, [src]);
  return s && s.src === src ? s.cut : null;
}
