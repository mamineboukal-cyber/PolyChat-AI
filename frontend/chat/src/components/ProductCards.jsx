import "./merchant.css";

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export default function ProductCards({ products }) {
  if (!Array.isArray(products) || !products.length) return null;
  return <section className="merchant-products" aria-label="Related catalog products">
    <strong>Related catalog products</strong>
    <small>Catalog snapshot when loaded; availability may change.</small>
    {products.slice(0, 3).map(p => <article key={p.sku}>
      {safeUrl(p.image_url) && <img src={safeUrl(p.image_url)} alt="" referrerPolicy="no-referrer" />}
      <span>{p.name}</span>
      <span>{p.price_mad} MAD · {p.stock > 0 ? "In stock" : "Out of stock"}</span>
      {safeUrl(p.product_url) && <a href={safeUrl(p.product_url)} target="_blank" rel="noreferrer noopener">View product</a>}
    </article>)}
  </section>;
}
