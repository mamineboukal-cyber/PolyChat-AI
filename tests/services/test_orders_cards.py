from app.services import orders
from app.services.conversations import product_cards


def test_token_security():
    a = orders.new_token()
    b = orders.new_token()
    assert a != b and len(a) == 47
    assert orders.token_digest(a) != a
    assert orders.token_digest(a) != orders.token_digest(b)
    assert orders.token_digest("123") is None
    assert a not in orders.redact_tracking_tokens("Please track "+a)


def test_cards_are_verified(monkeypatch):
    from app.services import catalog
    calls = []
    def fetch(skus):
        calls.extend(skus)
        return [{"sku": "X1", "name": "Laptop", "price_mad": 77, "stock": 1}]
    monkeypatch.setattr(catalog, "get_display_products", fetch, raising=False)
    source = {"kind":"product", "name":"Laptop (X1)", "content":"Product: Laptop (code X1)\nPrice: 1 MAD"}
    assert product_cards([source], "normal")[0]["price_mad"] == 77
    assert calls == ["X1"]
    assert product_cards([source], "handoff") == []
    assert product_cards([source], "inquiry") == []
    assert product_cards([source], "error") == []
    assert product_cards([{"kind":"document", "name":"Laptop (X1)"}], "normal") == []
    assert product_cards([{**source, "content":"Product: Other (code X2)"}], "normal") == []


def test_tracking_public_endpoint_and_admin_auth(monkeypatch):
    from fastapi import Depends, FastAPI
    from fastapi.testclient import TestClient

    from app.api import orders as public_orders
    from app.api.admin import orders as admin_orders
    from app.core.auth import require_admin
    from app.core.limits import limiter

    token = orders.new_token()
    monkeypatch.setattr(public_orders, "track", lambda value:
        {"reference":"ORD-ABC", "status":"processing", "updated_at":"2026-12-28T00:00:00Z"}
        if value == token else None)
    monkeypatch.setenv("ADMIN_PASSWORD", "test-password")
    monkeypatch.setenv("ADMIN_SECRET_KEY", "a" * 32)
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(public_orders.router)
    app.include_router(admin_orders.router, prefix="/admin", dependencies=[Depends(require_admin)])
    client = TestClient(app)
    for value in ["ORD-ABC", "1", orders.new_token()]:
        response = client.post("/orders/track", json={"token":value})
        assert response.status_code == 404 and response.json() == {"detail":"order not found"}
        assert value not in response.text
    assert client.get("/orders/track", params={"token":token}).status_code == 405
    response = client.post("/orders/track", json={"token":token})
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert set(response.json()) == {"reference", "status", "updated_at"}
    assert token not in response.text
    assert client.post("/admin/orders", json={"status":"received"}).status_code == 401
    assert client.patch("/admin/orders/1", json={"status":"delivered"}).status_code == 401
    assert client.get("/admin/orders").status_code == 401


def test_real_database_order_lifecycle(memory_db, db):
    order = orders.create_order("received")
    token = order["tracking_token"]
    row = db.execute("SELECT token_hash FROM merchant_orders WHERE id=%s", (order["id"],)).fetchone()
    assert row[0] == orders.token_digest(token) and row[0] != token
    assert orders.track(token)["status"] == "received"
    assert orders.track(order["reference"]) is None
    assert orders.track(orders.new_token()) is None
    assert orders.update_order(order["id"], "shipped")["status"] == "shipped"
    assert orders.track(token)["status"] == "shipped"
    assert all("tracking_token" not in o and "token_hash" not in o for o in orders.list_orders())
