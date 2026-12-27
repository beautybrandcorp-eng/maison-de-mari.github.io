import type { Metadata } from "next";
import { PHOTO } from "@/data/photos";
import { notFound } from "next/navigation";
import { PerfumeShelf } from "@/components/ui/perfume-shelf";
import { aromas, getAroma } from "@/data/aromas";
import { brandSlug } from "@/data/catalog";
import { JsonLd } from "@/components/ui/json-ld";
import { ProductLd } from "@/components/ui/product-ld";
import { SITE } from "@/lib/site";

/** 225000 → «225 000 сум», как на витрине (форматтер корзины — клиентский, здесь сервер) */
const sum = (n: number) => `${n.toLocaleString("ru-RU").replace(/\s/g, " ")} сум`;

/** Своя страница у каждого аромата: та же витрина-полки, но окно аромата открыто сразу — этой ссылкой делятся */
export function generateStaticParams() {
  return aromas.map((a) => ({ slug: a.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const a = getAroma(slug);
  if (!a) return {};
  // в поиске люди пишут «бренд + название» и «распив / купить в Ташкенте» — это в начале заголовка и описания
  const title = `${a.brand} ${a.name} — распив и флакон в Ташкенте · Maison De Mari`;
  const from = a.ask || a.usd ? null : Math.min(...(a.variants ?? [{ label: "10 ml", price: a.price }]).map((v) => v.price));
  const offer = from
    ? `распив ${(a.variants ?? [{ label: "10 ml" }]).map((v) => v.label.replace(" ml", "")).join(" и ")} мл от ${sum(from)}`
    : a.usd
      ? `полный флакон в наличии`
      : `цена по запросу`;
  const description = `${a.brand} ${a.name} в Ташкенте: ${offer}, доставка по городу. ${a.description.ru}`;
  const image = PHOTO.has(slug) ? `/photos/${slug}.webp` : `/models/${slug}-front.webp`;
  return {
    title,
    description,
    alternates: { canonical: `/aromaty/${slug}/` },
    openGraph: { title, description, url: `/aromaty/${slug}/`, siteName: "Maison De Mari", locale: "ru_RU", type: "website", images: [{ url: image, alt: `${a.brand} ${a.name}` }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function AromaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = getAroma(slug);
  if (!a) notFound();
  const url = `${SITE}/aromaty/${slug}/`;
  return (
    <main id="main" tabIndex={-1} className="pt-10 outline-none sm:pt-14">
      <ProductLd a={a} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Бренды", item: `${SITE}/brendy/` },
            { "@type": "ListItem", position: 2, name: a.brand, item: `${SITE}/brendy/${brandSlug(a.brand)}/` },
            { "@type": "ListItem", position: 3, name: a.name, item: url },
          ],
        }}
      />
      <PerfumeShelf initial={slug} />
    </main>
  );
}
