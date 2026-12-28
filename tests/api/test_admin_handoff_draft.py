"""The protected preview route is read-only and rate limited."""
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.agent import handoff_draft
from app.agent.results import AnswerResult
from app.core.limits import limiter
from app.main import app
from app.services import admin_conversations

client = TestClient(app)


def test_handoff_draft_rate_limit(monkeypatch):
    monkeypatch.setattr(admin_conversations, "conversation_detail", lambda _:
                        {"messages": [{"id": 1, "role": "user", "text": "complaint"}]})
    model = Mock(return_value=AnswerResult("Please wait for support", kind="handoff"))
    monkeypatch.setattr(handoff_draft, "respond", model)
    limiter.enabled = True
    limiter.reset()
    try:
        for _ in range(10):
            result = client.post("/admin/conversations/1/draft")
            assert result.status_code == 200
            assert result.json()["template"] is True
            assert result.json()["kind"] == "handoff"
        assert client.post("/admin/conversations/1/draft").status_code == 429
        assert model.call_count == 10
    finally:
        limiter.reset()


def test_handoff_draft_requires_admin(monkeypatch):
    from app.core.auth import require_admin

    monkeypatch.setenv("ADMIN_PASSWORD", "test-password")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a" * 32)
    monkeypatch.delitem(app.dependency_overrides, require_admin)
    assert client.post("/admin/conversations/1/draft").status_code == 401
