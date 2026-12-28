import {useState} from "react";
import useRequest from "../useRequest";
import {fetchAnalytics} from "../analyticsApi";
import "./SupportAnalytics.css";

const formatPercent = n => Number.isFinite(n) ? Math.round(n*100)+"%" : "Not available";
const formatCount = n => new Intl.NumberFormat().format(n);
function duration(seconds, fallback = "Not available") {
  if (!Number.isFinite(seconds)) return fallback;
  let left = Math.round(seconds);
  const units = [[86400,"d"],[3600,"h"],[60,"m"],[1,"s"]];
  const parts=[];
  for (const [size, label] of units) {
    const count=Math.floor(left/size);
    if (count) parts.push(count+label);
    left %= size;
  }
  return parts.slice(0,2).join(" ") || "0s";
}
const timestamp = value => new Intl.DateTimeFormat(undefined,{
  dateStyle:"medium",timeStyle:"short",timeZone:"UTC"
}).format(new Date(value));

function Metric({title,value,children}) {
  return <article className="support-metric">
    <h3>{title}</h3><strong className="support-value">{value}</strong>{children}
  </article>;
}
function Breakdown({parts,total,label}) {
  return <>
    {total>0 && <div className="support-bar" role="img" aria-label={label}>
      {parts.map(part=> <span key={part.name} data-tone={part.tone} style={{width:(100*part.count/total)+"%"}}/>)}
    </div>}
    <ul className="support-legend">
      {parts.map(part=><li key={part.name}><span className="support-dot" data-tone={part.tone}/>{formatCount(part.count)} {part.name}</li>)}
    </ul>
  </>;
}

function AnalyticsBody() {
  const [days,setDays] = useState(30);
  const request = useRequest(()=>fetchAnalytics(days),[days]);
  const data = request.data;
  const c=data?.containment, s=data?.csat, f=data?.first_human_reply, r=data?.resolution;
  return <>
    <div className="support-controls">
      <label>Analytics range <select value={days} onChange={e=>setDays(Number(e.target.value))}>
        <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
      </select></label>
      <button type="button" className="btn btn--small" onClick={request.reload} disabled={request.loading}>Refresh</button>
    </div>
    {request.loading && <p className="muted" role="status">Loading support analytics…</p>}
    {request.error && <div role="alert" className="notice notice--error">{request.error} <button className="btn btn--small" onClick={request.reload}>Retry analytics</button></div>}
    {data && <>
      <p className="support-period muted">{timestamp(data.start)} – {timestamp(data.stop)} UTC · rolling period</p>
      <div className="support-metrics">
        <Metric title="Bot containment (proxy)" value={formatPercent(c.rate)}>
          <p>{formatCount(c.contained)} / {formatCount(c.eligible)} conversations</p>
          <Breakdown label={`${c.contained} contained, ${c.escalated} escalated, ${c.unclassified} unclassified`} total={c.eligible}
            parts={[{name:"contained",count:c.contained,tone:"success"},{name:"escalated",count:c.escalated,tone:"alert"},{name:"unclassified",count:c.unclassified,tone:"neutral"}]}/>
        </Metric>
        <Metric title="Customer satisfaction" value={formatPercent(s.rate)}>
          <p>{formatCount(s.positive)} / {formatCount(s.total)} positive ratings</p>
          <Breakdown label={`${s.positive} positive and ${s.negative} negative ratings`} total={s.total}
            parts={[{name:"positive",count:s.positive,tone:"success"},{name:"negative",count:s.negative,tone:"alert"}]}/>
        </Metric>
        <Metric title="First human reply" value={duration(f.median_seconds)}>
          <p>Median · {formatCount(f.responded)} / {formatCount(f.handoffs)} replied</p>
          <p className="support-secondary">{formatCount(f.unanswered)} awaiting reply</p>
        </Metric>
        <Metric title="Resolution time" value={duration(r.median_seconds)}>
          <p>Median · {formatCount(r.resolved)} resolved tickets</p>
        </Metric>
      </div>
      <p className="support-errors"><span className="support-dot" data-tone="alert"/>{formatCount(data.error_conversations)} conversations with bot errors</p>
      <section className="support-themes">
        <h3>Most frequent unresolved knowledge gaps</h3>
        
        {data.failed_themes.truncated && <p className="notice notice--info">Sample of the newest available gaps (retrieval limit reached).</p>}
        {data.failed_themes.themes.length===0 ? <p>No unresolved knowledge gaps in this range.</p> : <>
          <p className="muted">{formatCount(data.failed_themes.total)} unresolved questions</p>
          <div className="support-table-wrap"><table className="table" aria-label="Most frequent unresolved knowledge gaps">
            <thead><tr><th>Theme</th><th>Questions</th><th>Conversations</th><th>Inquiries / negative ratings</th></tr></thead>
            <tbody>{data.failed_themes.themes.map((theme,i)=><tr key={theme.topic+i}>
              <td>{theme.topic || "Unlabelled"}<div className="support-theme-bar" aria-hidden="true"><span style={{width:(100*theme.count/Math.max(...data.failed_themes.themes.map(t=>t.count)))+"%"}}/></div></td>
              <td>{formatCount(theme.count)}</td><td>{formatCount(theme.conversations)}</td>
              <td>{formatCount(theme.reasons.inquiry ?? 0)} / {formatCount(theme.reasons.thumbs_down ?? 0)}</td>
            </tr>)}</tbody>
          </table></div>
        </>}
      </section>
      <details className="support-methodology">
        <summary>How metrics are calculated</summary>
        <dl>
          <dt>Bot containment (proxy)</dt><dd>Normal bot reply in the range; no recorded human reply, handoff or inquiry through range end, and no bot error in range. This does not prove resolution.</dd>
          <dt>Customer satisfaction</dt><dd>Thumbs-up share of bot replies last rated in the range; unrated replies are excluded.</dd>
          <dt>First human reply</dt><dd>First recorded handoff to the next team reply in the same conversation. Only answered handoffs count toward durations. Mean: {duration(f.mean_seconds,"—")}.</dd>
          <dt>Resolution time</dt><dd>Conversation creation to explicit resolution in the range. Currently resolved tickets only; reopened or unmarked tickets are excluded. Mean: {duration(r.mean_seconds,"—")}.</dd>
          <dt>Knowledge gaps</dt><dd>Unresolved inquiries and negatively rated questions, grouped by normalized exact text. Paraphrases may be separate; handoff-only questions are excluded. Shows up to five groups.</dd>
        </dl>
      </details>
    </>}
  </>;
}

export default function SupportAnalytics() {
  const [open,setOpen]=useState(false);
  return <section className="card support-analytics" aria-labelledby="support-analytics-title">
    <div className="card__head support-heading">
      <div><h2 id="support-analytics-title" className="card__title">Support analytics</h2>
        </div>
      <button type="button" className="btn btn--primary" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
        {open?"Close analytics":"Explore analytics"}
      </button>
    </div>
    {open && <AnalyticsBody/>}
  </section>;
}
