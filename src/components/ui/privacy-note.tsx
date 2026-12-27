import Link from "next/link";

const BEFORE = {
  order: "Отправляя заказ, вы соглашаетесь на ",
  review: "Имя и текст увидят посетители сайта. Отправляя отзыв, вы соглашаетесь на ",
};

/** Строка согласия у кнопки. Правила открываются в новой вкладке, чтобы не потерять заполненную форму */
export function PrivacyNote({ kind, className = "" }: { kind: keyof typeof BEFORE; className?: string }) {
  return (
    <p className={`text-[12px] leading-snug text-balance text-soft ${className}`}>
      {BEFORE[kind]}
      <Link href="/dannye/" target="_blank" prefetch={false} className="underline decoration-gold/50 underline-offset-2 transition-colors hover:text-ink">
        обработку персональных данных
      </Link>
      .
    </p>
  );
}
