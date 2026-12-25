"use client";

import { useArchScale, useBottleCut } from "@/lib/bottle-photo";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { ago, firstUnseen, markSeen, seenNow, slideKey, type Slide, type Story } from "@/lib/stories";

/**
 * Просмотр историй на весь экран — как в Instagram:
 * полоски сверху, слайд сам сменяется (фото 6 с, текст 7 с, видео — сколько длится);
 * нажатие справа — дальше, слева — назад; удержание — пауза; свайп вбок — другая история, вниз — закрыть.
 * Клавиши: ← →, пробел — пауза, Esc — закрыть. На компьютере история — карточка 9:16 по центру со стрелками по бокам.
 * «Пост» аромата (Новинки) — свой макет: флакон целиком и чётко в золотой арке, свечение цвета флакона, подписи шрифтами сайта.
 * Окно — настоящий <dialog>: фокус внутри, страница за ним недоступна.
 */
const IMG_MS = 6000;
const TEXT_MS = 7000;
const EASE = [0.22, 1, 0.36, 1] as const;

/** preview — просмотр в админке: просмотренным не отмечаем, кнопка-ссылка не уводит со страницы */
export function StoryViewer({ stories, start, onClose, preview = false }: { stories: Story[]; start: number; onClose: () => void; preview?: boolean }) {
  const reduce = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const [si, setSi] = useState(start);
  const [sl, setSl] = useState(() => firstUnseen(stories[start], seenNow()));
  const [dir, setDir] = useState(1);
  const [ready, setReady] = useState(false);
  const [hold, setHold] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [muted, setMuted] = useState(true);
  const [closing, setClosing] = useState(false);
  const progress = useMotionValue(0);
  // во время перехода между историями на экране две карточки: ссылки на видео и карточку берём только у новой
  const video = useRef<HTMLVideoElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const setVideo = useCallback((el: HTMLVideoElement | null) => {
    if (el) video.current = el;
  }, []);
  const setCard = useCallback((el: HTMLDivElement | null) => {
    if (el) card.current = el;
  }, []);
  const holdTimer = useRef(0);
  const dragged = useRef(false);

  const story = stories[si];
  const slide: Slide | undefined = story?.slides[sl];
  // текстовый слайд готов сразу, фото и видео — когда загрузились
  const shown = ready || slide?.kind === "text";
  const running = shown && !hold && !userPaused && !dragging && !hidden && !closing;

  // открыть окно, запретить прокрутку страницы под ним
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    const vis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      root.style.overflow = was;
      document.removeEventListener("visibilitychange", vis);
      if (d?.open) d.close();
    };
  }, []);

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(onClose, reduce ? 0 : 200);
  }, [closing, onClose, reduce]);

  const goStory = useCallback(
    (n: number, d: number) => {
      if (n < 0 || n >= stories.length) return close();
      setDir(d);
      setSi(n);
      setSl(d > 0 ? firstUnseen(stories[n], seenNow()) : 0);
      setReady(false);
      progress.set(0);
    },
    [stories, close, progress],
  );
  const next = useCallback(() => {
    if (!story) return;
    if (sl < story.slides.length - 1) {
      setSl(sl + 1);
      setReady(false);
      progress.set(0);
    } else goStory(si + 1, 1);
  }, [story, sl, si, goStory, progress]);
  const prev = useCallback(() => {
    if (sl > 0) {
      setSl(sl - 1);
      setReady(false);
      progress.set(0);
    } else if (si > 0) goStory(si - 1, -1);
    else progress.set(0);
  }, [sl, si, goStory, progress]);

  // показанный слайд запоминаем — кружок станет серым, когда просмотрены все
  useEffect(() => {
    if (shown && story && !preview) markSeen(slideKey(story, sl));
  }, [shown, story, sl, preview]);

  // следующий слайд грузим заранее
  useEffect(() => {
    const n = story?.slides[sl + 1] ?? stories[si + 1]?.slides[0];
    if ((n?.kind === "img" || n?.kind === "product") && n.src) new Image().src = n.src;
  }, [story, stories, si, sl]);

  // время слайда: фото и текст — по таймеру, видео — по самому видео
  useEffect(() => {
    if (!running || !slide) return;
    if (slide.kind === "video") {
      const v = video.current;
      if (!v) return;
      void v.play().catch(() => {});
      let raf = 0;
      const tick = () => {
        if (v.duration) progress.set(v.currentTime / v.duration);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(raf);
        v.pause();
      };
    }
    const total = slide.kind === "text" ? TEXT_MS : IMG_MS;
    let last = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = progress.get() + (t - last) / total;
      last = t;
      if (p >= 1) {
        progress.set(1);
        next();
        return;
      }
      progress.set(p);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, slide, next, progress]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") next();
    else if (e.key === "ArrowLeft") prev();
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) {
      e.preventDefault();
      setUserPaused((p) => !p);
    } else return;
  };

  // нажатие: короткое — листать (слева назад, справа вперёд), удержание — пауза
  const tapStart = () => {
    dragged.current = false;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHold(true), 200);
  };
  const tap = (_: PointerEvent | MouseEvent | TouchEvent, info: { point: { x: number } }) => {
    window.clearTimeout(holdTimer.current);
    if (hold) return setHold(false);
    if (dragged.current) return;
    const r = card.current?.getBoundingClientRect();
    if (!r) return;
    if (info.point.x - window.scrollX < r.left + r.width * 0.3) prev();
    else next();
  };
  const tapCancel = () => {
    window.clearTimeout(holdTimer.current);
    setHold(false);
  };
  const dragEnd = (_: unknown, info: PanInfo) => {
    setDragging(false);
    const { offset, velocity } = info;
    if (offset.y > 110 || velocity.y > 700) close();
    else if (offset.x < -70 || velocity.x < -600) goStory(si + 1, 1);
    else if (offset.x > 70 || velocity.x > 600) goStory(si - 1, -1);
  };

  const dy = useMotionValue(0);
  const shrink = useTransform(dy, [0, 320], [1, 0.86]);
  const stop = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };
  const external = (h: string) => /^https?:\/\//.test(h);

  if (!story || !slide) return null;
  // «пост» аромата — светлый (как сайт): шапка, полоски и кнопка тёмные, затемнений сверху и снизу нет
  const light = slide.kind === "product";
  const variants = {
    enter: (d: number) => ({ x: reduce ? 0 : d > 0 ? "100%" : "-100%", opacity: reduce ? 0 : 0.5, scale: reduce ? 1 : 0.94 }),
    center: { x: 0, opacity: 1, scale: 1 },
    exit: (d: number) => ({ x: reduce ? 0 : d > 0 ? "-30%" : "30%", opacity: 0, scale: reduce ? 1 : 0.94 }),
  };

  return (
    <dialog
      ref={dialog}
      aria-label={`История «${story.title}»`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={onKey}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-white outline-none backdrop:bg-black/90"
    >
      <motion.div
        initial={{ opacity: 0, scale: reduce ? 1 : 0.96 }}
        animate={{ opacity: closing ? 0 : 1, scale: closing && !reduce ? 0.96 : 1 }}
        transition={{ duration: closing ? 0.2 : 0.32, ease: EASE }}
        className="relative size-full"
      >
        {/* фон за карточкой на компьютере — размытая обложка */}
        {story.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- фон из админки
          <img aria-hidden src={story.cover} alt="" className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-30 blur-3xl" />
        ) : null}

        {/* стрелки между историями — на компьютере */}
        <Arrow side="left" disabled={si === 0 && sl === 0} onClick={prev} />
        <Arrow side="right" onClick={next} />

        <AnimatePresence initial={false} custom={dir}>
          <motion.div
            key={story.id}
            custom={dir}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: reduce ? 0 : 0.42, ease: EASE }}
            className="absolute inset-0 flex items-center justify-center md:py-[4vh]"
          >
            <motion.div
              ref={setCard}
              drag
              dragDirectionLock
              dragSnapToOrigin
              dragElastic={0.5}
              style={{ y: dy, scale: shrink }}
              onDragStart={() => {
                dragged.current = true;
                window.clearTimeout(holdTimer.current);
                setHold(false);
                setDragging(true);
              }}
              onDragEnd={dragEnd}
              onTapStart={tapStart}
              onTap={tap}
              onTapCancel={tapCancel}
              className="relative h-full w-full touch-none select-none overflow-hidden bg-[#15110d] md:aspect-[9/16] md:h-[min(92vh,880px)] md:w-auto md:rounded-[22px] md:shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)]"
            >
              <SlideView key={`${story.id}-${sl}`} slide={slide} muted={muted} videoRef={setVideo} onReady={() => setReady(true)} onEnded={next} />

              {/* затемнение сверху и снизу, чтобы читались полоски и подписи */}
              {light ? null : (
                <>
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/55 to-transparent" />
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                </>
              )}

              {/* полоски слайдов и шапка */}
              <div className="absolute inset-x-0 top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <div className="flex gap-1" aria-hidden>
                  {story.slides.map((_, i) => (
                    <span key={i} className={`h-[3px] flex-1 overflow-hidden rounded-full ${light ? "bg-[#1f1914]/15" : "bg-white/35"}`}>
                      <motion.span className={`block h-full origin-left rounded-full ${light ? "bg-[#1f1914]" : "bg-white"}`} style={{ scaleX: i === sl ? progress : i < sl ? 1 : 0 }} />
                    </span>
                  ))}
                </div>
                <div className={`mt-3 flex items-center gap-2.5 ${light ? "text-[#1f1914]" : ""}`}>
                  <Avatar story={story} />
                  <p className="min-w-0 truncate text-[14px] font-semibold">
                    {story.title}
                    {story.at ? <span className={`ml-2 font-normal ${light ? "text-[#1f1914]/60" : "text-white/70"}`}>{ago(story.at)}</span> : null}
                  </p>
                  <span className="sr-only" aria-live="polite">
                    Слайд {sl + 1} из {story.slides.length}
                  </span>
                  <div className="ml-auto flex items-center">
                    {slide.kind === "video" ? (
                      <IconButton {...stop} light={light} label={muted ? "Включить звук" : "Выключить звук"} onClick={() => setMuted((m) => !m)}>
                        {muted ? <path d="M11 5 6 9H3v6h3l5 4V5ZM22 9l-6 6M16 9l6 6" /> : <path d="M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
                      </IconButton>
                    ) : null}
                    <IconButton {...stop} light={light} label={userPaused ? "Продолжить" : "Пауза"} onClick={() => setUserPaused((p) => !p)}>
                      {userPaused ? <path d="M7 5v14l12-7L7 5Z" /> : <path d="M8 5v14M16 5v14" />}
                    </IconButton>
                    <IconButton {...stop} light={light} label="Закрыть" onClick={close} data-autofocus>
                      <path d="M6 6l12 12M18 6 6 18" />
                    </IconButton>
                  </div>
                </div>
              </div>

              {/* подпись и кнопка-ссылка */}
              <div className="absolute inset-x-0 bottom-0 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {slide.text && slide.kind !== "text" ? (
                  <p className="mb-4 whitespace-pre-line text-[17px] leading-snug text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]">{slide.text}</p>
                ) : null}
                {slide.href ? (
                  preview ? (
                    <span className={light ? CTA_DARK : CTA}>
                      {slide.cta ?? "Подробнее"}
                      <Chevron />
                    </span>
                  ) : external(slide.href) ? (
                    <a {...stop} href={slide.href} target="_blank" rel="noopener" onClick={close} className={light ? CTA_DARK : CTA}>
                      {slide.cta ?? "Подробнее"}
                      <Chevron />
                    </a>
                  ) : (
                    <Link {...stop} href={slide.href} onClick={close} className={light ? CTA_DARK : CTA}>
                      {slide.cta ?? "Подробнее"}
                      <Chevron />
                    </Link>
                  )
                ) : null}
              </div>

              {/* пауза: значок по центру, пока держат палец */}
              <AnimatePresence>
                {hold || userPaused ? (
                  <motion.span
                    aria-hidden
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="pointer-events-none absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40 backdrop-blur-sm"
                  >
                    <svg viewBox="0 0 24 24" className="size-7" fill="currentColor">
                      <path d="M8 5h3v14H8zM13 5h3v14h-3z" />
                    </svg>
                  </motion.span>
                ) : null}
              </AnimatePresence>
              {!shown ? (
                <span aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 ${light ? "border-[#1f1914]/20 border-t-[#1f1914]" : "border-white/25 border-t-white"}`} />
              ) : null}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </dialog>
  );
}

/** кнопка на светлом «посте» — тёмная, как главная кнопка сайта */
const CTA_DARK =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1f1914] px-6 text-[13px] font-semibold uppercase tracking-[0.16em] text-[#f7f3ec] shadow-[0_14px_30px_-12px_rgb(31_25_20/0.55)] transition-transform active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1914]";
const CTA =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-[13px] font-semibold uppercase tracking-[0.16em] text-[#1f1914] shadow-lg transition-transform active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function SlideView({ slide, muted, videoRef, onReady, onEnded }: { slide: Slide; muted: boolean; videoRef: (el: HTMLVideoElement | null) => void; onReady: () => void; onEnded: () => void }) {
  const img = useRef<HTMLImageElement>(null);
  // вертикальное фото — во весь экран; квадратное и горизонтальное — целиком, за ним размытая копия
  const [tall, setTall] = useState(false);
  const loaded = (e: { currentTarget: HTMLImageElement }) => {
    const i = e.currentTarget;
    setTall(i.naturalHeight / Math.max(1, i.naturalWidth) > 1.45);
    onReady();
  };
  useEffect(() => {
    const i = img.current;
    if (i?.complete && i.naturalWidth) loaded({ currentTarget: i });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- один раз: фото могло прийти из кэша до подписки
  }, []);

  if (slide.kind === "product") return <ProductSlide slide={slide} onReady={onReady} />;

  if (slide.kind === "text")
    return (
      <div className="absolute inset-0 grid place-items-center overflow-hidden bg-[radial-gradient(120%_80%_at_50%_0%,#3a2c1f_0%,#1a140f_55%,#0f0c09_100%)] px-9 text-center">
        <span aria-hidden className="pointer-events-none absolute inset-5 rounded-[16px] border border-[#c9a45c]/30" />
        <div>
          {slide.kicker ? <p className="text-[11px] font-medium uppercase tracking-[0.32em] text-[#d6b36f]">{slide.kicker}</p> : null}
          <p className="mt-5 font-serif text-[clamp(1.7rem,6.4vw,2.3rem)] font-light leading-[1.18] text-[#f4ede2] text-balance">{slide.text}</p>
          <p aria-hidden className="mt-8 font-serif text-[15px] italic text-[#d6b36f]/80">Maison De Mari</p>
        </div>
      </div>
    );

  const back = slide.kind === "img" ? slide.src : slide.poster;
  return (
    <div className="absolute inset-0 bg-black">
      {back && !tall ? (
        // eslint-disable-next-line @next/next/no-img-element -- размытая подложка
        <img aria-hidden src={back} alt="" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
      ) : null}
      {slide.kind === "video" ? (
        <video
          ref={videoRef}
          src={slide.src}
          poster={slide.poster}
          muted={muted}
          playsInline
          preload="auto"
          onLoadedData={onReady}
          onError={onReady}
          onEnded={onEnded}
          className="absolute inset-0 size-full object-contain"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- фото из админки и с сайта
        <img ref={img} src={slide.src} alt={slide.text ?? ""} onLoad={loaded} onError={onReady} draggable={false} className={`absolute inset-0 size-full ${tall ? "object-cover" : "object-contain"}`} />
      )}
    </div>
  );
}

/** цвет свечения — средний цвет флакона (насыщеннее и светлее, как аура на странице аромата); не вышло — золото */
function tint(img: HTMLImageElement): string | null {
  try {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 24;
    const x = cv.getContext("2d", { willReadFrequently: true });
    if (!x) return null;
    x.drawImage(img, 0, 0, 24, 24);
    const p = x.getImageData(0, 0, 24, 24).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 200) continue;
      const w = 1 + (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2])) / 40; // цветное важнее серого стекла
      r += p[i] * w;
      g += p[i + 1] * w;
      b += p[i + 2] * w;
      n += w;
    }
    if (!n) return null;
    const m = (r + g + b) / 3 / n;
    const f = (v: number) => Math.round(Math.min(255, Math.max(0, m + (v / n - m) * 2.1)) * 0.85 + 255 * 0.15);
    return `rgba(${f(r)},${f(g)},${f(b)},0.9)`;
  } catch {
    return null;
  }
}

/** арка «поста» (svg 200×300 внутри: отступы 13% по бокам и 9% снизу); флакон — до 62% ширины и 82% высоты сцены */
const POST_ARCH = (w: number, h: number) => ({ maxW: w * 0.62, maxH: h * 0.82, rx: (94 / 200) * 0.74 * w, ry: (94 / 300) * 0.91 * h, base: (1 - 96 / 300) * 0.91 * h });

/**
 * «Пост» аромата для Новинок — как рекламная карточка бутика и страница аромата на сайте: светлая студия цвета
 * слоновой кости, золотая арка-ниша, флакон стоит на полу с отражением, за ним мягкое свечение его цвета;
 * камера медленно приближается (студийные фото вырезаны с белого фона — на светлом их края не видны). Внизу — «Новинка», бренд, название,
 * семейство и цена, под ними кнопка (её рисует просмотр). Флакон — студийное фото 1400 px целиком, без растяжения.
 * Фото из админки (с фоном) — вписано в саму арку.
 */
function ProductSlide({ slide, onReady }: { slide: Slide; onReady: () => void }) {
  const reduce = useReducedMotion();
  const img = useRef<HTMLImageElement>(null);
  const [glow, setGlow] = useState<string | null>(null);
  // фото из админки обрабатываем на месте: фон убран — тот же «пост», что у каталога
  const own = useBottleCut(slide.cut ? undefined : slide.src || undefined);
  const cut = slide.cut || !!own?.cut;
  const [scene, fit] = useArchScale(own?.shape, POST_ARCH);
  const src = slide.cut ? slide.src : own?.url;
  const loaded = (i: HTMLImageElement) => {
    if (cut) setGlow(tint(i));
    onReady();
  };
  useEffect(() => {
    const i = img.current;
    if (i?.complete && i.naturalWidth) loaded(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- один раз: фото могло прийти из кэша до подписки
  }, []);
  const rise = (i: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: EASE, delay: 0.35 + i * 0.09 },
  });
  // арка: 200×300, полукруг сверху; у фото из админки та же форма вырезом
  const ARCH = "rounded-[50%_50%_0_0/31%_31%_0_0]";

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-[radial-gradient(125%_85%_at_50%_34%,#fdfaf4_0%,#f3ece0_52%,#e6dac7_100%)] text-center">
      {/* свечение цвета флакона */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[38%] aspect-square w-[105%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[64px]"
        style={{ background: `radial-gradient(circle, ${glow ?? "rgba(214,179,111,0.6)"} 0%, transparent 62%)` }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.42 }}
        transition={{ duration: 1.4, ease: EASE }}
      />

      {/* сцена: арка, флакон, пол и отражение; медленный «наезд камеры» */}
      <motion.div
        ref={scene}
        className="relative mx-auto mt-[max(5.25rem,12%)] min-h-0 w-full flex-1"
        initial={{ scale: 1 }}
        animate={{ scale: reduce ? 1 : 1.045 }}
        transition={{ duration: 9, ease: "linear" }}
      >
        <motion.div
          aria-hidden
          className="absolute inset-x-[13%] top-0 bottom-[9%]"
          initial={{ opacity: 0, scale: reduce ? 1 : 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: EASE }}
        >
          <svg viewBox="0 0 200 300" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {/* ниша чуть светлее стены, по краю — золотая волосяная линия */}
            <path d="M6,300 L6,96 A94,94 0 0 1 194,96 L194,300 Z" fill="rgb(255 255 255 / 0.32)" stroke="none" />
            <path d="M6,300 L6,96 A94,94 0 0 1 194,96 L194,300" fill="none" stroke="#b08a45" strokeOpacity="0.7" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </svg>
        </motion.div>

        {!src ? null : cut ? (
          <>
            <div className="absolute inset-x-0 top-[9%] bottom-[9%] flex origin-bottom items-end justify-center" style={{ transform: `scale(${fit})` }}>
              <motion.img
                ref={img}
                src={src}
                alt={`${slide.brand ?? ""} ${slide.name ?? ""}`.trim()}
                draggable={false}
                onLoad={(e) => loaded(e.currentTarget)}
                onError={onReady}
                className="h-full w-auto max-w-[62%] object-contain object-bottom drop-shadow-[0_22px_22px_rgb(70_50_30/0.22)]"
                initial={{ opacity: 0, y: reduce ? 0 : 26, scale: reduce ? 1 : 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 1.1, ease: EASE, delay: 0.1 }}
              />
            </div>
            {/* отражение на глянцевом полу — тот же флакон вверх ногами, быстро тает */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-[91%] h-[9%] overflow-hidden [mask-image:linear-gradient(to_bottom,black,transparent_90%)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.16 }}
              transition={{ duration: 1, ease: EASE, delay: 0.6 }}
            >
              <div className="absolute inset-0 origin-top" style={{ transform: `scale(${fit})` }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- отражение того же фото */}
                <img src={src} alt="" draggable={false} className="absolute left-1/2 top-0 h-[911%] w-auto max-w-[62%] -translate-x-1/2 -scale-y-100 object-contain object-bottom" />
              </div>
            </motion.div>
          </>
        ) : (
          // фото из админки (с фоном) — в форме арки, золотая линия по краю
          <motion.div
            className={`absolute inset-x-[14.5%] top-[0.6%] bottom-[9%] overflow-hidden ${ARCH} bg-[#e9dfd0]`}
            initial={{ opacity: 0, scale: reduce ? 1 : 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: EASE, delay: 0.1 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- фото из админки */}
            <img ref={img} src={src} alt={`${slide.brand ?? ""} ${slide.name ?? ""}`.trim()} draggable={false} onLoad={(e) => loaded(e.currentTarget)} onError={onReady} className="size-full object-cover" />
          </motion.div>
        )}

        {/* пол: золотая волосяная линия и тень под флаконом */}
        <span aria-hidden className="pointer-events-none absolute left-1/2 top-[91%] h-px w-[84%] -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgb(176_138_69/0.7),transparent)]" />
        <span aria-hidden className="pointer-events-none absolute left-1/2 top-[91%] h-[4%] w-[50%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(80_58_34/0.32),transparent)]" />
      </motion.div>

      {/* подписи: «Новинка», бренд, название, семейство и для кого, цена */}
      <div className="relative shrink-0 px-7 pt-5">
        {slide.kicker ? (
          <motion.p {...rise(0)} className="text-[10px] font-medium uppercase tracking-[0.42em] text-[#a07a3a]">
            {slide.kicker}
          </motion.p>
        ) : null}
        <motion.p {...rise(1)} className="mt-3 truncate text-[11px] font-medium uppercase tracking-[0.3em] text-[#8a672f]">
          {slide.brand}
        </motion.p>
        <motion.p {...rise(2)} className="mt-2 line-clamp-2 font-serif text-[clamp(1.75rem,7vw,2.25rem)] font-light leading-[1.08] text-[#1f1914] text-balance">
          {slide.name}
        </motion.p>
        {slide.meta ? (
          <motion.p {...rise(3)} className="mt-2 truncate font-serif text-[15px] italic text-[#6e6357]">
            {slide.meta}
          </motion.p>
        ) : null}
        {slide.price ? (
          <motion.p {...rise(4)} className="mt-3 text-[13px] font-medium tracking-[0.06em] text-[#1f1914]/85 tabular-nums">
            {slide.price}
          </motion.p>
        ) : null}
      </div>
      {/* место под кнопку «Смотреть аромат» (её рисует просмотр поверх) */}
      <div aria-hidden className="h-[calc(max(1.5rem,env(safe-area-inset-bottom))+4.5rem)] shrink-0" />
    </div>
  );
}

function Avatar({ story }: { story: Story }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#e9cf8f,#9a7438)] ring-1 ring-white/40">
      {story.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- обложка истории
        <img src={story.cover} alt="" className={`size-full ${story.coverFit === "contain" ? "object-contain p-0.5" : "object-cover"}`} />
      ) : (
        <BagIcon className="size-4 text-[#1f1914]" />
      )}
    </span>
  );
}

export function BagIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  );
}

function IconButton({ label, light, children, ...rest }: { label: string; light?: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`grid size-11 place-items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 ${
        light ? "text-[#1f1914] hover:bg-black/5 focus-visible:outline-[#1f1914]" : "text-white hover:bg-white/10 focus-visible:outline-white"
      }`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}

function Arrow({ side, onClick, disabled }: { side: "left" | "right"; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Назад" : "Дальше"}
      className={`absolute top-1/2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#1f1914] shadow-lg transition-[opacity,transform] hover:scale-105 disabled:pointer-events-none disabled:opacity-0 md:grid ${
        side === "left" ? "left-[max(1.5rem,calc(50%-min(46vh,440px)*9/16-5rem))]" : "right-[max(1.5rem,calc(50%-min(46vh,440px)*9/16-5rem))]"
      }`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={side === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
