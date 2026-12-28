"""Experimental deterministic reranker; never enabled by default.

It combines semantic similarity, relative RRF score and exact query-term coverage.
No extra model, service, or translation is required. Weights are hypotheses to test,
not evidence of better retrieval. Original RRF scores remain unchanged.
"""
import math
import re
import unicodedata

_WORD = re.compile(r"\w+")


def _words(text):
    text = unicodedata.normalize("NFKC", text.casefold())
    return set(_WORD.findall(text))


def _finite(value, default=0.0):
    try:
        value = float(value)
        return value if math.isfinite(value) else default
    except (TypeError, ValueError, OverflowError):
        return default


def rerank(question, candidates):
    """Stable score order, no mutation, preserves metadata. No candidates are dropped."""
    if not candidates:
        return []
    words = _words(question)
    best_rrf = max(max(0.0, _finite(h.get("score"))) for h in candidates) or 1
    def score(hit):
        cosine = max(-1.0, min(1.0, _finite(hit.get("similarity"), -1.0)))
        semantic = (cosine + 1) / 2
        rrf = max(0.0, _finite(hit.get("score"))) / best_rrf
        overlap = len(words & _words(hit.get("text") or "")) / max(1, len(words))
        return 0.55 * semantic + 0.35 * rrf + 0.10 * overlap
    return sorted(candidates, key=score, reverse=True)
