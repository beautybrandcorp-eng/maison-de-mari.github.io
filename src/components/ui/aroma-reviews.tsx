"use client";

import { useId, useState } from "react";
import { PrivacyNote } from "./privacy-note";
import { reviewWord, reviewsEnabled, submitReview, type SiteReview } from "@/lib/reviews";

const STAR = "M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8L12 2.8z";
const TG_USER = "Maisondemari";

/** Звёзды оценки (дробная — частично закрашена) */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const id = useId();
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`Оценка ${value.toFixed(1).replace(".", ",")} из 5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
            <defs>
              <linearGradient id={`${id}-${i}`}>
                <stop offset={`${fill * 100}%`} stopColor="var(--color-gold)" />
                <stop offset={`${fill * 100}%`} stopColor="color-mix(in srgb, var(--color-ink) 14%, transparent)" />
              </linearGradient>
            </defs>
            <path d={STAR} fill={`url(#${id}-${i})`} />
          </svg>
        );
      })}
    </span>
  );
}

/**
 * Отзывы в окне аромата: средняя оценка, опубликованные отзывы и форма «Написать отзыв».
 * Новый отзыв уходит на проверку в админку (раздел «Отзывы») и появляется после публикации.
 */
export function AromaReviews({ slug, title, list, failed }: { slug: string; title: string; list: SiteReview[] | null; failed: boolean }) {
  const [writing, setWriting] = useState(false);
  const [sent, setSent] = useState<"" | "base" | "tg">("");
  const avg = list && list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;

  return (
    <div className="space-y-5">
      {list === null ? (
        <div className="h-16 animate-pulse rounded-2xl bg-ink/[0.04]" aria-hidden />
      ) : list.length ? (
        <>
          <div className="flex items-center gap-3">
            <span className="font-serif text-[2rem] leading-none tabular-nums text-ink">{avg.toFixed(1).replace(".", ",")}</span>
            <span>
              <Stars value={avg} size={16} />
              <span className="block text-[12px] text-soft">
                {list.length} {reviewWord(list.length)}
              </span>
            </span>
          </div>
          <ul className="space-y-4">
            {list.map((r) => (
              <li key={r.id} className="border-t border-ink/[0.07] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stars value={r.rating} />
                  <span className="text-[12px] text-soft">{new Date(r.created_at).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-ink/85">{r.text}</p>
                <p className="mt-1.5 text-[12px] font-medium uppercase tracking-[0.2em] text-soft">{r.name}</p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>{failed ? "Не получилось загрузить отзывы. Обновите страницу чуть позже." : "Отзывов пока нет — расскажите первыми, как вам этот аромат."}</p>
      )}

      {sent ? (
        <p role="status" className="rounded-2xl bg-card px-5 py-4 text-ink ring-1 ring-gold/30">
          {sent === "base" ? "Спасибо! Отзыв появится на сайте после проверки." : "Спасибо! Отправьте сообщение в Telegram — менеджер опубликует отзыв."}
        </p>
      ) : writing ? (
        <ReviewForm slug={slug} title={title} onSent={setSent} onCancel={() => setWriting(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setWriting(true)}
          className="inline-flex h-11 items-center rounded-full px-6 text-[11px] font-medium uppercase tracking-[0.24em] text-ink ring-1 ring-ink/15 transition-colors hover:ring-gold/60"
        >
          Написать отзыв
        </button>
      )}
    </div>
  );
}

function ReviewForm({ slug, title, onSent, onCancel }: { slug: string; title: string; onSent: (how: "base" | "tg") => void; onCancel: () => void }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [trap, setTrap] = useState(""); // поле-ловушка для ботов, человеку не видно
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const group = useId();
  const shown = hover || rating;
  const field = (bad?: string) =>
    `mt-2 block w-full rounded-xl bg-night px-4 text-[16px] text-ink ring-1 outline-none transition-shadow placeholder:text-soft/60 focus:ring-2 ${bad ? "ring-[#b4533a] focus:ring-[#b4533a]" : "ring-ink/12 focus:ring-gold"}`;
  const label = "block text-[11px] font-medium uppercase tracking-[0.22em] text-soft";

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!rating) err.rating = "Поставьте оценку от 1 до 5";
    if (!name.trim()) err.name = "Как вас подписать?";
    if (text.trim().length < 3) err.text = "Напишите пару слов об аромате";
    setErrors(err);
    if (Object.keys(err).length || trap) return;
    if (!reviewsEnabled) {
      const msg = `Отзыв с сайта Maison De Mari\n${title}\nОценка: ${"★".repeat(rating)}${"☆".repeat(5 - rating)} (${rating}/5)\nИмя: ${name.trim()}\n\n${text.trim()}`;
      window.open(`https://t.me/${TG_USER}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
      onSent("tg");
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await submitReview({ slug, name: name.trim(), rating, text: text.trim() });
      onSent("base");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} noValidate className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-ink/[0.07]">
      <fieldset>
        <legend className={label}>Оценка</legend>
        <div className="mt-2 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-0.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-gold" onMouseEnter={() => setHover(n)}>
              <input type="radio" name={group} value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={`${n} из 5`} />
              <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden className={`transition-transform duration-150 ${shown >= n ? "scale-110" : ""}`}>
                <path d={STAR} fill={shown >= n ? "var(--color-gold)" : "color-mix(in srgb, var(--color-ink) 14%, transparent)"} />
              </svg>
            </label>
          ))}
        </div>
        {errors.rating ? <p className="mt-1.5 text-[13px] text-[#a3452e]">{errors.rating}</p> : null}
      </fieldset>
      <div>
        <label htmlFor={`rv-name-${slug}`} className={label}>
          Имя
        </label>
        <input id={`rv-name-${slug}`} className={`${field(errors.name)} h-12`} autoComplete="given-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
        {errors.name ? <p className="mt-1.5 text-[13px] text-[#a3452e]">{errors.name}</p> : null}
      </div>
      <div>
        <label htmlFor={`rv-text-${slug}`} className={label}>
          Отзыв
        </label>
        <textarea
          id={`rv-text-${slug}`}
          className={`${field(errors.text)} min-h-28 resize-y py-3`}
          maxLength={1500}
          placeholder="Как раскрывается, сколько держится, куда носите"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={!!errors.text}
        />
        {errors.text ? <p className="mt-1.5 text-[13px] text-[#a3452e]">{errors.text}</p> : null}
      </div>
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={trap} onChange={(e) => setTrap(e.target.value)} />
      {failed ? (
        <p role="alert" className="text-[13px] text-[#a3452e]">
          Не получилось отправить. Проверьте интернет и попробуйте ещё раз.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="h-12 rounded-full bg-ink px-8 text-[11px] font-medium uppercase tracking-[0.24em] text-night transition-opacity disabled:opacity-50">
          {busy ? "Отправляем…" : "Отправить отзыв"}
        </button>
        <button type="button" onClick={onCancel} className="h-12 px-3 text-[13px] text-soft transition-colors hover:text-ink">
          Отмена
        </button>
      </div>
      <div className="space-y-1">
        <p className="text-[12px] text-soft">Отзыв появится на сайте после проверки.</p>
        <PrivacyNote kind="review" />
      </div>
    </form>
  );
}
