"""Read-only reply preview from a single authorized conversation."""
import logging

from app.agent.respond import respond
from app.core.privacy import mask_pii
from app.retrieval.sources import CONTENT_MAX_CHARS, KINDS, MAX_SOURCES

log = logging.getLogger(__name__)

# Static acknowledgments, not model answers or evidence of an action already taken.
ACKNOWLEDGMENTS = {
    "handoff": "Thank you for sharing your concern. I’d like to review the details so I can better understand how to help.",
    "inquiry": "Thank you for your question. I’d like to check the details before giving you an answer.",
}


def preview(messages):
    """Use the latest customer message and its preceding, masked history, never write."""
    index = next((i for i in range(len(messages) - 1, -1, -1)
                  if messages[i]["role"] == "user"), None)
    if index is None:
        return {"kind": "no_question", "reply": "", "sources": [], "question_id": None}
    question = messages[index]
    base = {"question_id": question["id"], "reply": "", "sources": []}
    history = [(m["role"], mask_pii(m["text"])) for m in messages[max(0, index-6):index]
               if m["role"] in ("user", "assistant")]
    try:
        answer = respond(mask_pii(question["text"]), history)
        kind = "inquiry" if answer.inquiry_topic and answer.kind == "normal" else answer.kind
        if kind in ACKNOWLEDGMENTS:
            return {**base, "kind": kind, "reply": ACKNOWLEDGMENTS[kind], "template": True}
        if kind != "normal":
            return {**base, "kind": "error"}
        sources = [
            {"kind": s["kind"], "name": mask_pii(s.get("name") or ""),
             "content": mask_pii(s.get("content") or "")[:CONTENT_MAX_CHARS],
             "query": mask_pii(s.get("query")), "score": s.get("score"),
             "similarity": s.get("similarity"), "chunk_id": s.get("chunk_id")}
            for s in answer.sources[:MAX_SOURCES] if s.get("kind") in KINDS
        ]
        return {**base, "kind": "normal", "reply": mask_pii(answer.reply), "sources": sources}
    except Exception:
        log.warning("Handoff preview failed", exc_info=True)
        return {**base, "kind": "error"}
