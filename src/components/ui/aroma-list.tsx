"use client";

import { inPage, type PageRef } from "@/data/catalog";
import { DETAILS, NOTE, type Note } from "@/data/notes";
import { useAllAromas } from "@/lib/live";
import { ORDER_TG } from "@/lib/contacts";
import Link from "next/link";
import { AromaCard, aromaHref } from "./aroma-card";

/**
 * Ароматы страницы бренда или темы (data/catalog.ts): карточки как в поиске и избранном. Список живой — с ценами,
 * наличием и новинками из админки, без скрытых и удалённых. details — ниже ещё и описание с нотами каждого.
 */
export function AromaList({ page, details = false }: { page: PageRef; details?: boolean }) {
  const list = useAllAromas().filter((a) => inPage(page, a));
  if (!list.length)
    return (
      <p className="mx-auto mt-12 max-w-[34rem] text-center text-[16px] leading-relaxed text-soft">
        Сейчас этих ароматов нет на полках.{" "}
        <a href={ORDER_TG} target="_blank" rel="noopener" className="text-ink underline decoration-gold/50 underline-offset-4">
          Спросите менеджера в Telegram
        </a>{" "}
        — подскажем, когда появятся.
      </p>
    );
  return (
    <>
      {/* мало ароматов — карточки по центру, а не прижаты к левому краю */}
      <ul className="mt-12 flex flex-wrap justify-center gap-x-4 gap-y-10 sm:mt-14 sm:gap-x-6">
        {list.map((a) => (
          <li key={a.slug} className="w-[calc((100%-1rem)/2)] sm:w-[calc((100%-3rem)/3)] lg:w-[calc((100%-4.5rem)/4)]">
            <AromaCard a={a} />
          </li>
        ))}
      </ul>
      {details && (
        <ul className="mx-auto mt-16 grid max-w-[1040px] gap-4 sm:gap-5 md:grid-cols-2">
          {list.map((a) => {
            const d = a.extra ? undefined : DETAILS[a.slug];
            return (
              <li key={a.slug} className="rounded-3xl bg-card/80 p-6 ring-1 ring-gold/25 sm:p-7">
                <h2 className="font-serif text-[22px] leading-snug text-ink">
                  <Link prefetch={false} href={aromaHref(a)} className="transition-colors hover:text-gold">
                    {a.brand} {a.name}
                  </Link>
                </h2>
                {d && <p className="mt-1 text-[13px] text-gold">{d.family.ru}</p>}
                <p className="mt-3 text-[15px] leading-relaxed text-soft">{a.description.ru}</p>
                {d && (
                  <dl className="mt-4 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1.5 text-[14px] leading-relaxed">
                    {([["Верх", d.top], ["Сердце", d.heart], ["База", d.base]] as [string, Note[]][]).filter(([, n]) => n.length).map(([t, n]) => (
                      <div key={t} className="contents">
                        <dt className="text-soft">{t}</dt>
                        <dd className="text-ink/85">{n.map((x) => NOTE[x][0]).join(", ")}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
