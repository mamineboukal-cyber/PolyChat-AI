"""Independent aggregation semantics and integration checks."""
from datetime import UTC, datetime, timedelta

import pytest

from app.services import analytics


def test_rates_and_no_data():
    result = analytics.build_metrics((0, 0, 0, 0, 0), (0, 0), (0, 0, None, None), (0, None, None))
    assert result["containment"]["rate"] is None
    assert result["csat"]["rate"] is None
    assert result["first_human_reply"]["median_seconds"] is None
    assert result["resolution"]["mean_seconds"] is None
    result = analytics.build_metrics((10, 6, 3, 1, 2), (3, 1), (3, 2, 30.5, 30.5), (2, 45.0, 45.0))
    assert result["containment"] == {"eligible":10, "contained":6, "escalated":3, "unclassified":1, "rate":.6}
    assert result["csat"] == {"positive":3, "negative":1, "total":4, "rate":.75}
    assert result["first_human_reply"]["responded"] == 2
    assert result["first_human_reply"]["handoffs"] == 3
    assert result["resolution"]["resolved"] == 2


def test_only_supported_ranges():
    for days in (0, -1, 8, 999):
        with pytest.raises(ValueError):
            analytics.date_range(days)
    now = datetime(2026,12,28,14,30,tzinfo=UTC)
    assert analytics.date_range(7, now) == (now-timedelta(days=7), now)


def test_top_themes_use_existing_gap_semantics_without_model(monkeypatch):
    now = datetime(2026,12,28,tzinfo=UTC)
    def gap(conversation_id, message_id, question):
        return {"conversation_id":conversation_id,"message_id":message_id,"question":question,
                "topic":None,"ledger_id":None,"asked_at":now,"saved":False,"reasons":["thumbs_down"]}
    rows = [gap(1,10,"Delivery cost"), gap(2,11,"delivery cost"), gap(2,12,"returns")]
    monkeypatch.setattr(analytics.knowledge_gaps,"gap_rows",lambda **kwargs: rows)
    result = analytics.failed_themes(now-timedelta(days=7),now)
    assert result["total"] == 3 and result["grouping"] == "exact"
    assert result["themes"][0]["count"] == 2
    assert result["themes"][0]["conversations"] == 2
    assert "questions" not in result["themes"][0]


def test_actual_event_cohorts(memory_db):
    db = memory_db
    stop = datetime(2026,12,28,0,tzinfo=UTC)
    start = stop - timedelta(days=7)
    at = stop - timedelta(days=1)

    def conversation(started, resolved=None):
        return db.execute("INSERT INTO conversations (started_at,ticket_status,resolved_at) "
                          "VALUES (%s,%s,%s) RETURNING id",
                          (started,"resolved" if resolved else "open",resolved)).fetchone()[0]

    def message(cid, when, kind=None, admin=False, rating=None):
        role = "assistant" if kind else "user"
        db.execute("INSERT INTO messages (conversation_id,role,content,created_at,reply_kind,"
                   "by_admin,rating,rated_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                   (cid,role,"Delivery cost",when,kind,admin,rating,when if rating else None))

    contained = conversation(start)
    message(contained,start)  # exactly included
    message(contained,at,"normal",rating=1)

    replied = conversation(at,at+timedelta(hours=3))
    message(replied,at)
    message(replied,at,"handoff")
    message(replied,at+timedelta(seconds=15),"handoff")
    message(replied,at+timedelta(seconds=90),"normal",admin=True)

    awaiting = conversation(at)
    message(awaiting,at)
    message(awaiting,at,"handoff")
    message(awaiting,stop,"normal",admin=True)  # boundary excluded

    failed = conversation(at)
    message(failed,at)
    message(failed,at,"error",rating=-1)

    prior = conversation(start-timedelta(days=1))
    message(prior,start-timedelta(hours=1),"handoff")
    message(prior,at)
    message(prior,at,"normal",rating=1)

    no_reply = conversation(at)
    message(no_reply,at)
    outside = conversation(stop)
    message(outside,stop)
    message(outside,stop,"normal",rating=1)

    result = analytics.support_analytics(7,stop)
    assert result["containment"] == {
        "eligible":6,"contained":1,"escalated":3,"unclassified":2,"rate":1/6}
    assert result["error_conversations"] == 1
    assert result["csat"] == {"positive":2,"negative":1,"total":3,"rate":2/3}
    assert result["first_human_reply"] == {
        "handoffs":2,"responded":1,"unanswered":1,"median_seconds":90.0,"mean_seconds":90.0}
    assert result["resolution"] == {"resolved":1,"median_seconds":10800.0,"mean_seconds":10800.0}
    assert result["failed_themes"]["themes"][0]["topic"] == "Delivery cost"


def test_analytics_api_range_and_auth(monkeypatch):
    from fastapi import Depends, FastAPI
    from fastapi.testclient import TestClient

    from app.api.admin.reports import router
    from app.core.auth import require_admin

    monkeypatch.setenv("ADMIN_PASSWORD", "test-only")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a"*32)
    app = FastAPI()
    app.include_router(router, prefix="/admin", dependencies=[Depends(require_admin)])
    client = TestClient(app)
    assert client.get("/admin/analytics").status_code == 401
    app.dependency_overrides[require_admin] = lambda: "test"
    monkeypatch.setattr(analytics,"support_analytics",lambda days: {"days":days})
    assert client.get("/admin/analytics?days=90").json() == {"days":90}
    assert client.get("/admin/analytics?days=10").status_code == 422
    assert client.get("/admin/analytics?days=invalid").status_code == 422
