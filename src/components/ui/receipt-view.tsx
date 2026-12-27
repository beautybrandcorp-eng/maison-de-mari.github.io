"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { sum } from "@/lib/cart";
import { decodeReceipt, encodeReceipt, loadReceipts, receiptDate, receiptItems, receiptTotal, receiptUrl, type ReceiptData } from "@/lib/receipt";

const TG_USER = "Maisondemari";
const msg = (code: string, list: string) =>
  `Здравствуйте! Хочу обменять заказ по чеку ${code}:\n${list}`;

/** Страница чека: что куплено, QR-код, кнопка «Обменять» (сообщение в Telegram бутика), «Мои чеки» */
export function ReceiptView() {
  const [state, setState] = useState<{ r: ReceiptData | null; bad: boolean; list: ReceiptData[] } | null>(null);

  useEffect(() => {
    const read = () => {
      const h = location.hash;
      const r = h.length > 1 ? decodeReceipt(h) : null;
      setState({ r, bad: h.length > 1 && !r, list: loadReceipts() });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (!state) return <div className="min-h-[50vh]" aria-busy="true" />;
  const { r, bad, list } = state;
  const btn = "inline-flex h-[52px] items-center justify-center rounded-full px-9 text-[11px] font-medium uppercase tracking-[0.28em]";

  if (!r)
    return (
      <div className="mx-auto max-w-xl">
        {bad ? <p className="rounded-2xl bg-card p-4 text-soft ring-1 ring-ink/10">Не получилось прочитать чек. Откройте ссылку из QR-кода ещё раз или напишите в Telegram.</p> : null}
        <h1 className="mt-6 font-serif text-[clamp(2rem,4vw,2.8rem)] leading-none">Мои чеки</h1>
        {list.length ? (
          <ul className="mt-6 divide-y divide-ink/[0.07] rounded-2xl bg-card ring-1 ring-ink/[0.07]">
            {list.map((x) => (
              <li key={x.c}>
                <a href={`#${encodeReceipt(x)}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-paper">
                  <span>
                    <span className="block font-mono text-sm">{x.c}</span>
                    <span className="text-[12px] text-soft">{receiptDate(x.d)}</span>
                  </span>
                  <span className="text-right font-serif text-[18px] tabular-nums">{receiptTotal(x)}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-soft">Чеков пока нет. Чек появится здесь после заказа на сайте.</p>
        )}
        <Link href="/aromaty/" className={`${btn} mt-8 bg-ink text-night`}>
          Ко всем ароматам
        </Link>
      </div>
    );

  const items = receiptItems(r);
  const lines = items.map((x, k) => `${k + 1}. ${x.name} (${x.variant}) × ${x.qty}`).join("\n");
  const ask = `https://t.me/${TG_USER}?text=${encodeURIComponent(msg(r.c, lines))}`;

  return (
    <div className="mx-auto grid max-w-3xl items-start gap-10 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <ReceiptPaper r={r} />
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.36em] text-gold">Чек</p>
        <h1 className="mt-3 font-mono text-[clamp(1.4rem,3vw,1.9rem)]">{r.c}</h1>
        <p className="mt-4 leading-relaxed text-soft">
          Сохраните чек: по нему менеджер найдёт заказ. Возврата нет, условия обмена менеджер уточнит в Telegram.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href={ask} target="_blank" rel="noopener" className={`${btn} bg-ink text-night`}>
            Обменять
          </a>
        </div>
        {list.filter((x) => x.c !== r.c).length ? (
          <>
            <h2 className="mt-12 text-[11px] font-medium uppercase tracking-[0.26em] text-soft">Мои чеки</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {list
                .filter((x) => x.c !== r.c)
                .map((x) => (
                  <li key={x.c}>
                    <a href={`#${encodeReceipt(x)}`} className="font-mono underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
                      {x.c}
                    </a>{" "}
                    <span className="text-soft">· {receiptTotal(x)}</span>
                  </li>
                ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Бумажный чек: бутик, номер, дата, доставка, распивы, итог, QR — на сайте и в админке */
export function ReceiptPaper({ r, className = "" }: { r: ReceiptData; className?: string }) {
  const items = receiptItems(r);
  return (
    <div className={`relative mx-auto w-full max-w-[22rem] bg-[#fdfdfa] px-6 pb-8 pt-6 font-mono text-[0.8rem] leading-relaxed text-[#262624] shadow-[0_24px_40px_-24px_rgba(40,35,25,0.45)] ${className}`}>
      <p className="text-center text-base font-bold uppercase tracking-[0.08em]">Maison De Mari</p>
      <p className="text-center text-[0.7rem]">Ташкент · t.me/Maisondemari</p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <p>Чек #{r.c}</p>
      <p>{receiptDate(r.d)}</p>
      <p>Доставка: {r.a || "—"}</p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <ul className="space-y-1">
        {items.map((x, k) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="min-w-0">
              {x.qty} x {x.name} ({x.variant})
            </span>
            <span className="shrink-0 tabular-nums">{x.price ? sum(x.qty * x.price) : "—"}</span>
          </li>
        ))}
      </ul>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <p className="flex justify-between text-[0.95rem] font-bold">
        <span>ИТОГО</span>
        <span className="text-right tabular-nums">{receiptTotal(r)}</span>
      </p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <div className="flex flex-col items-center gap-2">
        <QRCodeSVG value={receiptUrl(r)} level="M" marginSize={0} bgColor="transparent" fgColor="#262624" size={132} />
        <p className="text-center text-[0.68rem]">Сканируйте для обмена</p>
        <p className="tracking-[0.25em]">{r.c}</p>
      </div>
    </div>
  );
}
