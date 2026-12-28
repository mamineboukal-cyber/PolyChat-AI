from app.agent import handoff_draft
from app.agent.results import AnswerResult


def test_preview_uses_latest_question_and_masked_thread(monkeypatch):
    messages = [{"id": 1, "role": "user", "text": "mail a@b.com"},
                {"id": 2, "role": "assistant", "text": "prior +212612345678"},
                {"id": 3, "role": "user", "text": "return policy?"},
                {"id": 4, "role": "assistant", "text": "handoff"}]
    calls = []
    monkeypatch.setattr(handoff_draft, "respond", lambda q, h: calls.append((q,h)) or
                        AnswerResult("See policy", sources=({"kind": "document", "name": "policy"},)))
    result = handoff_draft.preview(messages)
    assert calls == [("return policy?", [("user", "mail [email]"), ("assistant", "prior [phone]")])]
    assert result["reply"] == "See policy"
    assert result["question_id"] == 3
    assert result["kind"] == "normal"


def test_preview_rejects_missing_question_and_never_exposes_fallback(monkeypatch):
    assert handoff_draft.preview([])["kind"] == "no_question"
    monkeypatch.setattr(handoff_draft, "respond", lambda *_: AnswerResult("wait", kind="handoff"))
    result = handoff_draft.preview([{"id": 1, "role": "user", "text": "help"}])
    assert result["kind"] == "handoff"
    assert result["reply"] == handoff_draft.ACKNOWLEDGMENTS["handoff"]
    assert result["template"] is True
    assert result["sources"] == []
    assert "wait" not in result["reply"]


def test_inquiry_fallback_is_template_not_model_promise(monkeypatch):
    monkeypatch.setattr(handoff_draft, "respond", lambda *_:
                        AnswerResult("We will call tomorrow", inquiry_topic="delivery"))
    result = handoff_draft.preview([{"id": 2, "role": "user", "text": "delivery?"}])
    assert result["kind"] == "inquiry"
    assert result["template"] is True
    assert "tomorrow" not in result["reply"]
    assert result["sources"] == []
