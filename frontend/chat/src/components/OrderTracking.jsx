import {useState} from "react";
import {trackOrder} from "../api";
import "./merchant.css";
import {useLocale} from "../locale";

const statuses = ["received", "processing", "shipped", "delivered", "cancelled"];
export default function OrderTracking() {
  const {strings:t}=useLocale();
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
    <summary>{t.track}</summary>
    <form onSubmit={submit}>
      <label>{t.token}
        <input type="password" dir="ltr" autoComplete="off" value={token} onChange={e => setToken(e.target.value)}
          required maxLength={47} minLength={47}/>
      </label>
      <button disabled={busy}>{t.check}</button>
    </form>
    <small>{t.trackHelp}</small>
    {result && <div role="status">{result.error ? t.notFound :
      <><strong dir="ltr">{result.reference}</strong> · {t.statuses[statuses.indexOf(result.status)]}</>}</div>}
  </details>;
}
