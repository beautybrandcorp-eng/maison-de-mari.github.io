import type { Metadata } from "next";
import { LangPage } from "@/components/ui/lang-page";
import { LANGS, OG_IMAGE } from "@/lib/site";

const title = "Maison De Mari — perfume boutique in Tashkent";
const description = "Perfume shop in Tashkent, Uzbekistan: Louis Vuitton, Creed, Tom Ford, Chanel, Dior and niche houses. 5 and 10 ml decants, full bottles, two stores and city delivery.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/en/", languages: LANGS },
  openGraph: { title, description, url: "/en/", siteName: "Maison De Mari", locale: "en_US", type: "website", images: [OG_IMAGE] },
};

export default function En() {
  return (
    <LangPage
      t={{
        lang: "en",
        eyebrow: "Maison De Mari",
        h1: "Perfume boutique in Tashkent",
        intro: [
          "Maison De Mari is a perfume shop in Tashkent, Uzbekistan. We carry fragrances for women and men from fashion and niche houses: Louis Vuitton, Creed, Tom Ford, Maison Francis Kurkdjian, Chanel, Dior and more.",
          "Try a scent as a 5 or 10 ml decant first, or order a full bottle.",
        ],
        howTitle: "How to order",
        how: [
          "Choose a fragrance and a size: a 5 or 10 ml decant, or a full bottle.",
          "Add it to the cart and place the order.",
          "Our manager replies in Telegram to confirm availability, delivery within Tashkent and payment.",
        ],
        storesTitle: "Our stores",
        addresses: ["C-5, Sharof Rashidov Avenue, 60", "C-1, Buyuk Ipak Yuli Street, 26"],
        daily: "Daily",
        write: "Message us on Telegram",
        aromasTitle: "Fragrances",
        aromasText: "Prices and notes are on each fragrance page (in Russian).",
        brandsTitle: "Brands",
      }}
    />
  );
}
