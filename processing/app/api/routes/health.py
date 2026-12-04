from fastapi import APIRouter, Depends

from app.core.security import require_service_key

router = APIRouter(prefix="/health", tags=["health"])


@router.get("/live")
def live():
    """Unauthenticated liveness probe for Docker healthchecks (internal network only)."""
    return {"status": "ok"}


@router.get("", dependencies=[Depends(require_service_key)])
def health():
    from app.engines import TOOLS
    from app.engines.ocr import installed_languages
    from app.engines.office import find_soffice
    return {"status": "ok", "service": "processing", "version": "1.0.0", "tools": len(TOOLS),
            "ocrLanguages": installed_languages(), "libreoffice": bool(find_soffice())}
