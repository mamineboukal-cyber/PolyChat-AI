"""Paired RRF/reranker benchmark against real ingested document source labels.

Run python -m evaluation.retrieval_benchmark after importing the supplied knowledge
base and embedding it. No LLM calls. Product lookups and complaint routes do not use
document retrieval and are excluded explicitly. Source relevance is document-level
only; a correct source is not proof of a correct final answer.
"""
import argparse
import importlib.util
import json
import os
import time
from pathlib import Path

from app.retrieval.reranker import rerank
from evaluation.run_ragas import LANGS, RESULTS, load_dataset, select

METRICS = ("hit@1", "hit@3", "mrr@3")


def expected_source(filename):
    if not filename or Path(filename).suffix.lower() not in (".md", ".pdf"):
        return None
    return Path(filename).stem.casefold()


def measure(hits, expected):
    """Binary source hit and reciprocal rank truncated to three, not chunk precision."""
    ranks = [i for i, h in enumerate(hits[:3], 1)
             if h.get("kind") == "document" and h.get("source_file")
             and Path(h["source_file"]).stem.casefold() == expected]
    return {"hit@1": int(1 in ranks), "hit@3": int(bool(ranks)),
            "mrr@3": 1 / ranks[0] if ranks else 0.0}


def evaluate(items, retrieve, available_sources):
    rows = []
    for item in items:
        expected = expected_source(item.get("source"))
        row = {"id": item["id"], "lang": item["lang"], "expected_source": expected}
        if expected is None:
            row["status"] = "skipped_non_document"
        elif expected not in available_sources:
            row["status"] = "missing_source"
        else:
            try:
                start = time.perf_counter()
                hits = retrieve(item["question"])
                retrieval_ms = (time.perf_counter() - start) * 1000
                start = time.perf_counter()
                candidate = rerank(item["question"], hits)
                extra_ms = (time.perf_counter() - start) * 1000
                row.update(status="measured", baseline=measure(hits, expected),
                           candidate=measure(candidate, expected),
                           baseline_ms=retrieval_ms, candidate_ms=retrieval_ms + extra_ms,
                           reranking_ms=extra_ms)
            except Exception as exc:
                # Failed records are never turned into zero scores or silently discarded.
                row.update(status="error", error_type=type(exc).__name__)
        rows.append(row)
    groups = {}
    for lang in LANGS + ("all",):
        group = [r for r in rows if lang == "all" or r["lang"] == lang]
        measured = [r for r in group if r["status"] == "measured"]
        summary = {"total": len(group), "attempted": sum(r["status"] in ("measured", "error") for r in group),
                   "measured": len(measured),
                   "skipped": sum(r["status"] == "skipped_non_document" for r in group),
                   "missing_source": sum(r["status"] == "missing_source" for r in group),
                   "errors": sum(r["status"] == "error" for r in group)}
        for method in ("baseline", "candidate"):
            summary[method] = {metric: (sum(r[method][metric] for r in measured) / len(measured)
                                        if measured else None) for metric in METRICS}
            summary[method]["mean_latency_ms"] = (sum(r[method+"_ms"] for r in measured) / len(measured)
                                                  if measured else None)
        groups[lang] = summary
    return {"groups": groups, "rows": rows,
            "scope": "paired raw multilingual queries, document-level source oracle only",
            "candidate": "experimental semantic+RRF+lexical reranker; not adopted"}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lang", choices=LANGS)
    parser.add_argument("--out", type=Path, default=RESULTS / "retrieval_benchmark.json")
    args = parser.parse_args(argv)
    from dotenv import load_dotenv
    load_dotenv()
    if not os.getenv("DATABASE_NAME") or not os.getenv("DATABASE_HOST"):
        parser.exit(2, "Benchmark unavailable: configure DATABASE_NAME and DATABASE_HOST. No scores written.\n")
    if importlib.util.find_spec("sentence_transformers") is None:
        parser.exit(2, "Benchmark unavailable: install sentence-transformers. No scores written.\n")
    from app.core.db import connect
    from app.retrieval.embeddings import MODEL_NAME
    from app.retrieval.search import CANDIDATES, search_chunks
    with connect() as conn:
        sources = conn.execute(
            "SELECT DISTINCT d.source_name FROM document_chunks c "
            "JOIN documents d ON d.id = c.document_id "
            "WHERE c.embedding IS NOT NULL AND c.embedding_model = %s", (MODEL_NAME,)
        ).fetchall()
    available = {Path(s[0]).stem.casefold() for s in sources}
    if not available:
        parser.exit(2, "Benchmark unavailable: no document chunks embedded with the current model.\n")
    items = select(load_dataset(), args.lang)
    report = evaluate(items, lambda q: search_chunks(q, 2*CANDIDATES, include_source_file=True),
                      available)
    report["embedding_model"] = MODEL_NAME
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report["groups"], ensure_ascii=False, indent=2))
    print("Saved measured report to", args.out)
    group = report["groups"]["all"]
    return 1 if not group["measured"] or group["errors"] or group["missing_source"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
