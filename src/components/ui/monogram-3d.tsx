"use client";

import { useEffect, useRef } from "react";
import { whenSeen } from "@/lib/when-seen";

/**
 * Подпись дома в конце каждой страницы: объёмная монограмма «MDM» (monogram-scene.ts, three.js) и под ней золотая
 * надпись «MAISON DE MARI» (HTML, по ней пробегает блик). three.js тяжёлый — грузится, только когда до подвала
 * осталось меньше экрана.
 */
export function Monogram3D({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let gone = false;
    let clean: (() => void) | undefined;
    const cancel = whenSeen(
      el,
      () =>
        import("./monogram-scene")
          .then(({ mountMonogram }) => {
            if (!gone) clean = mountMonogram(el);
          })
          .catch(() => {}), // не загрузилось — остаётся текстовая подпись
      "700px",
    );
    return () => {
      gone = true;
      cancel();
      clean?.();
    };
  }, []);

  return (
    <div className={`overflow-x-clip px-4 pb-12 pt-10 sm:pb-16 ${className}`}>
      <p className="sr-only">Maison De Mari</p>
      <div ref={ref} aria-hidden className="relative mx-auto aspect-[2.5/1] w-full max-w-[980px] cursor-grab touch-pan-y select-none" />
      {/* золотая надпись под монограммой: по ней изредка пробегает блик */}
      <p
        aria-hidden
        className="mdm-gold mx-auto -mt-[1%] max-w-[980px] text-center font-[family-name:var(--font-gilda)] text-[clamp(0.95rem,2.6vw,1.9rem)] uppercase leading-none tracking-[0.62em] [padding-left:0.62em]"
      >
        Maison de Mari
      </p>
    </div>
  );
}

export default Monogram3D;
