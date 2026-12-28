"""The admin routes, mounted by app/main.py under /admin behind app.core.auth.require_admin:
every route needs the admin's token. One module per dashboard page.
"""
from fastapi import APIRouter

from app.api.admin import (
    catalog,
    conversations,
    documents,
    gaps,
    inquiries,
    orders,
    playground,
    reports,
    saved_answers,
    settings,
)

router = APIRouter()
router.include_router(documents.router)
router.include_router(inquiries.router, prefix="/inquiries")
router.include_router(saved_answers.router, prefix="/saved-answers")
router.include_router(conversations.router)
router.include_router(gaps.router)
router.include_router(settings.router)
router.include_router(reports.router)

router.include_router(catalog.router, prefix="/catalog")
router.include_router(orders.router)
router.include_router(playground.router)
