/**
 * Фото и видео из админки — перед загрузкой в базу.
 * Фото сжимаем в браузере (длинная сторона до max px): WebP, а где браузер его не умеет (старый Safari) — JPEG.
 * У видео берём первый кадр — обложка кружка истории и фон, пока видео грузится.
 */

async function canvasFile(c: HTMLCanvasElement, name: string): Promise<File> {
  const blob = (type: string) => new Promise<Blob | null>((res) => c.toBlob(res, type, 0.86));
  const webp = await blob("image/webp");
  // браузер без WebP молча отдаёт PNG — тогда JPEG, он заметно легче
  const b = webp?.type === "image/webp" ? webp : await blob("image/jpeg");
  if (!b) throw new Error("image");
  const ext = b.type === "image/webp" ? "webp" : "jpg";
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
