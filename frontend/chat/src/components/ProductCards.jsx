import "./merchant.css";
import {useLocale} from "../locale";

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export default function ProductCards({ products }) {
  const {strings:t}=useLocale();
  if (!Array.isArray(products) || !products.length) return null;
  return <section className="merchant-products" aria-label={t.productTitle}>
    <strong>{t.productTitle}</strong>
    <small>{t.productNote}</small>
    {products.slice(0, 3).map(p => <article key={p.sku}>
      {safeUrl(p.image_url) && <img src={safeUrl(p.image_url)} alt="" referrerPolicy="no-referrer" />}
      <span dir="auto">{p.name}</span>
      <span>{t.dir === "rtl" ? <bdi dir="ltr">{p.price_mad} MAD</bdi> : `${p.price_mad} MAD`} · {p.stock > 0 ? t.inStock : t.outStock}</span>
      {safeUrl(p.product_url) && <a href={safeUrl(p.product_url)} target="_blank" rel="noreferrer noopener">{t.view}</a>}
    </article>)}
  </section>;
}
