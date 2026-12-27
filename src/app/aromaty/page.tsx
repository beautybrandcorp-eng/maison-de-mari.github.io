import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";
import { PerfumeShelf } from "@/components/ui/perfume-shelf";

export const metadata: Metadata = {
  title: "Все духи и ароматы — распив 5 и 10 мл в Ташкенте · Maison De Mari",
  description:
    "Каталог парфюмерии бутика по настроениям: цветочные, гурманские, древесные и свежие ароматы. Распив духов 5 и 10 мл и полные флаконы в наличии, доставка по Ташкенту.",
  alternates: { canonical: "/aromaty/" },
  openGraph: {
    title: "Все ароматы — Maison De Mari",
    description: "Полки бутика по настроениям: цветочные, гурманские, древесные и свежие ароматы.",
    url: "/aromaty/",
    siteName: "Maison De Mari",
    locale: "ru_RU",
    type: "website",
    images: [OG_IMAGE],
  },
};

/** Все ароматы бутика — стеклянные полки по настроениям (отдельно от 3D-витрины, чтобы главная была лёгкой) */
export default function Aromas() {
  return (
    <main id="main" tabIndex={-1} className="pt-10 outline-none sm:pt-14">
      <PerfumeShelf />
    </main>
  );
}
