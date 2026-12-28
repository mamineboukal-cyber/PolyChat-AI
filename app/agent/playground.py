"""Read-only, single-turn answer preview. Never calls the customer chat pipeline."""
import logging
import time

from app.agent.respond import respond
from app.core.privacy import mask_pii
from app.retrieval.sources import CONTENT_MAX_CHARS, KINDS, MAX_SOURCES

log = logging.getLogger(__name__)


def test_answer(question):
    """Preview an answer from the current support agent. Input masking precedes tracing."""
    start = time.monotonic()
    try:
        result = respond(mask_pii(question), [])
        kind = "inquiry" if result.inquiry_topic and result.kind == "normal" else result.kind
        sources = [
            {"kind": s["kind"], "name": mask_pii(s.get("name") or ""),
             "content": mask_pii(s.get("content") or "")[:CONTENT_MAX_CHARS],
             "query": mask_pii(s.get("query")), "score": s.get("score"),
             "similarity": s.get("similarity"), "chunk_id": s.get("chunk_id")}
            for s in result.sources[:MAX_SOURCES] if s.get("kind") in KINDS
        ]
        if kind not in ("normal", "inquiry", "handoff", "error"):
            raise ValueError("Unknown answer kind")
        reply, topic = result.reply, result.inquiry_topic if kind == "inquiry" else None
    except Exception:
        log.warning("Playground test failed", exc_info=True)
        reply, kind, topic, sources = "The test answer could not be generated.", "error", None, []
    return {"reply": reply, "kind": kind, "inquiry_topic": topic,
            "latency_ms": round((time.monotonic() - start) * 1000), "sources": sources}
