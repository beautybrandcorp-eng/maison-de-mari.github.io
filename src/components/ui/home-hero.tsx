"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { useHidden, useLiveLoaded } from "@/lib/live";
import { quality, useQuality } from "@/lib/quality";
import { HeroStories } from "./hero-stories";

/**
 * Первый экран главной — обычная страница бутика: слева слоган, что продаём и две кнопки,
 * справа — живой круглый стол 3D-витрины с флаконами прямо на фоне страницы (без рамки и стен): сам медленно вращается,
 * его можно крутить рукой, нажатие на флакон открывает его страницу; кнопка под столом ведёт во всю витрину.
 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const EASE = [0.22, 1, 0.36, 1] as const;
const LINE = "Любовь нельзя увидеть, её можно только почувствовать.";
const ACCENT = "Как аромат.";

export function HomeHero() {
  const reduce = useReducedMotion();
  const router = useRouter();
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const liteRef = useRef<((l: boolean) => void) | null>(null);
  // режим графики сайта: на слабой видеокарте и телефоне витрина рисуется легче
  const tier = useQuality();
  const known = tier !== null;
  const tierRef = useRef(tier);
  useEffect(() => {
    tierRef.current = tier;
  }, [tier]);

  // скрытые и удалённые в админке ароматы со стола убираем: стол собирается, когда правки из админки уже пришли
  const loaded = useLiveLoaded();
  const off = useHidden();
  const offKey = [...off].sort().join();

  // живая витрина в арке: подгружается отдельно, когда страница уже показана; до готовности — кадр витрины
  useEffect(() => {
    const el = host.current;
    if (!el || !known || !loaded) return;
    let ring: { dispose(): void; setLite(l: boolean): void } | null = null;
    let gone = false;
    const start = () =>
      import("./hero-ring")
        .then(({ mountHeroRing, heroRing }) => {
          if (gone) return;
          const { ring: specs, slugs } = heroRing(new Set(offKey ? offKey.split(",") : []));
          ring = mountHeroRing(
            el,
            specs,
            {
              onFront: () => {},
              // нажали на флакон — его страница
              onPick: (i) => router.push(`/aromaty/${slugs[i]}/`),
              onEmpty: () => {},
              onReady: () => setReady(true),
              onSlow: () => quality.reportSlow(),
            },
            BASE,
            tierRef.current === "lite",
          );
          liteRef.current = (l) => ring?.setLite(l);
        })
        // WebGL нет (старый телефон, отключено в браузере) или файл не загрузился — остаётся кадр стола, страница не падает
        .catch(() => {});
    const idle = window.requestIdleCallback?.(start, { timeout: 1500 }) ?? window.setTimeout(start, 400);
    return () => {
      gone = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      ring?.dispose();
      liteRef.current = null;
    };
  }, [known, router, loaded, offKey]);
  // кадры не успевали — витрина переходит на лёгкий режим без пересоздания
  useEffect(() => {
    if (tier) liteRef.current?.(tier === "lite");
  }, [tier]);
  const rise = (i: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay: 0.15 + i * 0.1 },
  });

  return (
    // стол на компьютере выходит за колонку вправо, до края окна — лишнее по ширине обрезаем, без горизонтальной прокрутки
    <div className="overflow-x-clip">
      <section className="relative mx-auto grid max-w-[1280px] items-center gap-12 px-5 pt-28 pb-16 sm:px-8 sm:pt-36 lg:min-h-[100svh] lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-28 lg:pb-20">
        <div className="text-center lg:text-left">
          <motion.p {...rise(0)} className="text-[11px] font-medium uppercase tracking-[0.32em] text-soft">
            Парфюмерный бутик · Ташкент
          </motion.p>
          {/* заголовок «пишется» при открытии: буквы по очереди, за ними золотая каретка (globals.css, .mdm-write) */}
          <h1
            aria-label={`${LINE} ${ACCENT}`}
            style={{ "--lead": "420ms", "--step": "44ms" } as React.CSSProperties}
            className="mt-6 font-serif text-[clamp(2.4rem,5.4vw,4.4rem)] font-light leading-[1.04] text-ink text-balance"
          >
            <span aria-hidden>
              <Written text={LINE} />{" "}
              <em className="text-gold">
                <Written text={ACCENT} start={Array.from(LINE).length + 1} end />
              </em>
            </span>
          </h1>
          <motion.p {...rise(2)} className="mx-auto mt-7 max-w-[34rem] text-[17px] leading-relaxed text-soft lg:mx-0">
            Распив 5 и 10 мл и полные флаконы: Louis Vuitton, Creed, Tom Ford, Maison Francis Kurkdjian, Orto Parisi и другие. Заказы — в Telegram.
          </motion.p>

          <motion.div {...rise(3)} className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Link
              href="/vitrina/"
              className="group relative inline-flex h-[52px] w-full items-center justify-center gap-3 overflow-hidden rounded-full bg-ink px-9 text-[11px] font-medium uppercase tracking-[0.28em] text-night transition-colors duration-500 hover:text-ink sm:w-auto"
            >
              {/* золотой блик изредка пробегает по кнопке; при наведении она заливается золотом снизу */}
              <span aria-hidden className="mdm-sheen pointer-events-none absolute inset-0" />
              <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />
              <span className="relative">Войти в витрину</span>
              <svg aria-hidden viewBox="0 0 24 24" className="relative size-4 transition-transform duration-500 group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12h15M14 7l5 5-5 5" />
              </svg>
            </Link>
            <Link
              href="/aromaty/"
              className="inline-flex h-[52px] w-full items-center justify-center rounded-full bg-card/70 px-9 text-[11px] font-medium uppercase tracking-[0.28em] text-ink ring-1 ring-ink/20 backdrop-blur-sm transition-[box-shadow,color] duration-300 hover:text-gold hover:ring-gold/60 sm:w-auto"
            >
              Все ароматы
            </Link>
          </motion.div>

          {/* истории бутика (как в Instagram): новинки, акции, реклама — выкладываются из админки */}
          <HeroStories delay={0.55} />
        </div>

        {/* круглый стол витрины — без рамки, прямо на фоне страницы; под ним кнопка во всю витрину.
            На компьютере стол заполняет всю правую часть экрана: по высоте — весь первый экран, по ширине — колонку,
            весь промежуток слева (до текста) и поле справа, но не до самого края окна: не дальше 15rem за колонку */}
        <motion.div
          initial={{ opacity: 0, y: reduce ? 0 : 24, scale: reduce ? 1 : 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.25 }}
          className="mx-auto w-full max-w-[36rem] lg:relative lg:max-w-none lg:self-stretch"
        >
          <div className="flex flex-col items-center lg:absolute lg:inset-y-0 lg:-left-16 lg:right-[max(-15rem,min(0px,(1280px_-_100vw)/2))]">
            <div className="relative aspect-[16/10] w-full lg:aspect-auto lg:min-h-0 lg:flex-1">
              {/* кадр стола (прозрачный фон) — пока живой не загрузился (и если WebGL нет). На компьютере ширина области
                  стола разная (611–851 px), а живой стол всегда во всю ширину и ниже середины: поэтому кадр обрезан ровно
                  по рамке, в которую камера вписывает стол, и стоит так же — во всю ширину, запас по высоте 80% сверху
                  и 20% снизу; живой стол появляется на месте кадра того же размера. На телефоне область одной формы (16:10),
                  там кадр целиком. При смене сцены — новые файлы с новым именем, иначе браузер покажет старый кадр из кэша */}
              <picture>
                <source media="(min-width: 1024px)" srcSet={`${BASE}/home/vitrina-stol-4.webp`} />
                <img
                  src={`${BASE}/home/vitrina-stol-3m.webp`}
                  alt=""
                  fetchPriority="high"
                  decoding="async"
                  className={`absolute inset-0 size-full object-contain transition-opacity duration-1000 lg:object-[50%_80%] ${ready ? "opacity-0" : "opacity-100"}`}
                />
              </picture>
              {/* живой стол: сам медленно вращается, его можно крутить мышью и пальцем, нажатие на флакон — страница аромата */}
              <div ref={host} className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`} />
            </div>
            <Link
              href="/vitrina/"
              className="group mt-1 inline-flex min-h-12 items-center gap-3 rounded-full bg-card/80 px-8 text-[11px] font-medium uppercase tracking-[0.28em] text-ink shadow-sm ring-1 ring-ink/15 backdrop-blur-md transition-[box-shadow,color] duration-300 hover:text-gold hover:ring-gold/60"
            >
              Перейти в витрину
              <svg aria-hidden viewBox="0 0 24 24" className="size-4 transition-transform duration-500 group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12h15M14 7l5 5-5 5" />
              </svg>
            </Link>
          </div>
        </motion.div>
      </section>
    </div>
  );
}

/**
 * Надпись, которая «пишется»: каждая буква — отдельный span со своим номером (--i), анимация — в globals.css (.mdm-write).
 * Слова не рвутся посередине; пробел тоже занимает шаг — между словами короткая пауза, каретка в это время
 * стоит за последней буквой слова (--c: 2). end — за самой последней буквой каретка мигает и гаснет.
 */
function Written({ text, start = 0, end = false }: { text: string; start?: number; end?: boolean }) {
  const words = text.split(" ");
  let i = start;
  return words.map((w, wi) => {
    const chars = Array.from(w);
    const lastWord = wi === words.length - 1;
    const word = (
      <Fragment key={wi}>
        <span className="whitespace-nowrap">
          {chars.map((ch, ci) => {
            const k = i++;
            const tail = ci === chars.length - 1;
            const last = end && lastWord && tail;
            return (
              <span key={ci} className="mdm-write" data-end={last ? "" : undefined} style={{ "--i": k, "--c": tail && !last ? 2 : 1 } as React.CSSProperties}>
                {ch}
              </span>
            );
          })}
        </span>
        {lastWord ? null : " "}
      </Fragment>
    );
    i++; // пробел
    return word;
  });
}
