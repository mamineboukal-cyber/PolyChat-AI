"""Catalog manager routes; authentication inherited from the protected admin router."""
from fastapi import APIRouter, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.api.admin.common import DetailErrorRoute, _error
from app.services import catalog, merchant_catalog

# JSON can expand CSV ASCII escapes sixfold. Cap transport bytes before decoding,
# even for chunked requests without Content-Length.
MAX_IMPORT_REQUEST_BYTES = 12_100_000


class CatalogRoute(DetailErrorRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def bounded(request: Request):
            if request.method != "POST" or not request.url.path.endswith(("/import/preview", "/import/confirm")):
                return await handler(request)
            length = request.headers.get("content-length")
            if length is not None:
                if not length.isascii() or not length.isdecimal() or len(length) > 20:
                    return _error(400, "Invalid Content-Length")
                if int(length) > MAX_IMPORT_REQUEST_BYTES:
                    return _error(413, "CSV request exceeds size limit")
            body = bytearray()
            async for chunk in request.stream():
                if len(body) + len(chunk) > MAX_IMPORT_REQUEST_BYTES:
                    return _error(413, "CSV request exceeds size limit")
                body.extend(chunk)
            # Replay the bounded body to FastAPI's standard parser and validation.
            original_receive = request.receive
            sent = False

            async def receive():
                nonlocal sent
                if not sent:
                    sent = True
                    return {"type": "http.request", "body": bytes(body), "more_body": False}
                return await original_receive()

            return await handler(Request(request.scope, receive))

        return bounded


router = APIRouter(route_class=CatalogRoute)

class ProductBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sku: str
    name: str
    category: str
    price_mad: StrictInt
    stock: StrictInt
    color: str
    warranty_months: StrictInt
    description: str = ""
    image_url: str | None = None
    product_url: str | None = None

class ImportBody(BaseModel):
    csv: str = Field(max_length=merchant_catalog.MAX_CSV_BYTES)

class ConfirmBody(ImportBody):
    token: str = Field(pattern=r"^[a-f0-9]{64}$")

@router.get("")
def list_products(search: str = Query("", max_length=300), category: str = Query("", max_length=150), stock: str = Query("", max_length=3)):
    if stock not in ("", "in", "out"):
        return _error(400, "Invalid stock filter")
    return merchant_catalog.list_products(search, category, stock)

@router.post("", status_code=201)
def create_product(body: ProductBody):
    try:
        return merchant_catalog.create(body.model_dump())
    except catalog.CatalogError as exc:
        return _error(409 if str(exc) == "SKU already exists" else 400, str(exc))

@router.post("/import/preview")
def preview_import(body: ImportBody):
    try:
        return merchant_catalog.preview(body.csv)
    except catalog.CatalogError as exc:
        return _error(400, str(exc))

@router.post("/import/confirm")
def confirm_import(body: ConfirmBody):
    try:
        return merchant_catalog.confirm(body.csv, body.token)
    except catalog.CatalogError as exc:
        return _error(409 if str(exc).startswith("Preview is stale") else 400, str(exc))

@router.put("/{sku}")
def update_product(sku: str, body: ProductBody):
    try:
        result = merchant_catalog.update(sku, body.model_dump())
        return result if result is not None else _error(404, "Product not found")
    except catalog.CatalogError as exc:
        return _error(400, str(exc))

@router.delete("/{sku}", status_code=204)
def delete_product(sku: str):
    return Response(status_code=204) if merchant_catalog.remove(sku) else _error(404, "Product not found")
