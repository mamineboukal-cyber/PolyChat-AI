import {useState} from "react";
import {trackOrder} from "../api";
import "./merchant.css";

const statuses = ["received", "processing", "shipped", "delivered", "cancelled"];
export default function OrderTracking() {
  const [token, setToken] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    const submitted = token.trim();
    setToken("");
    try {
      const data = await trackOrder(submitted);
      if (typeof data?.reference !== "string" || !statuses.includes(data.status)) throw Error("invalid");
      setResult(data);
    } catch { setResult({error:true}); }
    finally { setBusy(false); }
  }
  return <details className="merchant-tracking" onToggle={e => { if (!e.currentTarget.open) {setToken(""); setResult(null);} }}>
    <summary>Track an order</summary>
    <form onSubmit={submit}>
      <label>Private tracking token
        <input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)}
          required maxLength={47} minLength={47}/>
      </label>
      <button disabled={busy}>Check status</button>
    </form>
    <small>Enter the token supplied by your merchant, not in the chat. Status is updated manually by the merchant.</small>
    {result && <div role="status">{result.error ? "Order could not be found." :
      <><strong>{result.reference}</strong> · {result.status}</>}</div>}
  </details>;
}
