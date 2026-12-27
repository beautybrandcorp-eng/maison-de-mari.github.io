/**
 * Подложка под текстом поверх рельефа — как этикетка флакона: тёплая бумага (от белого к бумажному),
 * тонкая золотая рамка и внутренняя золотая линия, сверху по центру — фирменный ромб.
 */
export const PANEL =
  "relative rounded-[1.75rem] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-card)_95%,transparent),color-mix(in_srgb,var(--color-paper)_95%,transparent))] shadow-[0_28px_60px_-34px_rgba(90,60,25,0.5)] ring-1 ring-gold/35 backdrop-blur-md " +
  "before:pointer-events-none before:absolute before:inset-[7px] before:rounded-[1.4rem] before:border before:border-gold/20";

/** ромб на верхней рамке плашки */
export function Diamond() {
  return <span aria-hidden className="absolute -top-[5px] left-1/2 block size-2.5 -translate-x-1/2 rotate-45 border border-gold bg-paper" />;
}
