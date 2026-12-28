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
        <Metric title="Conversation containment (proxy)" value={formatPercent(c.rate)}>
          <p>{formatCount(c.contained)} of {formatCount(c.eligible)} customer-active conversations.</p>
          <Breakdown label={`${c.contained} contained, ${c.escalated} escalated, ${c.unclassified} unclassified`} total={c.eligible}
            parts={[{name:"contained",count:c.contained,tone:"success"},{name:"escalated",count:c.escalated,tone:"alert"},{name:"unclassified",count:c.unclassified,tone:"neutral"}]}/>
          <p className="support-definition">Contained: normal bot reply in the range, no recorded human reply, handoff or inquiry through range end, and no bot error in range. This does not prove a resolution.</p>
        </Metric>
        <Metric title="Customer satisfaction (CSAT)" value={formatPercent(s.rate)}>
          <p>{formatCount(s.positive)} positive of {formatCount(s.total)} recorded ratings.</p>
          <Breakdown label={`${s.positive} positive and ${s.negative} negative ratings`} total={s.total}
            parts={[{name:"positive",count:s.positive,tone:"success"},{name:"negative",count:s.negative,tone:"alert"}]}/>
          <p className="support-definition">Current thumbs-up share among bot replies last rated in the range. Unrated replies are excluded.</p>
        </Metric>
        <Metric title="First human reply (median)" value={duration(f.median_seconds)}>
          <p>Mean: {duration(f.mean_seconds,"—")} · {formatCount(f.responded)} of {formatCount(f.handoffs)} handed-off conversations replied to.</p>
          <p>{formatCount(f.unanswered)} without human reply by range end.</p>
          <p className="support-definition">Elapsed time from first recorded bot handoff in the range to its next team reply (same conversation). Only answered handoffs contribute to durations.</p>
        </Metric>
        <Metric title="Resolution time (median)" value={duration(r.median_seconds)}>
          <p>Mean: {duration(r.mean_seconds,"—")} · {formatCount(r.resolved)} explicitly resolved tickets.</p>
          <p className="support-definition">Elapsed wall time from conversation creation to recorded resolution timestamp in range. Only currently resolved tickets count; reopened or unmarked tickets are excluded.</p>
        </Metric>
      </div>
      <p className="muted support-errors">{formatCount(data.error_conversations)} customer-active conversation(s) recorded a bot error in this range.</p>
      <section className="support-themes">
        <h3>Most frequent unresolved knowledge gaps</h3>
        <p className="muted">Current unresolved inquiries and thumbs-down questions in the range, using existing knowledge-gap rules. Grouped by normalized exact text; paraphrases may be separate. Handoff-only questions are excluded.</p>
        {data.failed_themes.truncated && <p className="notice notice--info">Sample of the newest available gaps (retrieval limit reached).</p>}
        {data.failed_themes.themes.length===0 ? <p>No unresolved knowledge gaps in this range.</p> : <>
          <p className="muted">{formatCount(data.failed_themes.total)} gap questions in source set · up to 5 largest groups.</p>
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
    </>}
  </>;
}

export default function SupportAnalytics() {
  const [open,setOpen]=useState(false);
  return <section className="card support-analytics" aria-labelledby="support-analytics-title">
    <div className="card__head support-heading">
      <div><h2 id="support-analytics-title" className="card__title">Support analytics</h2>
        <p className="muted">Explore current containment, response time, resolution, satisfaction and knowledge gaps.</p></div>
      <button type="button" className="btn btn--primary" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
        {open?"Close analytics":"Explore analytics"}
      </button>
    </div>
    {open && <AnalyticsBody/>}
  </section>;
}
