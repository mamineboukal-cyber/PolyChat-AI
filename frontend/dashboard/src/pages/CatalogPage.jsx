import { useEffect, useRef, useState } from "react";
import PageTitle from "../components/PageTitle";
import ConfirmDialog from "../components/ConfirmDialog";
import { listProducts, createProduct, updateProduct, deleteProduct, previewImport, confirmImport } from "../catalogApi";
import "./CatalogPage.css";

const empty = { sku: "", name: "", category: "", price_mad: "", stock: "", color: "", warranty_months: "", description: "", image_url: "", product_url: "" };
const fields = [
  ["sku", "SKU"], ["name", "Product name"], ["category", "Category"], ["price_mad", "Price (MAD)", "number"],
  ["stock", "Stock", "number"], ["color", "Color(s)"], ["warranty_months", "Warranty (months)", "number"],
  ["image_url", "Image URL (optional)", "url"], ["product_url", "Product URL (optional)", "url"],
];

export default function CatalogPage() {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [preview, setPreview] = useState(null);
  const [csv, setCsv] = useState("");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const request = useRef(0);
  useEffect(() => {
    const id = ++request.current;
    listProducts({ search, category, stock }).then(result => {
      if (id === request.current) { setData(result); setError(null); }
    }).catch(e => { if (id === request.current) setError(e.message); });
    return () => { request.current++; };
  }, [search, category, stock, reload]);
  function open(p) {
    setEditing(p ? p.sku : ""); setForm(p ? { ...empty, ...p, image_url: p.image_url ?? "", product_url: p.product_url ?? "" } : { ...empty });
    setError(null);
  }
  async function run(action, message, done = () => {}) {
    setBusy(true); setError(null); setNotice("");
    try { await action(); done(); setNotice(message); setReload(n => n + 1); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function save(e) {
    e.preventDefault();
    const product = { ...form, price_mad: Number(form.price_mad), stock: Number(form.stock), warranty_months: Number(form.warranty_months) };
    await run(() => editing ? updateProduct(editing, product) : createProduct(product), "Product saved.", () => setEditing(null));
  }
  async function chooseFile(file) {
    setPreview(null); setCsv(""); setNotice(""); setError(null);
    if (!file) return;
    if (file.size > 2_000_000) { setError("CSV exceeds 2 MB limit."); return; }
    setBusy(true);
    try { const text = await file.text(); const result = await previewImport(text); setCsv(text); setPreview(result); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="catalog-page">
    <PageTitle>Catalog manager</PageTitle>
    <p className="catalog-description">Manage the products and factual prices, stock and details used by the chatbot.</p>
    {error && <div className="catalog-alert" role="alert">{error}</div>}
    {notice && <p role="status">{notice}</p>}
    <div className="catalog-panel catalog-toolbar">
      <label>Search products<input value={search} onChange={e => setSearch(e.target.value)} placeholder="SKU, name or category" /></label>
      <label>Category<select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{data?.categories.map(c => <option key={c}>{c}</option>)}</select></label>
      <label>Stock<select value={stock} onChange={e => setStock(e.target.value)}><option value="">All stock</option><option value="in">In stock</option><option value="out">Out of stock</option></select></label>
      <button className="btn btn--primary" disabled={busy} onClick={() => open(null)}>Add product</button>
    </div>
    <div className="catalog-panel"><h2>Import CSV</h2><p>Required columns: sku, name, category, price_mad, stock, color, warranty_months, description. Optional: image_url, product_url. Existing products are updated by SKU; unlisted products are retained. Absent optional URL columns preserve existing links; blank URL cells clear those links.</p>
      <label>Choose CSV to preview<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {preview && <div className="catalog-preview"><h3>Import preview</h3><p>{preview.total} rows: {preview.new} new, {preview.updated} existing SKUs. No changes have been saved.</p><div className="catalog-table-wrap"><table><thead><tr><th>SKU</th><th>Name</th><th>Price</th><th>Stock</th></tr></thead><tbody>{preview.products.map(p => <tr key={p.sku}><td>{p.sku}</td><td>{p.name}</td><td>{p.price_mad} MAD</td><td>{p.stock}</td></tr>)}</tbody></table></div><div className="catalog-actions"><button className="btn" onClick={() => setPreview(null)} disabled={busy}>Cancel preview</button><button className="btn btn--primary" disabled={busy} onClick={() => run(() => confirmImport(csv, preview.token), "Import applied.", () => { setPreview(null); setCsv(""); })}>Confirm import</button></div></div>}
    </div>
    {editing !== null && <form className="catalog-panel" onSubmit={save}><h2>{editing ? "Edit product" : "Add product"}</h2><div className="catalog-form">{fields.map(([key, label, type]) => <label key={key}>{label}<input type={type ?? "text"} value={form[key]} required={!key.endsWith("_url")} min={type === "number" ? 0 : undefined} step={type === "number" ? 1 : undefined} disabled={busy || (key === "sku" && Boolean(editing))} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}/></label>)}</div><label>Description<textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label><div className="catalog-actions"><button type="button" className="btn" disabled={busy} onClick={() => setEditing(null)}>Cancel</button><button className="btn btn--primary" disabled={busy}>Save product</button></div></form>}
    <div className="catalog-panel catalog-table-wrap"><h2>Products {data ? `(${data.products.length})` : ""}</h2>{!data ? <p>Loading products…</p> : data.products.length === 0 ? <p>No products found.</p> : <table><thead><tr><th>SKU</th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Color</th><th>Warranty</th><th>Actions</th></tr></thead><tbody>{data.products.map(p => <tr key={p.sku}><td>{p.sku}</td><td>{p.name}</td><td>{p.category}</td><td>{p.price_mad} MAD</td><td>{p.stock}</td><td>{p.color}</td><td>{p.warranty_months} months</td><td><div className="catalog-actions"><button className="btn" disabled={busy} onClick={() => open(p)}>Edit</button><button className="btn" disabled={busy} onClick={() => setPendingDelete(p)}>Delete</button></div></td></tr>)}</tbody></table>}</div>
    {pendingDelete && <ConfirmDialog title="Delete product?" confirmLabel="Delete product" cancelLabel="Cancel" busy={busy} onCancel={() => setPendingDelete(null)} onConfirm={() => run(() => deleteProduct(pendingDelete.sku), "Product deleted.", () => setPendingDelete(null))}><p>{pendingDelete.name} ({pendingDelete.sku}) will be removed from the catalog.</p>{error && <p role="alert">{error}</p>}</ConfirmDialog>}
  </section>;
}
