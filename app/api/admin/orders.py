from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel

from app.services.orders import create_order, list_orders, update_order

router = APIRouter()


class OrderStatus(BaseModel):
    status: Literal["received", "processing", "shipped", "delivered", "cancelled"]


@router.get("/orders")
def orders():
    return {"orders": list_orders()}


@router.post("/orders", status_code=201)
def create(body: OrderStatus, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return create_order(body.status)


@router.patch("/orders/{order_id}")
def update(order_id: int, body: OrderStatus):
    if not 0 < order_id < 2**63:
        raise HTTPException(404, "order not found")
    row = update_order(order_id, body.status)
    if not row:
        raise HTTPException(404, "order not found")
    return row
