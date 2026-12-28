"""Document history, transactional rollback and protected admin preview."""
import pytest

from app.ingestion import ingest
from app.main import app


def test_history_records_overwrite_and_restores(tmp_path, memory_db, db2):
    path = tmp_path / "policy.md"
    path.write_text("Original delivery text.", encoding="utf8")
    ingest.ingest_file(path, memory_db, origin="seed")
    doc_id = db2.execute("SELECT id FROM documents").fetchone()[0]
    path.write_text("Changed delivery text.", encoding="utf8")
    ingest.ingest_file(path, memory_db, origin="seed")
    version_id, content, origin = db2.execute(
        "SELECT id, content, origin FROM document_versions WHERE document_id=%s", (doc_id,)
    ).fetchone()
    assert content == "Original delivery text." and origin == "seed"
    assert ingest.restore_version(memory_db, doc_id, version_id)["status"] == "restored"
    assert db2.execute("SELECT content, origin, seed_protected FROM documents").fetchone() == (
        "Original delivery text.", "upload", True)
    assert db2.execute("SELECT count(*) FROM document_versions").fetchone()[0] == 2
    assert db2.execute("SELECT bool_and(embedding IS NOT NULL) FROM document_chunks").fetchone()[0]
    assert ingest.ingest_file(path, memory_db, origin="seed") == "protected"


def test_rollback_embedding_failure_is_atomic(tmp_path, db, db2, monkeypatch):
    path = tmp_path / "policy.md"
    path.write_text("Original policy.", encoding="utf8")
    ingest.ingest_file(path, db)
    path.write_text("Changed policy.", encoding="utf8")
    ingest.ingest_file(path, db)
    doc_id = db2.execute("SELECT id FROM documents").fetchone()[0]
    version_id = db2.execute("SELECT id FROM document_versions").fetchone()[0]
    chunks_before = db2.execute("SELECT id, content FROM document_chunks ORDER BY id").fetchall()

    def broken(_texts):
        raise RuntimeError("embedding unavailable")
    monkeypatch.setattr(ingest, "embed_passages", broken)
    with pytest.raises(RuntimeError):
        ingest.restore_version(db, doc_id, version_id)
    assert db2.execute("SELECT content FROM documents").fetchone()[0] == "Changed policy."
    assert db2.execute("SELECT id, content FROM document_chunks ORDER BY id").fetchall() == chunks_before
    assert db2.execute("SELECT count(*) FROM document_versions").fetchone()[0] == 1


def test_preview_and_version_routes_require_admin(monkeypatch):
    from fastapi.testclient import TestClient

    from app.core.auth import require_admin
    monkeypatch.setenv("ADMIN_PASSWORD", "test-password")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a" * 32)
    monkeypatch.delitem(app.dependency_overrides, require_admin)
    client = TestClient(app)
    assert client.get("/admin/documents/1/chunks").status_code == 401
    assert client.get("/admin/documents/1/versions").status_code == 401
    assert client.post("/admin/documents/1/versions/1/restore").status_code == 401


def test_preview_exposes_only_text_and_history_is_bounded(tmp_path, memory_db):
    from app.services import document_history

    path = tmp_path / "policy.md"
    for index in range(25):
        path.write_text(f"Policy revision {index} with text for search.", encoding="utf8")
        ingest.ingest_file(path, memory_db)
    document_id = memory_db.execute("SELECT id FROM documents").fetchone()[0]
    history = document_history.versions(document_id)
    assert len(history["versions"]) == 20
    assert "revision 23" in history["versions"][0]["preview"]
    assert "revision 4" in history["versions"][-1]["preview"]
    current = document_history.chunks(document_id, search="revision 24")
    assert current["total"] == 1
    assert "revision 24" in current["chunks"][0]["content"]
    assert set(current["chunks"][0]) == {"id", "chunk_index", "content", "truncated"}
    assert document_history.chunks(document_id, search="unmatched")["total"] == 0
    assert ingest.restore_version(memory_db, document_id, 2**63-1) is None
