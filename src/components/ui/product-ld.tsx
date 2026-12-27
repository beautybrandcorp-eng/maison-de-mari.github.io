"use client";

import { photoSrc } from "@/data/photos";
import { type AromaWithImages } from "@/data/aromas";
import { buyOptions } from "@/lib/buy";
import { useHidden, useLiveAroma } from "@/lib/live";
import { RETURNS, SITE } from "@/lib/site";
import { JsonLd } from "./json-ld";

/**
 * Товар для Google: те же варианты и цены, что в окне аромата (распив в сумах, флакон в долларах; «по запросу» — без цены).
 * В готовой странице — данные из кода, в браузере (его видит и Google) — с правками из админки: цена и «нет в наличии».
 * shippingDetails нет намеренно: Google требует точную цену доставки, а она каждый раз разная.
 */
export function ProductLd({ a: base }: { a: AromaWithImages }) {
  const a = useLiveAroma(base);
  const hidden = useHidden();
  if (hidden.has(a.slug)) return null;
  const url = `${SITE}/aromaty/${a.slug}/`;
  const offers = buyOptions(a)
    .filter((o) => !o.item.ask)
    .map((o) => ({
      "@type": "Offer",
      name: o.title.replace(" · ", " "),
      price: o.item.usd ?? o.item.price,
      priceCurrency: o.item.usd ? "USD" : "UZS",
      availability: `https://schema.org/${a.soldOut ? "OutOfStock" : "InStock"}`,
      url,
      seller: { "@id": `${SITE}/#org` },
      hasMerchantReturnPolicy: RETURNS,
    }));
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "Product",
        name: `${a.brand} ${a.name}`,
        brand: { "@type": "Brand", name: a.brand },
        description: a.description.ru,
        image: `${SITE}${photoSrc(a.slug)}`,
        url,
        ...(offers.length ? { offers } : {}),
      }}
    />
  );
}
