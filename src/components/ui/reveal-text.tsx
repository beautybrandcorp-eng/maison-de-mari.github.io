"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { addSmearTarget, removeSmearTarget } from "@/lib/smear";

/**
 * Крупные заголовки (от 20 px), появляющиеся на экране, рисует heading-smear.tsx — «чернилами», как главный
 * заголовок immersive-g.com. Остальной текст (и запасной вариант) проявляется по буквам: буквы по очереди слева направо выплывают
 * из прозрачности, и каждая начинает раньше, чем закончилась предыдущая, — мягкая волна света по строке.
 * Только прозрачность, без сдвигов. Срабатывает, когда текст попадает на экран (один раз),
 * или сразу при монтировании (inView=false). Для экранного диктора — весь текст целиком (aria-label).
 * Волну букв рисует CSS (.mdm-ch в globals.css): на медленном телефоне ей не нужно ждать скриптов (first).
 */
type Props = {
  text: string;
  className?: string;
  as?: "span" | "h1" | "h2" | "h3" | "p";
  delay?: number;
  /** оставлено для совместимости: скорость волны теперь считается по длине текста */
  stagger?: number;
  /** запускать при появлении на экране (true) или сразу при монтировании (false) */
  inView?: boolean;
  /** заголовок первого экрана: буквы проявляются сразу, как страница показалась, — до загрузки скриптов */
  first?: boolean;
  /** появление «чернилами» и для текста, который появляется при монтировании (названия ароматов) */
  ink?: boolean;
  /** длительность «чернил», с (по умолчанию 4, как у immersive-g) */
  inkTime?: number;
};

/** доля общего времени, на которую буква «перекрывает» следующие (как fadeDurationOffset у них) */
const OVERLAP = 0.2;

export function RevealText({
  text,
  className = "",
  as: Tag = "span",
  delay = 0,
  inView = true,
  first = false,
  ink = false,
  inkTime,
}: Props) {
  // крупные заголовки курсор «размазывает» (heading-smear.tsx)
  const el = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const n = el.current;
    if (!n) return;
    addSmearTarget(n);
    return () => removeSmearTarget(n);
  }, []);
  useEffect(() => {
    const n = el.current;
    if (!n || first || on) return;
    if (!inView) {
      const id = requestAnimationFrame(() => setOn(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setOn(true), { threshold: 0.5 });
    io.observe(n);
    return () => io.disconnect();
  }, [first, inView, on]);
  const words = text.split(" ");
  const n = Math.max(1, text.replace(/\s/g, "").length);
  // вся волна: короткие подписи — быстро, длинные строки — дольше, но не тянуть
  const total = Math.min(2.4, 0.55 + n * 0.04);
  let i = 0;
  return (
    <Tag
      ref={el as React.Ref<never>}
      className={className}
      aria-label={text}
      // крупные заголовки, появляющиеся на экране, рисует «чернилами» heading-smear.tsx (буквы ниже — запасной вариант)
      data-ink={inView || ink ? "" : undefined}
      data-ink-delay={delay || undefined}
      data-ink-time={inkTime}
      data-wave={first ? "first" : on ? "on" : "off"}
      style={{ "--ch-t": `${(total * (1 / n + OVERLAP)).toFixed(3)}s` } as CSSProperties}
    >
      {words.map((w, wi) => (
        // пробел — снаружи «неразрывного» слова, иначе длинное название не переносится на новую строку
        <Fragment key={`${w}-${wi}`}>
          <span aria-hidden className="whitespace-nowrap">
            {Array.from(w).map((ch, ci) => (
              <span key={ci} data-ch className="mdm-ch" style={{ "--ch-d": `${(delay + (total * i++) / n).toFixed(3)}s` } as CSSProperties}>
                {ch}
              </span>
            ))}
          </span>
          {wi < words.length - 1 ? " " : ""}
        </Fragment>
      ))}
    </Tag>
  );
}

export default RevealText;
