"""Admin-only isolated agent preview; mounted under /admin by the protected router."""
import os

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.agent import playground
from app.api.admin.common import DetailErrorRoute
from app.core.limits import limiter
from app.services.admin_conversations import MESSAGE_MAX_CHARS

router = APIRouter(route_class=DetailErrorRoute)
PLAYGROUND_RATE_LIMIT = os.getenv("PLAYGROUND_RATE_LIMIT") or "10/minute"


class PlaygroundRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=MESSAGE_MAX_CHARS)

    @field_validator("question")
    @classmethod
    def nonblank(cls, text):
        if not text.strip():
            raise ValueError("question cannot be blank")
        return text.strip()


@router.post("/playground")
@limiter.limit(PLAYGROUND_RATE_LIMIT)
def preview_answer(request: Request, body: PlaygroundRequest):
    return playground.test_answer(body.question)
