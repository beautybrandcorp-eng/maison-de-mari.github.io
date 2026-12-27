"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ReceiptPrinter, type ReceiptLabels } from "./receipt-printer";
import { sum } from "@/lib/cart";
import { receiptDate, receiptItems, receiptPopup, receiptUrl, type ReceiptData } from "@/lib/receipt";

/** Подписи принтера по-русски */
export const RECEIPT_T = {
  order: "Чек",
  total: "Итого",
  thanks: "СПАСИБО ЗА ПОКУПКУ",
  scan: "Сканируйте для обмена",
  print: "ПЕЧАТЬ",
  printAria: "Напечатать чек ещё раз",
  hintIdle: "Нажмите «Печать»",
  hintPrinting: "Печатаем чек…",
  hintDone: "Потяните чек, чтобы оторвать, или напечатайте ещё",
  paperAria: "Чек. Потяните или нажмите Enter, чтобы оторвать.",
  soundOn: "Включить звук",
  soundOff: "Выключить звук",
  open: "Открыть чек",
  close: "Закрыть",
  address: "Ташкент · t.me/Maisondemari",
} as const;

/** После заказа: принтер сам печатает чек с QR-кодом для обмена */
export function OrderReceipt({ receipt, onClose }: { receipt: ReceiptData; onClose: () => void }) {
  const t = RECEIPT_T;
  const url = receiptUrl(receipt);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const labels: Partial<ReceiptLabels> = {
    order: t.order,
    total: t.total,
    thanks: t.thanks,
    scan: t.scan,
    print: t.print,
    printAria: t.printAria,
    hintIdle: t.hintIdle,
    hintPrinting: t.hintPrinting,
    hintDone: t.hintDone,
    paperAria: t.paperAria,
    soundOn: t.soundOn,
    soundOff: t.soundOff,
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`${t.order} ${receipt.c}`} className="fixed inset-0 z-[95]">
      <ReceiptPrinter
        autoPrint
        store="Maison De Mari"
        address={t.address}
        items={receiptItems(receipt)}
        formatMoney={(n) => (n ? sum(n) : "—")}
        taxRate={0}
        orderCode={receipt.c}
        date={receiptDate(receipt.d)}
        info={[["Доставка", receipt.a || "—"], ...(receipt.u ? ([["Флаконы", `${receipt.u} $`]] as [string, string][]) : []), ...(receipt.q ? ([["Цена", "по запросу"]] as [string, string][]) : [])]}
        qrValue={url}
        mark="Maison De Mari"
        labels={labels}
      />
      <div className="absolute left-4 top-4 z-50 flex gap-2">
        <a href={url} target="_blank" rel="noopener" className="rounded-full bg-white/80 px-4 py-2.5 text-sm font-semibold text-[#1f1914] shadow ring-1 ring-black/5 backdrop-blur hover:bg-white">
          {t.open}
        </a>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t.close}
        className="absolute right-4 top-4 z-50 grid size-11 place-items-center rounded-full bg-white/80 text-[#1f1914] shadow ring-1 ring-black/5 backdrop-blur hover:bg-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** Место для окна чека в макете сайта: показывается, когда заказ оформлен (из корзины-панели и со страницы /korzina) */
export function OrderReceiptHost() {
  const r = useSyncExternalStore(receiptPopup.subscribe, receiptPopup.get, () => null);
  return r ? <OrderReceipt receipt={r} onClose={receiptPopup.close} /> : null;
}
