"""Bounded, text-only admin document inspection; vectors never leave the database."""
from app.core.db import connect

MAX_PAGE = 50
MAX_OFFSET = 100_000
MAX_SEARCH = 200
MAX_CHUNK_CHARS = 12_000
MAX_VERSION_PREVIEW = 1600


def _valid_page(limit, offset):
    return 1 <= limit <= MAX_PAGE and 0 <= offset <= MAX_OFFSET


def chunks(document_id, limit=20, offset=0, search=""):
    if not _valid_page(limit, offset) or len(search) > MAX_SEARCH:
        raise ValueError("Invalid pagination or search")
    with connect() as conn:
        doc = conn.execute(
            "SELECT id, source_name, title, category FROM documents WHERE id=%s", (document_id,)
        ).fetchone()
        if doc is None:
            return None
        params = (document_id, search, search)
        total = conn.execute(
            "SELECT count(*) FROM document_chunks WHERE document_id=%s AND (%s='' OR strpos(lower(content), lower(%s))>0)",
            params,
        ).fetchone()[0]
        rows = conn.execute(
            "SELECT id, chunk_index, left(content,%s), length(content)>%s "
            "FROM document_chunks WHERE document_id=%s AND (%s='' OR strpos(lower(content), lower(%s))>0) "
            "ORDER BY chunk_index NULLS LAST, id LIMIT %s OFFSET %s",
            (MAX_CHUNK_CHARS, MAX_CHUNK_CHARS, *params, limit, offset),
        ).fetchall()
    return {"document": dict(zip(("id", "name", "title", "category"), doc, strict=True)),
            "total": total, "limit": limit, "offset": offset,
            "chunks": [dict(zip(("id", "chunk_index", "content", "truncated"), row, strict=True)) for row in rows]}


def versions(document_id):
    with connect() as conn:
        if conn.execute("SELECT id FROM documents WHERE id=%s", (document_id,)).fetchone() is None:
            return None
        rows = conn.execute(
            "SELECT id, title, category, content_hash, origin, document_updated_at, archived_at, "
            "left(content,%s), length(content)>%s FROM document_versions "
            "WHERE document_id=%s ORDER BY id DESC LIMIT 20",
            (MAX_VERSION_PREVIEW, MAX_VERSION_PREVIEW, document_id),
        ).fetchall()
    return {"versions": [dict(zip(("id", "title", "category", "content_hash", "origin",
                                   "updated_at", "archived_at", "preview", "truncated"), row, strict=True))
                         for row in rows], "retention": 20}
