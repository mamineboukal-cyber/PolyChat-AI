import {useEffect,useState} from "react";
import PageTitle from "../components/PageTitle";
import {listOrders,createOrder,updateOrder} from "../ordersApi";
import "./OrdersPage.css";

const statuses = ["received","processing","shipped","delivered","cancelled"];
const title = value => value[0].toUpperCase() + value.slice(1);
export default function OrdersPage() {
  const [orders,setOrders] = useState(null);
  const [issued,setIssued] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [copyNotice,setCopyNotice] = useState("");
  const [reload,setReload] = useState(0);
  useEffect(() => { let active = true;
    setError("");
    listOrders().then(rows => active && setOrders(rows)).catch(e => active && setError(e.message));
    return () => {active=false;};
  },[reload]);
  async function add() {
    if (busy) return;
    setBusy(true); setError(""); setIssued(null); setCopyNotice("");
    try {const {tracking_token,...row}=await createOrder("received");setOrders(current=>[row,...(current ?? [])]);setIssued({reference:row.reference,token:tracking_token});}
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  async function update(id,status) {
    setBusy(true); setError("");
    try {const row=await updateOrder(id,status);setOrders(current=>current.map(o=>o.id===id?row:o));}
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  async function copyToken() {
    try {await navigator.clipboard.writeText(issued.token);setCopyNotice("Token copied. Share it privately.");}
    catch {setCopyNotice("Clipboard unavailable. Select and copy the token manually.");}
  }
  return <div className="orders-page"><PageTitle>Orders</PageTitle>
    <section className="card orders-header">
      <div><h2 className="card__title">Order tracking</h2>
        <p>Manually maintain status for actual customer orders. No carrier integration.</p></div>
      <button type="button" className="btn btn--primary" disabled={busy || !orders || Boolean(issued)} onClick={add}>Create order tracking entry</button>
    </section>
    {error && <div role="alert" className="notice notice--error">{error} <button className="btn btn--small" onClick={()=>setReload(n=>n+1)}>Reload</button></div>}
    {issued && <section className="card orders-token"><h2 className="card__title">Private tracking token (shown once)</h2>
      <span className="orders-reference">{issued.reference}</span>
      <code>{issued.token}</code><p>Share this privately with the customer. It cannot be retrieved later.</p>
      <div className="orders-actions">
        <button type="button" className="btn btn--primary" onClick={copyToken}>Copy token</button>
        <button type="button" className="btn" onClick={()=>{setIssued(null);setCopyNotice("");}}>Hide token</button>
      </div>
      {copyNotice && <p role="status">{copyNotice}</p>}
    </section>}
    <section className="card orders-list"><h2 className="card__title">Recent orders</h2>
    {orders === null && !error && <p role="status">Loading orders…</p>}
    {orders === null && error && <p>Orders are unavailable. Reload to try again.</p>}
    {orders?.length === 0 && <p>No tracking entries yet. Create one for a customer order when needed.</p>}
    {!!orders?.length && <div className="orders-table-wrap"><table className="table"><thead><tr><th>Reference</th><th>Status</th><th>Updated</th><th>Update status</th></tr></thead>
      <tbody>{orders.map(o=><tr key={o.id}><td className="orders-reference">{o.reference}</td>
        <td><span className="orders-badge" data-status={o.status}>{title(o.status)}</span></td>
        <td>{new Date(o.updated_at).toLocaleString()}</td><td><select aria-label={"Status for "+o.reference}
        value={o.status} disabled={busy} onChange={e=>update(o.id,e.target.value)}>
        {statuses.map(s=><option value={s} key={s}>{title(s)}</option>)}</select></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
