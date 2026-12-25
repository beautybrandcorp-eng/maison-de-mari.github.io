import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AromaList } from "@/components/ui/aroma-list";
import { CatalogPage } from "@/components/ui/catalog-page";
import { aromas } from "@/data/aromas";
import { BRAND_CHIPS, TOPIC_CHIPS, TOPICS } from "@/data/catalog";
import { OG_IMAGE } from "@/lib/site";

/** Страница под частый запрос: распив, женские, мужские, нишевые, ванильные духи… (тексты — data/catalog.ts) */
export function generateStaticParams() {
  return TOPICS.map((t) => ({ topic: t.slug }));
}
export const dynamicParams = false;

type Props = { params: Promise<{ topic: string }> };
const find = async (p: Props["params"]) => {
  const { topic } = await p;
  return TOPICS.find((t) => t.slug === topic);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await find(params);
  if (!t) return {};
  const { title, description } = t;
  const url = `/duhi/${t.slug}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Maison De Mari", locale: "ru_RU", type: "website", images: [OG_IMAGE] },
  };
}

export default async function TopicPage({ params }: Props) {
  const t = await find(params);
  if (!t) notFound();
  const path = `/duhi/${t.slug}/`;
  return (
    <CatalogPage
      path={path}
      crumbs={[{ href: "/aromaty/", label: "Ароматы" }]}
      eyebrow={t.eyebrow}
      h1={t.h1}
      text={t.text}
      items={aromas.filter(t.has)}
      more={[
        { title: "Ещё подборки", items: TOPIC_CHIPS.filter((c) => c.href !== path) },
        { title: "Бренды", items: BRAND_CHIPS },
      ]}
    >
      <AromaList page={{ topic: t.slug }} />
    </CatalogPage>
  );
}
