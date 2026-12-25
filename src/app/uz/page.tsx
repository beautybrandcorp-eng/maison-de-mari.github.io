import type { Metadata } from "next";
import { LangPage } from "@/components/ui/lang-page";
import { LANGS, OG_IMAGE } from "@/lib/site";

const title = "Maison De Mari — Toshkentdagi parfyumeriya butigi | Atirlar";
const description = "Toshkentda atir do‘koni: Louis Vuitton, Creed, Tom Ford, Chanel, Dior va boshqa brendlar. 5 va 10 ml quyma atirlar, to‘liq flakonlar, shahar bo‘ylab yetkazib berish.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/uz/", languages: LANGS },
  openGraph: { title, description, url: "/uz/", siteName: "Maison De Mari", locale: "uz_UZ", type: "website", images: [OG_IMAGE] },
};

export default function Uz() {
  return (
    <LangPage
      t={{
        lang: "uz",
        eyebrow: "Maison De Mari",
        h1: "Toshkentdagi parfyumeriya butigi",
        intro: [
          "Maison De Mari — Toshkentdagi atir do‘koni. Bizda mashhur moda uylari va nish brendlarning ayollar, erkaklar va uniseks atirlari bor: Louis Vuitton, Creed, Tom Ford, Maison Francis Kurkdjian, Chanel, Dior va boshqalar.",
          "Atirni avval 5 yoki 10 ml hajmda olib, bir necha kun sinab ko‘rishingiz yoki to‘liq flakonga buyurtma berishingiz mumkin.",
        ],
        howTitle: "Qanday buyurtma beriladi",
        how: [
          "Atirni va hajmni tanlang: 5 yoki 10 ml, yoki to‘liq flakon.",
          "Savatga qo‘shing va buyurtmani rasmiylashtiring.",
          "Menejer Telegram orqali javob beradi: mavjudligi, yetkazib berish va to‘lovni tasdiqlaydi. Toshkent bo‘ylab yetkazib beramiz.",
        ],
        storesTitle: "Do‘konlarimiz",
        addresses: ["C-5, Sharof Rashidov shoh ko‘chasi, 60", "C-1, Buyuk Ipak Yo‘li ko‘chasi, 26"],
        daily: "Har kuni",
        write: "Telegram orqali yozish",
        aromasTitle: "Atirlar",
        aromasText: "Narxlar va notalar har bir atirning sahifasida ko‘rsatilgan.",
        brandsTitle: "Brendlar",
      }}
    />
  );
}
