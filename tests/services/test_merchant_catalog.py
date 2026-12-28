import pytest

from app.services import catalog
from app.services import merchant_catalog as merchant

HEADER = "sku,name,category,price_mad,stock,color,warranty_months,description\n"
A = "A1,Test,Category,10,3,Black,12,Description\n"

def test_import_preview_validation():
    assert merchant.parse_csv(HEADER + A)[0].sku == "A1"
    with pytest.raises(catalog.CatalogError):
        merchant.parse_csv(HEADER + A + A.lower())
    with pytest.raises(catalog.CatalogError):
        merchant.parse_csv(HEADER + "A1,Test,Category,-10,3,Black,12,Description\n")

def test_url_validation():
    for url in ("javascript:alert(1)", "http://example.com", "https://u:p@example.com", "https://example.com/ x"):
        with pytest.raises(catalog.CatalogError):
            merchant.product_from_dict(dict(sku="A",name="A",category="C",price_mad=1,stock=0,color="X",warranty_months=0,image_url=url))

def test_import_and_seed_guard(memory_db):
    memory_db.execute("TRUNCATE products")
    memory_db.execute("UPDATE catalog_state SET initialized=false")
    catalog.load([catalog.Product("SEED","Seed","Seed",1,1,"Black",0)], seed_if_uninitialized=True)
    preview = merchant.preview(HEADER + A)
    assert preview["new"] == 1
    assert len(catalog.all_products()) == 1
    merchant.confirm(HEADER + A, preview["token"])
    assert {p.sku for p in catalog.all_products()} == {"A1","SEED"}
    merchant.remove("SEED")
    merchant.remove("A1")
    catalog.load([catalog.Product("SEED","Seed","Seed",1,1,"Black",0)], seed_if_uninitialized=True)
    assert catalog.all_products()==[]


def test_crud_and_stale_preview(memory_db):
    catalog.load([])
    data = dict(sku="A", name="Alpha", category="C", price_mad=1, stock=0, color="Black",
                warranty_months=0, image_url="https://example.com/image.png", product_url="https://example.com/a")
    merchant.create(data)
    with pytest.raises(catalog.CatalogError, match="exists"):
        merchant.create(data)
    assert merchant.list_products(search="alp", stock="out")["products"][0]["sku"] == "A"
    p = merchant.preview(HEADER+A)
    assert merchant.update("A", {**data, "stock": 2})["stock"] == 2
    with pytest.raises(catalog.CatalogError, match="stale"):
        merchant.confirm(HEADER+A, p["token"])
    assert [p["sku"] for p in catalog.get_display_products(["missing", "A", "A"])] == ["A"]
    assert catalog.get_display_products(["A"])[0]["image_url"] == data["image_url"]
    assert merchant.remove("A")
    assert not merchant.remove("A")


def test_api_requires_admin(monkeypatch):
    from fastapi.testclient import TestClient

    from app.core.auth import require_admin
    from app.main import app
    monkeypatch.setenv("ADMIN_PASSWORD", "test-password")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a" * 32)
    monkeypatch.delitem(app.dependency_overrides, require_admin)
    assert TestClient(app).get("/admin/catalog").status_code == 401


def test_import_preserves_absent_optional_urls_and_clears_explicit_blank(memory_db):
    item = dict(sku="A1", name="Alpha", category="C", price_mad=1, stock=0, color="Black",
                warranty_months=0, image_url="https://example.com/image.png", product_url="https://example.com/a")
    catalog.load([])
    merchant.create(item)
    preview = merchant.preview(HEADER + A)
    assert preview["products"][0]["image_url"] == item["image_url"]
    merchant.confirm(HEADER + A, preview["token"])
    assert catalog.get_display_products(["A1"])[0]["product_url"] == item["product_url"]
    assert catalog.get_display_products(["A1"])[0]["image_url"] == item["image_url"]
    with_image = HEADER.rstrip("\n") + ",image_url\n" + A.rstrip("\n") + ",\n"
    preview = merchant.preview(with_image)
    assert preview["products"][0]["image_url"] is None
    assert preview["products"][0]["product_url"] == item["product_url"]
    merchant.confirm(with_image, preview["token"])
    assert catalog.get_display_products(["A1"])[0]["image_url"] is None
    assert catalog.get_display_products(["A1"])[0]["product_url"] == item["product_url"]


def test_catalog_payload_limits_and_query_validation():
    from fastapi.testclient import TestClient

    from app.main import app
    client = TestClient(app)
    resp = client.post("/admin/catalog/import/preview", json={"csv": "a"},
                       headers={"Content-Length": "13000000"})
    assert resp.status_code == 413
    assert client.get("/admin/catalog", params={"search": "x" * 301}).status_code == 422
    assert client.get("/admin/catalog", params={"category": "x" * 151}).status_code == 422


def test_csv_optional_header_merge_with_mocked_connection():
    from unittest.mock import Mock

    conn = Mock()
    conn.execute.return_value.fetchall.return_value = [
        ("A1", "https://example.com/image", "https://example.com/product")]
    products, fields = merchant.parse_csv(HEADER + A, include_fields=True)
    merged, _ = merchant._merge_optional_urls(conn, products, fields)
    assert merged[0].image_url == "https://example.com/image"
    assert merged[0].product_url == "https://example.com/product"
    products, fields = merchant.parse_csv(
        HEADER.rstrip("\n") + ",image_url\n" + A.rstrip("\n") + ",\n", include_fields=True)
    merged, _ = merchant._merge_optional_urls(conn, products, fields)
    assert merged[0].image_url is None
    assert merged[0].product_url == "https://example.com/product"


def test_bounded_route_replays_normal_json(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    monkeypatch.setattr(merchant, "preview", lambda text: {"received": text})
    response = TestClient(app).post("/admin/catalog/import/preview", json={"csv": HEADER + A})
    assert response.status_code == 200
    assert response.json() == {"received": HEADER + A}
