import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { listWorkflowConversations } from "../workflowApi";
import { TicketLabels } from "./TicketWorkflow";
import Icon from "./Icon";
import Timestamp from "./Timestamp";
import STRINGS from "../strings";
import useRequest from "../useRequest";
import useLiveRefresh from "../useLiveRefresh";
import ModeBadge from "./ModeBadge";

const T = STRINGS.conversations;
const SIZE = 20;
const filters = { waiting_human: "Waiting for a human", human: "With a human", bot: "Bot only" };

export function visitorLabel(row) {
  return row.visitor_id ? `Visitor ${row.visitor_id.slice(0, 4)}` : `Guest · #${row.id}`;
}

export default function ConversationsByMode({ selected, seen, revision }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const mode = Object.hasOwn(filters, params.get("mode")) ? params.get("mode") : "";
  const query = params.get("q") ?? "";
  const priority = ["normal", "urgent"].includes(params.get("priority")) ? params.get("priority") : "";
  const status = ["open", "pending", "resolved"].includes(params.get("ticket_status")) ? params.get("ticket_status") : "";
  const sort = ["priority", "recent", "oldest"].includes(params.get("sort")) ? params.get("sort") : "";
  const [draft, setDraft] = useState(query);
  useEffect(() => setDraft(query), [query]);
  const page = Math.max(1, Math.min(1000000, parseInt(params.get("page"), 10) || 1));
  const offset = (page - 1) * SIZE;
  const load = () => listWorkflowConversations(mode, SIZE, offset, query, priority, status, sort);
  const key = JSON.stringify([mode, offset, query, priority, status, sort, revision]);
  const request = useRequest(load, [key]);
  const live = useLiveRefresh(load, request.data, key);
  const data = live.data;

  function path(changes) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    return "/conversations" + (next.size ? "?" + next : "");
  }

  return (
    <section className="inbox-list" aria-label="Conversation list">
      <header>
        <form role="search" onSubmit={(event) => {
          event.preventDefault();
          navigate(path({ q: draft.trim(), page: null }));
        }}>
          <input aria-label="Search message text" type="search" maxLength={200} value={draft}
            placeholder="Search messages" onChange={(event) => setDraft(event.target.value)} />
          <button className="inbox-search" aria-label="Search" title="Search"><Icon name="search" /></button>
        </form>
        <div className="inbox-controls">
          <select aria-label="Conversation status" value={mode}
            onChange={(event) => navigate(path({ mode: event.target.value, page: null }))}>
            <option value="">All</option>
            {Object.entries(filters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <Link to="/conversations/visitors">Visitors</Link>
        </div>
        <details className="workflow-filters" open={Boolean(priority || status || sort) || undefined}>
          <summary>Ticket filters &amp; sorting</summary>
          <div className="workflow-filter-grid">
            <label>Status<select aria-label="Filter ticket status" value={status} onChange={e => navigate(path({ ticket_status: e.target.value, page: null }))}>
              <option value="">All tickets</option><option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option>
            </select></label>
            <label>Priority<select aria-label="Filter priority" value={priority} onChange={e => navigate(path({ priority: e.target.value, page: null }))}>
              <option value="">All priorities</option><option value="normal">Normal</option><option value="urgent">Urgent</option>
            </select></label>
            <label>Sort<select aria-label="Sort conversations" value={sort} onChange={e => navigate(path({ sort: e.target.value, page: null }))}>
              <option value="">Waiting first</option><option value="priority">Urgent first</option><option value="recent">Most recent</option><option value="oldest">Oldest activity</option>
            </select></label>
          </div>
        </details>
        {query && <Link className="inbox-clear" to={path({ q: null, page: null })}>Clear search</Link>}
      </header>
      <div className="inbox-rows">
        {!data && request.loading && <p>{T.modeLoading}</p>}
        {!data && request.error && (
          <p role={selected ? undefined : "alert"}>{T.modeError(request.error)}{" "}
            <button className="btn btn--small" onClick={request.reload}>Retry list</button>
          </p>
        )}
        {data?.conversations.length === 0 && <p>{page > 1 ? T.beyondEnd : "No matching conversations"}</p>}
        {data?.conversations.map((row) => {
          const active = String(row.id) === selected;
          const unread = row.unread && (seen[row.id] ?? 0) < row.last_customer_id;
          return (
            <Link key={row.id} className="inbox-row" aria-current={active ? "page" : undefined}
              to={`/conversations/${row.id}${params.size ? "?" + params : ""}`}>
              <span className="inbox-line">
                <strong>{visitorLabel(row)}</strong>
                {unread && <span className="inbox-unread" role="img" aria-label="Unread" />}
                <Timestamp iso={row.last_message_at} />
              </span>
              <span className="inbox-preview" dir="auto">{row.preview || "No messages yet"}</span>
              <span className="inbox-badges"><ModeBadge mode={row.mode} />{row.ticket_status && <TicketLabels row={row} />}</span>
            </Link>
          );
        })}
      </div>
      {data && (
        <nav className="inbox-pager" aria-label="Conversation pages">
          {page > 1 && <Link to={path({ page: page === 2 ? null : page - 1 })}>Previous</Link>}
          {data.conversations.length > 0 && <span>{T.pageInfo(offset + 1, offset + data.conversations.length, data.total)}</span>}
          {offset + SIZE < data.total && <Link to={path({ page: page + 1 })}>Next</Link>}
        </nav>
      )}
    </section>
  );
}
