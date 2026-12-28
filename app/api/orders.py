"""Separate customer tracking endpoint, never passed to an LLM."""
import json

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

from app.core.limits import limiter
from app.services.orders import track

router = APIRouter()


@router.post("/orders/track")
@limiter.limit("10/minute")
async def track_order(request: Request):
    # Avoid validation errors that echo a bearer secret.
    try:
        raw = bytearray()
        async for chunk in request.stream():
            if len(raw) + len(chunk) > 1024:
                return JSONResponse({"detail": "order not found"}, status_code=404,
                                    headers={"Cache-Control": "no-store"})
            raw.extend(chunk)
        body = json.loads(raw)
        token = body.get("token") if isinstance(body, dict) else None
    except Exception:
        token = None
    result = await run_in_threadpool(track, token)
    return JSONResponse(jsonable_encoder(result) if result else {"detail": "order not found"},
                        status_code=200 if result else 404,
                        headers={"Cache-Control": "no-store"})
