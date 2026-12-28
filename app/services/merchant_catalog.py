"""Merchant edits use the singleton lock; imports are additive, never replacement."""
import csv
import hashlib
import hmac
import io
import re
from dataclasses import asdict, replace

from app.core.db import connect
from app.services import catalog

MAX_CSV_BYTES = 2_000_000
MAX_ROWS = 5000
MAX_INT = 2_147_483_647


def product_from_dict(data):
    values = {}
    for key, length in (("sku", 20), ("name", 300), ("category", 150), ("color", 300), ("description", 5000)):
        value = data.get(key, "")
        if not isinstance(value, str):
            raise catalog.CatalogError(f"{key} must be text")
        value = value.strip()
        if (key != "description" and not value) or len(value) > length or "\x00" in value:
            raise catalog.CatalogError(f"{key} is missing or too long")
        values[key] = value
    values["sku"] = values["sku"].upper()
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9._-]{0,19}", values["sku"]):
        raise catalog.CatalogError("sku must be 1–20 letters, digits, dots, underscores, or hyphens")
    for key in catalog.NUMBER_COLUMNS:
        value = data.get(key)
        if isinstance(value, str) and value.strip().isascii() and value.strip().isdigit() and len(value.strip()) <= 10:
            value = int(value.strip())
        if type(value) is not int or not 0 <= value <= MAX_INT:
            raise catalog.CatalogError(f"{key} must be a whole number >= 0")
        values[key] = value
    for key in catalog.URL_COLUMNS:
        raw = data.get(key)
        values[key] = catalog.checked_url(raw.strip() if isinstance(raw, str) else raw)
    return catalog.Product(**values)


def parse_csv(text, *, include_fields=False):
    if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_CSV_BYTES:
        raise catalog.CatalogError("CSV exceeds 2 MB limit")
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff"), newline=""), strict=True)
    seen = set()
    products = []
    try:
        fields = reader.fieldnames or []
        if len(set(fields)) != len(fields) or not set(catalog.COLUMNS).issubset(fields) or set(fields) - set(catalog.COLUMNS + catalog.URL_COLUMNS):
            raise catalog.CatalogError("CSV must have required catalog columns and optional image_url/product_url")
        for row in reader:
            if None in row or any(v is None for v in row.values()):
                raise catalog.CatalogError(f"row {reader.line_num}: wrong column count")
            try:
                product = product_from_dict(row)
            except catalog.CatalogError as exc:
                raise catalog.CatalogError(f"row {reader.line_num}: {exc}") from exc
            if product.sku in seen:
                raise catalog.CatalogError(f"row {reader.line_num}: duplicate SKU {product.sku}")
            seen.add(product.sku)
            products.append(product)
            if len(products) > MAX_ROWS:
                raise catalog.CatalogError("CSV has more than 5000 rows")
    except csv.Error as exc:
        raise catalog.CatalogError(f"invalid CSV: {exc}") from exc
    if not products:
        raise catalog.CatalogError("CSV contains no products")
    return (products, frozenset(fields)) if include_fields else products


def list_products(search="", category="", stock=""):
    products = catalog.all_products()
    q = search.strip().casefold()
    return {"products": [asdict(p) for p in products
                         if (not q or q in f"{p.sku} {p.name} {p.category}".casefold())
                         and (not category or category == p.category)
                         and (stock != "in" or p.stock > 0)
                         and (stock != "out" or p.stock == 0)],
            "categories": catalog.categories(products)}


def create(data):
    p = product_from_dict(data)
    with connect() as conn:
        catalog.lock_catalog(conn)
        if conn.execute("SELECT 1 FROM products WHERE sku=%s", (p.sku,)).fetchone():
            raise catalog.CatalogError("SKU already exists")
        catalog.upsert(conn, p)
        catalog.mark_changed(conn)
    return asdict(p)


def update(sku, data):
    p = product_from_dict(data)
    if p.sku != sku.upper():
        raise catalog.CatalogError("SKU cannot be changed")
    with connect() as conn:
        catalog.lock_catalog(conn)
        if not conn.execute("SELECT 1 FROM products WHERE sku=%s", (p.sku,)).fetchone():
            return None
        catalog.upsert(conn, p)
        catalog.mark_changed(conn)
    return asdict(p)


def remove(sku):
    with connect() as conn:
        catalog.lock_catalog(conn)
        removed = conn.execute("DELETE FROM products WHERE sku=%s", (sku.upper(),)).rowcount
        if removed:
            catalog.mark_changed(conn)
    return bool(removed)


def _token(text, revision):
    return hashlib.sha256(f"{revision}\0{text}".encode()).hexdigest()


def _merge_optional_urls(conn, products, fields):
    """Absent CSV headers leave existing merchant URLs unchanged. Explicit blanks clear."""
    existing = {row[0]: row[1:] for row in conn.execute(
        "SELECT sku, image_url, product_url FROM products WHERE sku=ANY(%s)",
        ([p.sku for p in products],),
    ).fetchall()}
    products = [replace(p, **{key: value for key, value in zip(catalog.URL_COLUMNS, existing[p.sku], strict=True)
                             if key not in fields}) if p.sku in existing else p for p in products]
    return products, existing


def preview(text):
    products, fields = parse_csv(text, include_fields=True)
    with connect() as conn:
        _, revision = catalog.lock_catalog(conn)
        products, keys = _merge_optional_urls(conn, products, fields)
    return {"new": sum(p.sku not in keys for p in products),
            "updated": sum(p.sku in keys for p in products),
            "total": len(products), "token": _token(text, revision),
            "products": [asdict(p) for p in products]}


def confirm(text, token):
    products, fields = parse_csv(text, include_fields=True)
    with connect() as conn:
        _, revision = catalog.lock_catalog(conn)
        if not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{64}", token) or not hmac.compare_digest(token, _token(text, revision)):
            raise catalog.CatalogError("Preview is stale; preview the CSV again")
        products, _ = _merge_optional_urls(conn, products, fields)
        for p in products:
            catalog.upsert(conn, p)
        catalog.mark_changed(conn)
    return {"upserted": len(products)}
