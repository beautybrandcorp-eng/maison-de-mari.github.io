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
import { CHANNEL_TG, PHONE, STORES } from "@/lib/contacts";
import { OG_IMAGE, SITE, RETURNS } from "@/lib/site";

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
  title: "Maison De Mari — парфюмерный бутик в Ташкенте: духи и распив",
  description:
    "Парфюмерный бутик Maison De Mari в Ташкенте: распив духов 5 и 10 мл и полные флаконы в наличии — Louis Vuitton, Creed, Tom Ford, Maison Francis Kurkdjian, Orto Parisi и другие. Доставка по Ташкенту.",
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

/** минуты от полуночи → «10:00» */
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${jost.variable} ${serif.variable} ${script.variable} ${gilda.variable}`} suppressHydrationWarning>
      <body>
        {/* для поисковиков: имя сайта (и как его ещё пишут), бутик и два магазина с адресами, часами и телефоном */}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", "@id": `${SITE}/#site`, url: `${SITE}/`, name: "Maison De Mari", alternateName: ["Maison de Mari Tashkent", "Мезон де Мари", "MDM"], inLanguage: "ru", publisher: { "@id": `${SITE}/#org` } },
              {
                "@type": "Organization",
                "@id": `${SITE}/#org`,
                name: "Maison De Mari",
                alternateName: "Мезон де Мари",
                description: "Парфюмерный бутик в Ташкенте: распив 5 и 10 мл и полные флаконы в наличии.",
                url: `${SITE}/`,
                logo: `${SITE}/icon-512.png`,
                image: `${SITE}${OG_IMAGE.url}`,
                telephone: PHONE,
                sameAs: [CHANNEL_TG],
                hasMerchantReturnPolicy: RETURNS,
              },
              ...STORES.map((s, i) => ({
                "@type": "Store",
                "@id": `${SITE}/#store-${i + 1}`,
                name: `Maison De Mari — парфюмерный бутик, ${s.badge}`,
                url: `${SITE}/`,
                image: `${SITE}${OG_IMAGE.url}`,
                telephone: PHONE,
                parentOrganization: { "@id": `${SITE}/#org` },
                address: { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Ташкент", addressCountry: "UZ" },
                areaServed: "Ташкент",
                openingHoursSpecification: {
                  "@type": "OpeningHoursSpecification",
                  dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
                  opens: hhmm(s.hours[0]),
                  closes: hhmm(s.hours[1]),
                },
              })),
            ],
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
        {/* после заказа — принтер печатает чек с QR для обмена */}
        <OrderReceiptHost />
        <HeadingSmear />
      </body>
    </html>
  );
}
