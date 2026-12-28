"""Playground tests; no live model calls or real database access."""
import importlib
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.agent.results import AnswerResult
from app.main import app

respond_module = importlib.import_module("app.agent.respond")
client = TestClient(app)


def test_preview_masks_pii_and_never_enters_customer_turn(monkeypatch):
    from app.agent import playground

    model = Mock(return_value=AnswerResult(
        "Preview only", "delivery",
        sources=({"kind":"document", "name":"Policies test@example.com", "content":"Delivery 0612345678",
                  "query":"query", "score":0.1, "similarity":0.8, "chunk_id":1,
                  "private_metadata":"never returned"},),
    ))
    monkeypatch.setattr(playground, "respond", model)
    for name in ("chat_turn", "open_conversation", "insert_message", "record_inquiry",
                 "open_turn", "close_turn", "save_sources_safely", "link_inquiry_message"):
        monkeypatch.setattr(respond_module, name, Mock(side_effect=AssertionError(name)))
    response = client.post("/admin/playground", json={"question":"Ask test@example.com"})
    assert response.status_code == 200
    model.assert_called_once_with("Ask [email]", [])
    result = response.json()
    assert result["kind"] == "inquiry" and result["inquiry_topic"] == "delivery"
    assert result["reply"] == "Preview only" and result["latency_ms"] >= 0
    assert result["sources"][0]["query"] == "query"
    assert result["sources"][0]["name"] == "Policies [email]"
    assert result["sources"][0]["content"] == "Delivery [phone]"
    assert "private_metadata" not in result["sources"][0]


def test_model_failure_keeps_error_kind(monkeypatch):
    from app.agent import playground
    monkeypatch.setattr(playground, "respond", Mock(side_effect=RuntimeError("secret")))
    result = client.post("/admin/playground", json={"question":"Question"}).json()
    assert result["kind"] == "error" and "secret" not in result["reply"]
    assert result["sources"] == []


def test_validation():
    for body in ({"question":"   "}, {"question":""}, {"question":"x"*2001},
                 {"question":"hello","model":"different"}):
        assert client.post("/admin/playground", json=body).status_code == 422


def test_model_reported_error_not_success(monkeypatch):
    from app.agent import playground
    monkeypatch.setattr(playground, "respond", Mock(return_value=AnswerResult("Try again", kind="error")))
    result = client.post("/admin/playground", json={"question":"Question"}).json()
    assert result["kind"] == "error" and result["reply"] == "Try again"


def test_requires_admin(monkeypatch):
    from app.core.auth import require_admin
    monkeypatch.setenv("ADMIN_PASSWORD", "test-password")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a" * 32)
    monkeypatch.delitem(app.dependency_overrides, require_admin)
    assert client.post("/admin/playground", json={"question":"Question"}).status_code == 401


def test_no_customer_writes_on_real_respond_path(memory_db, db, monkeypatch):
    """Actual respond() orchestration with fake graph; compare all customer tables."""
    tables = ("visitors", "conversations", "messages", "admin_inquiries",
              "unanswered_questions", "message_sources")
    def snapshot():
        return {table: db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                for table in tables}
    graph = Mock()
    graph.invoke.return_value = {"result": AnswerResult("Would ask a human", "returns")}
    monkeypatch.setattr(respond_module, "agent_graph", lambda: graph)
    before = snapshot()
    result = client.post("/admin/playground", json={"question": "Returns?"}).json()
    assert result["kind"] == "inquiry"
    assert snapshot() == before
    graph.invoke.assert_called_once()

def test_tracking_credential_is_not_sent_to_preview_model(monkeypatch):
    from app.agent import playground
    token = "pct_" + "X" * 43
    model = Mock(return_value=AnswerResult("Preview", sources=()))
    monkeypatch.setattr(playground, "respond", model)
    response = client.post("/admin/playground", json={"question": "Order " + token})
    assert response.status_code == 200
    model.assert_called_once_with("Order [private tracking token removed]", [])
