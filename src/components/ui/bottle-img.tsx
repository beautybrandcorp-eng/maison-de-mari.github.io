"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useArchScale, useBottleCut, type Arch } from "@/lib/bottle-photo";

/**
 * Фото флакона из админки, приведённое к виду каталога (см. bottle-photo.ts): без фона и пустых полей, стекло просвечивает.
 * Грузится и обрабатывается, только когда подходит к экрану; до готовности место пустое, белый фон не мелькает.
 * arch — флакон стоит в арке (родитель картинки): широкий сам уменьшается, чтобы не вылезать за неё.
 */
export function BottleImg({ src, alt = "", style, arch, ...rest }: Omit<ComponentProps<"img">, "src" | "ref" | "loading"> & { src: string; arch?: (w: number, h: number) => Arch }) {
  const ref = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const cut = useBottleCut(near ? src : undefined);
  const [measure, scale] = useArchScale(cut?.shape, arch);
  useEffect(() => measure(ref.current?.parentElement ?? null), [measure]);
  const fit = scale < 1 ? { ...style, transform: `scale(${scale})`, transformOrigin: "50% 100%" } : style;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- фото из админки (Supabase), обработано в браузере
    <img ref={ref} src={cut?.url} alt={alt} draggable={false} {...rest} style={cut ? fit : { ...style, opacity: 0 }} />
  );
}
