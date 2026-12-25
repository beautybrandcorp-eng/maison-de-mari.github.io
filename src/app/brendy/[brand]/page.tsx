import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AromaList } from "@/components/ui/aroma-list";
import { plural } from "@/components/ui/plural";
import { CatalogPage } from "@/components/ui/catalog-page";
import { BRAND_CHIPS, BRAND_PAGES, TOPICS, type BrandPage } from "@/data/catalog";
import { photoSrc } from "@/data/photos";

/** Страница бренда: «духи Creed в Ташкенте» — все его ароматы в бутике, с нотами и ценами */
export function generateStaticParams() {
  return BRAND_PAGES.map((b) => ({ brand: b.slug }));
}
export const dynamicParams = false;

type Props = { params: Promise<{ brand: string }> };
const find = async (p: Props["params"]) => {
  const { brand } = await p;
  return BRAND_PAGES.find((b) => b.slug === brand);
};
/** что продаём у бренда: распив, флаконы или и то и другое */
const ways = (b: BrandPage) => {
  const { has } = TOPICS.find((t) => t.slug === "raspiv")!;
  const some = b.items.some(has);
  return some && b.items.some((a) => !has(a) || a.bottle) ? "распив и флаконы" : some ? "распив 5 и 10 мл" : b.items.some((a) => a.usd || a.bottle || a.ask) ? "флаконы под заказ" : "полные флаконы";
};
const names = (b: BrandPage) => b.items.map((a) => a.name).join(", ");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await find(params);
  if (!b) return {};
  const title = `Духи ${b.name === "YSL" ? "Yves Saint Laurent" : b.name} в Ташкенте — ${ways(b)}, цена · Maison De Mari`;
  const description = `${b.name}${b.ru ? ` (${b.ru})` : ""} в парфюмерном бутике Maison De Mari, Ташкент: ${names(b)}. Ноты, цены, доставка по городу и магазины.`;
  const url = `/brendy/${b.slug}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Maison De Mari", locale: "ru_RU", type: "website", images: [{ url: photoSrc(b.items[0].slug), alt: `${b.name} ${b.items[0].name}` }] },
  };
}

export default async function Brand({ params }: Props) {
  const b = await find(params);
  if (!b) notFound();
  const n = b.items.length;
  return (
    <CatalogPage
      path={`/brendy/${b.slug}/`}
      crumbs={[{ href: "/brendy/", label: "Бренды" }]}
      eyebrow={b.ru ?? "Парфюмерный дом"}
      h1={`Духи ${b.name} в Ташкенте`}
      text={[
        `В бутике Maison De Mari — ${n} ${plural(n)} ${b.name}: ${names(b)}.`,
        ways(b) === "флаконы под заказ"
          ? "Наличие, цену и срок привоза флакона менеджер подтвердит в Telegram. Доставка — по Ташкенту."
          : ways(b) === "полные флаконы"
          ? "Наличие менеджер подтвердит в Telegram. Забрать можно в магазине или заказать доставку по Ташкенту."
          : "Начать можно с распива: 5 или 10 мл хватит, чтобы поносить аромат несколько дней. Заказ — на сайте или в магазине, доставка — по Ташкенту.",
      ]}
      items={b.items}
      more={[{ title: "Другие бренды", items: BRAND_CHIPS.filter((c) => c.label !== b.name) }]}
    >
      <AromaList page={{ brand: b.slug }} details />
    </CatalogPage>
  );
}
