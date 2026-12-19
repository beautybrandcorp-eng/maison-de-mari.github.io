"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useMemo, useRef, useState } from "react";
import { isSeen, useSeen, useSiteStories, type Story } from "@/lib/stories";
import { BagIcon, StoryViewer } from "./story-viewer";

/**
 * Истории на первом экране — ряд кружков, как в Instagram. Новые — в золотом кольце, просмотренные — в тонком сером.
 * Сначала истории на 24/48 ч (новые первыми), за ними постоянные — «Новинки», «Актуальное», «Как заказать» — всегда
 * на своих местах. Нажатие открывает просмотр на весь экран.
 * Кружков больше, чем влезает, — ряд листается пальцем (на телефоне до краёв экрана).
 */
const EASE = [0.22, 1, 0.36, 1] as const;

export function HeroStories({ delay = 0.55 }: { delay?: number }) {
  const reduce = useReducedMotion();
  const stories = useSiteStories();
  const seen = useSeen();
  // открытый просмотр держит свой список: пока смотрят, порядок кружков не должен меняться
  const [view, setView] = useState<{ list: Story[]; start: number } | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const ordered = useMemo(() => {
    const temp = stories.filter((s) => !s.highlight);
    return [...temp.filter((s) => !isSeen(s, seen)), ...temp.filter((s) => isSeen(s, seen)), ...stories.filter((s) => s.highlight)];
  }, [stories, seen]);

  return (
    <div className="mx-auto mt-12 max-w-[34rem] lg:mx-0">
      {/* та же золотая линия с ромбом, что над кнопками раздела */}
      <div className="relative flex items-center" aria-hidden>
        <motion.span
          initial={{ scaleX: reduce ? 1 : 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.4, ease: EASE, delay }}
          className="block h-px flex-1 origin-left bg-[linear-gradient(90deg,transparent,var(--color-gold)_18%,var(--color-gold)_82%,transparent)] opacity-50"
        />
        <motion.span
          initial={{ opacity: 0, scale: 0, rotate: 45 }}
          animate={{ opacity: 1, scale: 1, rotate: 45 }}
          transition={{ duration: 0.6, ease: EASE, delay: delay + 0.8 }}
          className="absolute left-1/2 block size-[7px] -translate-x-1/2 border border-gold/70 bg-night shadow-[0_0_10px_rgb(214_179_111/0.55)]"
        />
      </div>

      <nav aria-label="Истории бутика" className="no-scrollbar -mx-5 overflow-x-auto px-5 pt-6 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <ul className="mx-auto flex w-max gap-3.5 pb-1 sm:gap-5 lg:mx-0">
          {ordered.map((s, i) => {
            const fresh = !isSeen(s, seen);
            return (
              <motion.li
                key={s.id}
                layout={!reduce}
                initial={{ opacity: 0, y: reduce ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: EASE, delay: delay + 0.35 + Math.min(i, 6) * 0.07, layout: { duration: 0.5, ease: EASE } }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    opener.current = e.currentTarget;
                    setView({ list: ordered, start: i });
                  }}
                  aria-label={`История «${s.title}»${fresh ? ", новая" : ""}`}
                  className="group flex w-[76px] flex-col items-center gap-2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-4 focus-visible:ring-offset-night"
                >
                  <span className="relative grid size-[74px] place-items-center rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-active:scale-95">
                    {/* кольцо: новая — золото (при наведении переливается по кругу), просмотренная — тонкое серое */}
                    <span
                      aria-hidden
                      className={`absolute inset-0 rounded-full ${
                        fresh
                          ? "bg-[conic-gradient(from_200deg,#7d5a22,#d9b56c,#fff1cf,#b48a3e,#e9cf8f,#7d5a22)] motion-safe:group-hover:animate-[spin_2.4s_linear_infinite]"
                          : "ring-1 ring-ink/20"
                      }`}
                    />
                    <span className="relative size-[68px] rounded-full bg-night p-[3px]">
                      <span className="grid size-full place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#efe2c8,#c9a45c)]">
                        {s.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element -- обложка истории (фото из админки или с сайта)
                          <img
                            src={s.cover}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className={`size-full transition-transform duration-700 group-hover:scale-110 ${s.coverFit === "contain" ? "object-contain p-1.5" : "object-cover"}`}
                          />
                        ) : s.icon === "bag" ? (
                          <BagIcon className="size-7 text-ink/80" />
                        ) : (
                          <span className="font-serif text-2xl italic text-ink/80">{s.title.slice(0, 1)}</span>
                        )}
                      </span>
                    </span>
                  </span>
                  <span className={`max-w-full truncate text-[12px] leading-tight transition-colors ${fresh ? "text-ink" : "text-soft"} group-hover:text-gold`}>{s.title}</span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      </nav>

      {view ? (
        <StoryViewer
          stories={view.list}
          start={view.start}
          onClose={() => {
            setView(null);
            opener.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </div>
  );
}
