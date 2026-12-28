"""Rolling support analytics from recorded events; no model or inferred resolution.

Containment is a conservative proxy across active conversations. A customer-active
conversation is eligible; contained requires a normal bot reply in the interval
and no recorded handoff/inquiry/human participation through the end, and no
recorded bot error in the interval. Escalations can predate the interval; this
prevents claiming containment for already-human-handled conversations.
"""
from datetime import UTC, datetime, timedelta

from app.core.db import connect
from app.core.privacy import mask_pii
from app.services import knowledge_gaps

RANGES = (7, 30, 90)
TOP_THEMES = 5

# Use the same half-open interval for all event metrics. Counts are conversation
# counts, not turns. A historical inquiry or handoff is an escalation, even if
# it was later resolved; an error alone is not an escalation.
_CONTAINMENT = """
WITH eligible AS (
    SELECT DISTINCT conversation_id FROM messages
    WHERE role='user' AND created_at >= %(start)s AND created_at < %(stop)s
), flags AS (
    SELECT e.conversation_id,
           EXISTS (SELECT 1 FROM messages m
                   WHERE m.conversation_id=e.conversation_id
                     AND m.role='assistant' AND NOT m.by_admin AND m.reply_kind='normal'
                     AND m.created_at >= %(start)s AND m.created_at < %(stop)s) AS normal,
           (EXISTS (SELECT 1 FROM messages m
                   WHERE m.conversation_id=e.conversation_id
                     AND m.role='assistant' AND (m.by_admin OR m.reply_kind IN ('handoff','inquiry'))
                     AND m.created_at < %(stop)s)
            OR EXISTS (SELECT 1 FROM admin_inquiries i WHERE i.conversation_id=e.conversation_id
                       AND i.created_at < %(stop)s)) AS escalated,
           EXISTS (SELECT 1 FROM messages m
                   WHERE m.conversation_id=e.conversation_id AND m.role='assistant'
                     AND NOT m.by_admin AND m.reply_kind='error'
                     AND m.created_at >= %(start)s AND m.created_at < %(stop)s) AS has_error
    FROM eligible e
)
SELECT count(*),
       count(*) FILTER (WHERE normal AND NOT escalated AND NOT has_error),
       count(*) FILTER (WHERE escalated),
       count(*) FILTER (WHERE NOT escalated AND (NOT normal OR has_error)),
       count(*) FILTER (WHERE has_error)
FROM flags
"""

_CSAT = """
SELECT count(*) FILTER (WHERE rating=1), count(*) FILTER (WHERE rating=-1)
FROM messages
WHERE rated_at >= %(start)s AND rated_at < %(stop)s
"""

# First recorded bot handoff in the interval per conversation, followed by
# its first admin message (not a bot reply), by interval close. Repeated handoffs
# do not double-count a response or skew the duration.
_FIRST_REPLY = """
WITH handoffs AS (
  SELECT DISTINCT ON (conversation_id) conversation_id, id, created_at
  FROM messages
  WHERE role='assistant' AND NOT by_admin AND reply_kind='handoff'
    AND created_at >= %(start)s AND created_at < %(stop)s
  ORDER BY conversation_id, created_at, id
), times AS (
  SELECT extract(epoch FROM (reply.created_at-h.created_at)) AS seconds
  FROM handoffs h LEFT JOIN LATERAL (
      SELECT created_at FROM messages m
      WHERE m.conversation_id=h.conversation_id AND m.role='assistant' AND m.by_admin
        AND m.id > h.id AND m.created_at >= h.created_at AND m.created_at < %(stop)s
      ORDER BY m.created_at, m.id LIMIT 1
  ) reply ON true
)
SELECT count(*), count(seconds),
       percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds), avg(seconds)
FROM times
"""

# Only currently resolved conversations whose explicit resolved_at is in the
# window. Resolution duration is elapsed wall time from creation, not business
# hours. Reopened tickets have no preserved resolution event history in this MVP.
_RESOLUTION = """
WITH times AS (
    SELECT extract(epoch FROM (resolved_at-started_at)) AS seconds
    FROM conversations
    WHERE ticket_status='resolved' AND resolved_at >= %(start)s AND resolved_at < %(stop)s
      AND started_at <= resolved_at
)
SELECT count(*), percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds), avg(seconds)
FROM times
"""


def date_range(days, now=None):
    if days not in RANGES:
        raise ValueError("days must be 7, 30 or 90")
    stop = now or datetime.now(UTC)
    if stop.tzinfo is None:
        raise ValueError("range boundary must be timezone aware")
    stop = stop.astimezone(UTC)
    return stop-timedelta(days=days), stop


def _rate(numerator, denominator):
    return numerator / denominator if denominator else None


def _seconds(value):
    return float(value) if value is not None else None


def build_metrics(containment, csat, first_reply, resolution):
    eligible, contained, escalated, unclassified, errors = containment
    positive, negative = csat
    handoffs, responded, reply_median, reply_mean = first_reply
    resolved, resolve_median, resolve_mean = resolution
    return {
        "containment": {
            "eligible": eligible, "contained": contained, "escalated": escalated,
            "unclassified": unclassified, "rate": _rate(contained, eligible),
        },
        "error_conversations": errors,
        "csat": {"positive": positive, "negative": negative, "total": positive + negative,
                 "rate": _rate(positive, positive + negative)},
        "first_human_reply": {
            "handoffs": handoffs, "responded": responded, "unanswered": handoffs - responded,
            "median_seconds": _seconds(reply_median), "mean_seconds": _seconds(reply_mean),
        },
        "resolution": {"resolved": resolved, "median_seconds": _seconds(resolve_median),
                       "mean_seconds": _seconds(resolve_mean)},
    }


def failed_themes(start, stop):
    """Reuse existing gap rules and normalized text clustering without model calls.

    Report only grouped totals, not customer messages or contact details. The
    existing gap retrieval caps its newest records, so this is a sample if capped.
    """
    gaps = knowledge_gaps.gap_rows(start=start, stop=stop)
    masked = [
        {**gap, "question": mask_pii(gap["question"]), "topic": mask_pii(gap["topic"])}
        for gap in gaps
    ]
    groups = [knowledge_gaps.summary(g) for g in knowledge_gaps.group_by_text(masked)]
    groups.sort(key=lambda g: (-g["count"], -g["last_asked_at"].timestamp(), g["topic"]))
    return {"grouping": "exact", "total": len(gaps),
            "truncated": len(gaps) >= knowledge_gaps.MAX_GAPS,
            "themes": [{key: group[key] for key in ("topic", "count", "conversations", "reasons")}
                       for group in groups[:TOP_THEMES]]}


def support_analytics(days=30, now=None):
    start, stop = date_range(days, now)
    params = {"start": start, "stop": stop}
    with connect() as conn:
        conn.read_only = True
        rows = [conn.execute(query, params).fetchone()
                for query in (_CONTAINMENT, _CSAT, _FIRST_REPLY, _RESOLUTION)]
    return {"days": days, "start": start, "stop": stop,
            **build_metrics(*rows), "failed_themes": failed_themes(start, stop)}
