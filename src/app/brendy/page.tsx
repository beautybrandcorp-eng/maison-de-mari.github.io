import type { Metadata } from "next";
import { CatalogPage, Chips } from "@/components/ui/catalog-page";
import { BRAND_CHIPS, BRAND_PAGES, TOPIC_CHIPS } from "@/data/catalog";
import { OG_IMAGE } from "@/lib/site";

const title = "Бренды духов в Ташкенте: Creed, Tom Ford, Chanel, Dior · Maison De Mari";
const description = `${BRAND_PAGES.length} парфюмерных брендов в бутике Maison De Mari, Ташкент: Louis Vuitton, Creed, Tom Ford, Chanel, Dior, Byredo, Amouage, Hermès и другие. Распив и флаконы.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/brendy/" },
  openGraph: { title, description, url: "/brendy/", siteName: "Maison De Mari", locale: "ru_RU", type: "website", images: [OG_IMAGE] },
};

/** Все бренды бутика — ссылки на их страницы */
export default function Brands() {
  return (
    <CatalogPage
      path="/brendy/"
      crumbs={[]}
      eyebrow={`${BRAND_PAGES.length} домов парфюмерии`}
      h1="Бренды духов в Ташкенте"
      text={["Известные дома моды и нишевая парфюмерия. Выберите бренд — на его странице все ароматы, ноты и цены."]}
      more={[{ title: "Или выберите по характеру", items: TOPIC_CHIPS }]}
    >
      <Chips items={BRAND_CHIPS} className="mx-auto mt-12 max-w-[900px]" />
    </CatalogPage>
  );
}
