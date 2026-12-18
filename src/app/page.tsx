import type { Metadata } from "next";
import { HomeHero } from "@/components/ui/home-hero";
import { FamilyShelf } from "@/components/ui/family-shelf";
import { BrandWall } from "@/components/ui/brand-wall";
import { SectionHead } from "@/components/ui/section-head";
import { Stores } from "@/components/ui/stores";
import { MANAGERS_TEXT } from "@/lib/contacts";

/**
 * Главная — обычная страница бутика: первый экран (слоган, кнопки, арка с кадром 3D-витрины),
 * как заказать в три шага, бренды бутика, выбор по семейству ароматов и магазины в Ташкенте.
 * 3D-витрина — отдельная страница /vitrina, все полки — /aromaty.
 */
// заголовок и описание — из layout.tsx; здесь только главный адрес страницы для поисковиков
export const metadata: Metadata = { alternates: { canonical: "/" } };

const STEPS = [
  { t: "Выберите аромат", d: "Загляните в каталог или на 3D-витрину — у каждого флакона указаны ноты, описание и цена." },
  { t: "Выберите объём", d: "Распив 5 или 10 мл — или полный флакон." },
  { t: "Отправьте заказ", d: `Корзина соберёт сообщение менеджеру в Telegram — ${MANAGERS_TEXT}. Он подтвердит наличие, доставку и оплату.` },
];

export default function Home() {
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <HomeHero />

      {/* как заказать */}
      <section aria-labelledby="how-title" className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8 sm:py-24">
        <SectionHead id="how-title" eyebrow="Три простых шага" title="Как заказать" />
        {/* на телефоне — компактные строки (номер слева), с планшета — три арки */}
        <ol className="mt-12 grid gap-3 sm:mt-14 sm:grid-cols-3 sm:gap-8">
          {STEPS.map((s, i) => (
            <li
              key={s.t}
              className="grid grid-cols-[3.25rem_1fr] items-start gap-x-4 rounded-2xl bg-card/70 px-5 py-5 ring-1 ring-ink/[0.06] backdrop-blur-[2px] sm:block sm:rounded-t-[999px] sm:rounded-b-3xl sm:px-7 sm:pb-9 sm:pt-14 sm:text-center"
            >
              <span aria-hidden className="row-span-2 font-serif text-[38px] italic leading-none text-gold sm:text-[44px]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-serif text-[21px] leading-tight text-ink sm:mt-5 sm:text-[24px]">{s.t}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-soft sm:mx-auto sm:mt-3 sm:max-w-[18rem]">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* бренды — плитки с монограммами, по нажатию ароматы бренда */}
      <BrandWall />

      {/* выбор по семейству: арки-ниши, под ними ароматы выбранного */}
      <FamilyShelf />

      {/* магазины в Ташкенте: адреса, карта и маршрут, часы работы, позвонить */}
      <Stores />
    </main>
  );
}
