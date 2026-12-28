import { Link, useSearchParams } from "react-router";
import STRINGS from "../strings";
import { getKnowledgeGaps } from "../api";
import Timestamp from "../components/Timestamp";
import useRequest from "../useRequest";
import PageTitle from "../components/PageTitle";
import RequestStatus from "../components/RequestStatus";
import EmptyState from "../components/EmptyState";
import Badge from "../components/Badge";
import InfoTip from "../components/InfoTip";
import TestAnswerLink from "../components/TestAnswerLink";

const T = STRINGS.gaps;
const PERIODS = ["7", "30", "90"];
const REASON_TONES = { inquiry: "warning", handoff: "accent", thumbs_down: "danger" };

function Reasons({ reasons, counts }) {
  const shown = Object.keys(REASON_TONES).filter((r) => (counts ? counts[r] > 0 : reasons.includes(r)));
  return shown.map((r) => (
    <Badge key={r} tone={REASON_TONES[r]}>
      {T.reasons[r]}{counts && counts[r] > 1 ? ` ×${counts[r]}` : ""}
    </Badge>
  ));
}

// One topic: how often it came up and why, then its questions (folded), each linking
// to its conversation, and the inquiry to answer when there is one.
function Gap({ gap }) {
  const more = gap.count - gap.questions.length;
  const linked = gap.ledger_ids.length > 0;
  const sample = gap.questions.find((q) => q.reasons.includes(linked ? "inquiry" : "thumbs_down")) ?? gap.questions[0];
  return (
    <li className="card gap">
      <div className="gap__head">
        <h3 className="gap__topic">{gap.topic}</h3>
        <span className="gap__count">
          <span>{T.asked(gap.count)}</span> <InfoTip label={T.countsLabel}>{T.countsHelp}</InfoTip>
        </span>
      </div>
      <div className="gap__facts">
        <Reasons counts={gap.reasons} />
        <span className="muted small">
          {T.conversations(gap.conversations)}, <Timestamp iso={gap.last_asked_at} label={T.lastAsked} />
        </span>
      </div>
      <div className="gap__links">
        <strong>{linked ? "Next step: answer or review the linked inquiry." : "Next step: inspect the conversation."}</strong>
      </div>
      <div className="actions-row">
        {linked ? (
          <Link className="btn btn--primary btn--small" to={`/inquiries/${gap.ledger_ids[0]}`}>{T.openInquiry}</Link>
        ) : sample && (
          <Link className="btn btn--primary btn--small" to={`/conversations/${sample.conversation_id}`}>Inspect conversation</Link>
        )}
        <TestAnswerLink question={sample?.text ?? gap.topic} />
      </div>
      <details className="gap__questions">
        <summary>{T.questions}</summary>
        {gap.ledger_ids.length > 1 && (
          <p className="gap__links">
            Other linked inquiries:
            {gap.ledger_ids.slice(1).map((id) => <Link key={id} to={`/inquiries/${id}`}>{T.openInquiry} #{id}</Link>)}
          </p>
        )}
        <ul className="gap__list">
          {gap.questions.map((q, index) => (
            <li key={`${q.conversation_id}-${q.message_id ?? index}`} className="gap__question">
              <span className="gap__text">{q.text}</span>
              <span className="gap__meta">
                <Reasons reasons={q.reasons} />
                <Timestamp iso={q.asked_at} />
                <Link to={`/conversations/${q.conversation_id}`}>{T.openConversation}</Link>
              </span>
            </li>
          ))}
        </ul>
        {more > 0 && <p className="muted small">{T.more(more)}</p>}
      </details>
    </li>
  );
}

export default function KnowledgeGapsPage() {
  const [params, setParams] = useSearchParams();
  const days = PERIODS.includes(params.get("days")) ? params.get("days") : "30";
  const request = useRequest(() => getKnowledgeGaps(days), [days]);
  const data = request.data;

  function change(value) {
    const next = new URLSearchParams(params);
    next.set("days", value);
    setParams(next);
  }

  return (
    <>
      <PageTitle>{STRINGS.nav.gaps}</PageTitle>

      <section aria-labelledby="gaps-title" aria-busy={request.loading}>
        <div className="card__head">
          <h2 className="card__title" id="gaps-title">{T.listLabel}</h2>
          {data && <span className="muted">{T.count(data.groups.length, data.total)}</span>}
        </div>
        <div className="toolbar">
          <label>
            {T.periodLabel}{" "}
            <select value={days} onChange={(e) => change(e.target.value)}>
              {PERIODS.map((key) => (
                <option key={key} value={key}>{T.periods[key]}</option>
              ))}
            </select>
          </label>
        </div>

        <RequestStatus request={request} loadingText={T.loading} errorText={T.loadError} />

        {data && data.groups.length === 0 && (
          <EmptyState icon="check">
            <p className="muted">{T.empty}</p>
          </EmptyState>
        )}
        {data && data.groups.length > 0 && (
          <>
            {data.grouping === "exact" && <p className="muted small">{T.exactNote}</p>}
            {data.truncated && <p className="muted small">{T.truncated(data.total)}</p>}
            <ol className="gaps" aria-label={T.listLabel}>
              {data.groups.map((gap, index) => (
                <Gap key={`${gap.topic}-${index}`} gap={gap} />
              ))}
            </ol>
          </>
        )}
      </section>
    </>
  );
}
