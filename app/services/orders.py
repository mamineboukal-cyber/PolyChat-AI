"""Merchant-maintained order status; bearer tracking tokens are hashed at rest."""
import hashlib
import re
import secrets

from app.core.db import connect

STATUSES = ("received", "processing", "shipped", "delivered", "cancelled")
TOKEN_RE = re.compile(r"pct_[A-Za-z0-9_-]{43}\Z")


def new_token():
    return "pct_" + secrets.token_urlsafe(32)


def token_digest(token):
    if not isinstance(token, str) or not TOKEN_RE.fullmatch(token):
        return None
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def redact_tracking_tokens(text):
    """Remove accidentally pasted tracking credentials before storing or tracing."""
    return re.sub(r"pct_[A-Za-z0-9_-]{43}", "[private tracking token removed]", text)


def _record(row):
    return dict(zip(("id", "reference", "status", "updated_at"), row, strict=True))


def create_order(status):
    if status not in STATUSES:
        raise ValueError("invalid status")
    token = new_token()
    reference = "ORD-" + secrets.token_hex(8).upper()
    with connect() as conn:
        row = conn.execute("INSERT INTO merchant_orders (reference, status, token_hash) "
                           "VALUES (%s,%s,%s) RETURNING id,reference,status,updated_at",
                           (reference, status, token_digest(token))).fetchone()
    return {**_record(row), "tracking_token": token}


def list_orders():
    with connect() as conn:
        rows = conn.execute("SELECT id,reference,status,updated_at FROM merchant_orders "
                            "ORDER BY id DESC LIMIT 200").fetchall()
    return [_record(row) for row in rows]


def update_order(order_id, status):
    if status not in STATUSES:
        raise ValueError("invalid status")
    with connect() as conn:
        row = conn.execute("UPDATE merchant_orders SET status=%s, updated_at=now() "
                           "WHERE id=%s RETURNING id,reference,status,updated_at",
                           (status, order_id)).fetchone()
    return _record(row) if row else None


def track(token):
    digest = token_digest(token)
    if not digest:
        return None
    with connect() as conn:
        row = conn.execute("SELECT reference,status,updated_at FROM merchant_orders "
                           "WHERE token_hash=%s", (digest,)).fetchone()
    return dict(zip(("reference", "status", "updated_at"), row, strict=True)) if row else None
