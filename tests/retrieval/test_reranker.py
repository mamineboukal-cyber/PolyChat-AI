from app.retrieval.reranker import rerank
from evaluation.retrieval_benchmark import evaluate, expected_source, measure


def hit(i, name, text, score, similarity):
    return {"id": i, "text": text, "score": score, "similarity": similarity,
            "source_file": name, "kind": "document", "name": name}


def test_rerank_boosts_semantic_and_exact_term_relevance_without_mutation():
    candidates = [hit(1,"faq","payment methods",0.03,0.2),
                  hit(2,"returns","returns within 15 days",0.02,0.9)]
    assert [h["id"] for h in rerank("returns", candidates)] == [2,1]
    assert [h["id"] for h in candidates] == [1,2]
    assert candidates[0]["score"] == 0.03


def test_ties_and_empty_inputs():
    a, b = hit(1,"faq","same",0.03,0.5), hit(2,"returns","same",0.03,0.5)
    assert rerank("?",[a,b]) == [a,b]
    assert rerank("anything",[]) == []


def test_source_oracle_matches_document_only_and_normalizes_filename():
    assert expected_source("RETURNs.md") == "returns"
    assert expected_source("products.csv") is None
    assert expected_source(None) is None
    assert measure([hit(1,"faq","a",.1,.2),hit(2,"returns","b",.09,.3)],"returns") == {
        "hit@1":0, "hit@3":1, "mrr@3":.5}


def test_benchmark_coverage_and_language_breakdown():
    items=[{"id":"a","lang":"darija_ar","question":"q","source":"returns.md"},
           {"id":"b","lang":"darija_latin","question":"q","source":"returns.md"},
           {"id":"c","lang":"darija_latin","question":"q","source":"products.csv"}]
    def retrieve(q):
        return [hit(1,"faq","a",.03,.2),hit(2,"returns","q",.02,.9)]
    report=evaluate(items,retrieve,{"returns","faq"})
    assert report["groups"]["darija_ar"]["attempted"] == 1
    assert report["groups"]["darija_latin"]["skipped"] == 1
    assert report["groups"]["all"]["baseline"]["hit@1"] == 0
    assert report["groups"]["all"]["candidate"]["hit@1"] == 1
    assert report["groups"]["fr"]["attempted"] == 0


def test_default_search_keeps_original_order_contract(monkeypatch):
    from contextlib import contextmanager

    from app.retrieval import search

    class FakeRows:
        def fetchall(self):
            return [(1,"unrelated","document","FAQ",0.0,"faq"),
                    (2,"returns","document","Returns",0.99,"returns")]

    class FakeConnection:
        def execute(self, sql, params):
            return FakeRows()

    @contextmanager
    def connect():
        yield FakeConnection()

    monkeypatch.setattr(search,"connect",connect)
    monkeypatch.setattr(search,"embed_query",lambda q: [])
    monkeypatch.setattr(search,"common_words",lambda conn, words: set())
    monkeypatch.setattr(search,"keyword_query",lambda *args, **kwargs: None)

    default = search.search_chunks("returns",1)
    assert default[0]["id"] == 1 and "source_file" not in default[0]
    explicit = search.search_chunks("returns",1,reranker=rerank,include_source_file=True)
    assert explicit[0]["id"] == 2 and explicit[0]["source_file"] == "returns"
    def failed(*args):
        raise RuntimeError("experiment unavailable")
    assert search.search_chunks("returns",1,reranker=failed) == default
