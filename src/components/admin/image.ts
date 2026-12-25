/**
 * Фото и видео из админки — перед загрузкой в базу.
 * Фото сжимаем в браузере (длинная сторона до max px): WebP, а где браузер его не умеет (Safari) — JPEG.
 * У фото с вырезанным фоном в Safari — PNG: в JPEG прозрачности нет, и прозрачный фон становится чёрным.
 * У видео берём первый кадр — обложка кружка истории и фон, пока видео грузится.
 */

/** длинная сторона PNG: он тяжелее WebP, поэтому меньше */
const PNG_MAX = 1000;

function hasAlpha(c: HTMLCanvasElement): boolean {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

function shrink(c: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const k = max / Math.max(c.width, c.height);
  if (k >= 1) return c;
  const s = document.createElement("canvas");
  s.width = Math.max(1, Math.round(c.width * k));
  s.height = Math.max(1, Math.round(c.height * k));
  const x = s.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(c, 0, 0, s.width, s.height);
  return s;
}

async function canvasFile(c: HTMLCanvasElement, name: string): Promise<File> {
  const blob = (type: string, from = c) => new Promise<Blob | null>((res) => from.toBlob(res, type, 0.86));
  const webp = await blob("image/webp");
  // браузер без WebP молча отдаёт PNG — тогда JPEG, он заметно легче; прозрачный фон — только PNG
  const b = webp?.type === "image/webp" ? webp : hasAlpha(c) ? await blob("image/png", shrink(c, PNG_MAX)) : await blob("image/jpeg");
  if (!b) throw new Error("image");
  const ext = b.type === "image/webp" ? "webp" : b.type === "image/png" ? "png" : "jpg";
  return new File([b], `${name}.${ext}`, { type: b.type });
}

/** сжать фото: длинная сторона до max px */
export async function compressImage(file: File, max = 1400): Promise<File> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return canvasFile(c, "photo");
}

/** первый кадр видео картинкой (длинная сторона до 900 px); не вышло — null, видео загрузится и без обложки */
export function videoPoster(file: File): Promise<File | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    const done = (f: File | null) => {
      URL.revokeObjectURL(url);
      resolve(f);
    };
    const timer = window.setTimeout(() => done(null), 8000);
    v.onloadeddata = () => {
      v.currentTime = Math.min(0.2, (v.duration || 1) / 2);
    };
    v.onseeked = () => {
      window.clearTimeout(timer);
      const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight, 1));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(v.videoWidth * k));
      c.height = Math.max(1, Math.round(v.videoHeight * k));
      try {
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        canvasFile(c, "poster").then(done, () => done(null));
      } catch {
        done(null);
      }
    };
    v.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
  });
}

/** длительность видео в секундах (0 — не удалось прочитать) */
export function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.src = url;
    const done = (d: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? d : 0);
    };
    v.onloadedmetadata = () => done(v.duration);
    v.onerror = () => done(0);
    window.setTimeout(() => done(0), 6000);
  });
}
