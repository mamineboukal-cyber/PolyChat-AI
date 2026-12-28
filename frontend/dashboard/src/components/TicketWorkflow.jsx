import { useState } from "react";
import Badge from "./Badge";
import Timestamp from "./Timestamp";
import { changeWorkflow, generateHandoffDraft } from "../workflowApi";
import { Sources } from "./MessageList";

export function TicketLabels({ row }) {
  return <span className="ticket-labels">
    <Badge tone={row.ticket_status === "resolved" ? "success" : row.ticket_status === "pending" ? "warning" : "accent"}>
      {{ resolved: "Resolved", pending: "Pending", open: "Open" }[row.ticket_status] ?? "Open"}
    </Badge>
    <Badge tone={row.priority === "urgent" ? "danger" : "neutral"}>{row.priority === "urgent" ? "Urgent" : "Normal"}</Badge>
  </span>;
}

export function TicketControls({ c, onDone }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function update(change) {
    setWorking(true);
    setError("");
    try { await changeWorkflow(c.id, change); onDone(); }
    catch (e) { setError(e.message); }
    finally { setWorking(false); }
  }
  return <div className="ticket-controls">
    <label>Ticket status
      <select aria-label="Ticket status" disabled={working} value={c.ticket_status ?? "open"} onChange={e => update({ticket_status: e.target.value})}>
        <option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option>
      </select>
    </label>
    <label>Priority
      <select aria-label="Ticket priority" disabled={working} value={c.priority ?? "normal"} onChange={e => update({priority: e.target.value})}>
        <option value="normal">Normal</option><option value="urgent">Urgent</option>
      </select>
    </label>
    {c.resolved_at && <span className="small muted">Resolved <Timestamp iso={c.resolved_at} /></span>}
    {error && <span role="alert" className="ticket-error">{error}</span>}
  </div>;
}

export function HandoffAssist({ c, onDraft }) {
  const question = c.messages.findLast(m => m.role === "user");
  const lastBot = c.messages.findLast(m => m.role === "assistant" && !m.by_admin);
  const handoff = c.messages.findLast(m => m.role === "assistant" && !m.by_admin && m.reply_kind === "handoff");
  const [draft, setDraft] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const current = draft?.question_id === question?.id;
  async function generate() {
    setWorking(true);
    setDraft(null);
    setError("");
    try { setDraft(await generateHandoffDraft(c.id)); }
    catch (e) { setError(e.message); }
    finally { setWorking(false); }
  }
  return <section className="handoff-assist">
    <h2>Handoff brief</h2>
    <p className="muted small">Factual extracts from this conversation, not an AI summary.</p>
    <dl>
      <dt>Latest customer question</dt><dd dir="auto">{question?.text ?? "No customer message yet"}</dd>
      <dt>Last bot reply</dt><dd dir="auto">{lastBot?.text ?? "No bot reply yet"}</dd>
      <dt>Recorded handoff</dt><dd>{handoff ? <><Timestamp iso={handoff.created_at} /><p dir="auto">{handoff.text}</p></> : "No bot handoff recorded"}</dd>
      {c.inquiries?.length > 0 && <><dt>Recorded inquiry topics</dt><dd>{c.inquiries.map(i => i.topic).join("; ")}</dd></>}
    </dl>
    <h2>AI-assisted reply</h2>
    <p className="muted small">Generate from the latest question and store knowledge. Review before sending; no message is sent automatically.</p>
    <button className="btn btn--small btn--primary" type="button" disabled={working || !question} onClick={generate}>{working ? "Generating…" : "Generate draft"}</button>
    {error && <p role="alert">{error}</p>}
    {draft && !current && <p role="status">A new customer message arrived. Generate a new draft.</p>}
    {draft && current && draft.kind !== "normal" && !draft.template && <p role="status">
      {draft.kind === "error" ? "The model could not generate a draft." : "The assistant could not answer confidently. Review the thread and reply manually."}
    </p>}
    {draft && current && (draft.kind === "normal" || draft.template) && <div className="handoff-draft">
      {draft.template && <><Badge tone="warning">Acknowledgment template</Badge>
        <p className="small muted">The assistant could not answer confidently. This is a static acknowledgment, not an AI answer. Adapt it to the customer's language and situation before sending.</p></>}
      <p dir="auto">{draft.reply}</p>
      {!draft.template && (draft.sources?.length ? <Sources sources={draft.sources} /> : <p className="muted small">No retrieval sources recorded. Verify the answer carefully.</p>)}
      <button type="button" className="btn btn--small" onClick={() => onDraft(draft.reply, draft.question_id)}>Use in reply</button>
    </div>}
  </section>;
}
