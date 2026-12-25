import type { Metadata, Viewport } from "next";
import { Gilda_Display, Jost, Pinyon_Script, Tinos } from "next/font/google";
import "./globals.css";
import { SiteRelief } from "@/components/ui/relief-paper";
import { SiteNav } from "@/components/ui/site-nav";
import { MobileTabBar } from "@/components/ui/mobile-tabbar";
import { Snow } from "@/components/ui/snow";
import { HeadingSmear } from "@/components/ui/heading-smear";
import { SiteFooter } from "@/components/ui/site-footer";
import { CartDrawer } from "@/components/ui/cart-drawer";
import { OrderReceiptHost } from "@/components/ui/order-receipt";
import { JsonLd } from "@/components/ui/json-ld";
import { OG_IMAGE, SITE } from "@/lib/site";

const jost = Jost({ subsets: ["latin", "cyrillic"], variable: "--font-jost", display: "swap" });
// заголовки — классический Times (как PS Times на immersive-g.com): системный Times New Roman, а где его нет (Android) — Tinos
const serif = Tinos({ subsets: ["latin", "cyrillic"], weight: "400", variable: "--font-tinos", display: "swap", preload: false });
// буквы гипсовой монограммы MDM в конце страниц — только латиница, грузится, когда до неё дошли
const gilda = Gilda_Display({ subsets: ["latin"], weight: "400", variable: "--font-gilda", display: "swap", preload: false });
const script = Pinyon_Script({ subsets: ["latin"], weight: "400", variable: "--font-pinyon", display: "swap" });

export const metadata: Metadata = {
  // адрес сайта — для полных ссылок в превью (Telegram, WhatsApp)
  metadataBase: new URL(SITE),
  // подтверждение владельца сайта в Google Search Console — не удалять, иначе доступ пропадёт
  verification: { google: "j-tRbOK3fvKBRET_rCABsSx-o2VrKNq1IsT43y7wqkY" },
  // заголовок и описание в поиске Google и Яндекса: словами, которыми ищут
  title: "Maison De Mari — парфюмерия и распив духов в Ташкенте",
  description:
    "Парфюмерный бутик в Ташкенте: распив духов 5 и 10 мл и полные флаконы под заказ — Louis Vuitton, Creed, Tom Ford, Maison Francis Kurkdjian, Orto Parisi и другие. Доставка по Ташкенту.",
  openGraph: {
    title: "Maison De Mari — парфюмерный бутик в Ташкенте",
    description: "Распив 5 и 10 мл и полные флаконы. Любовь нельзя увидеть — её можно только почувствовать. Как аромат.",
    url: "/",
    siteName: "Maison De Mari",
    locale: "ru_RU",
    type: "website",
    // превью ссылки — стол витрины с флаконами; страницы со своим openGraph добавляют её сами
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
};

export const viewport: Viewport = {
  themeColor: "#f1efea",
  width: "device-width",
  initialScale: 1,
  // под «чёлкой» и домашней полоской iPhone: нижняя панель берёт отступ из env(safe-area-inset-bottom)
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${jost.variable} ${serif.variable} ${script.variable} ${gilda.variable}`} suppressHydrationWarning>
      <body>
        {/* для поисковиков: бутик в Ташкенте, заказы в Telegram */}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Store",
            name: "Maison De Mari",
            description: "Парфюмерный бутик в Ташкенте: распив 5 и 10 мл и полные флаконы под заказ.",
            url: `${SITE}/`,
            logo: `${SITE}/icon-512.png`,
            image: `${SITE}${OG_IMAGE.url}`,
            address: { "@type": "PostalAddress", addressLocality: "Ташкент", addressCountry: "UZ" },
            areaServed: "Ташкент",
            sameAs: ["https://t.me/Maisondemari"],
          }}
        />
        {/* фон сайта (кроме 3D-витрины) — бумага с гипсовым рельефом (розы и жасмин, лаванда и пионы, ирисы и роза) */}
        <SiteRelief />
        {/* с клавиатуры: первым Tab — сразу к содержимому, мимо меню */}
        <a
          href="#main"
          className="sr-only rounded-full bg-card px-5 py-3 text-sm text-ink shadow-lg ring-1 ring-gold/40 focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]"
        >
          Перейти к содержимому
        </a>
        <SiteNav />
        {children}
        {/* подвал: гипсовый барельеф MDM, как заказать, доставка, контакты */}
        <SiteFooter />
        {/* телефон: нижняя панель вкладок (главная, ароматы, поиск, избранное, корзина) */}
        <MobileTabBar />
        <Snow />
        {/* корзина — панель справа, открывается из меню и из окна аромата */}
        <CartDrawer />
        {/* после заказа — принтер печатает чек с QR для обмена и возврата */}
        <OrderReceiptHost />
        <HeadingSmear />
      </body>
    </html>
  );
}
