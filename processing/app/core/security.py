import hmac

from fastapi import Header, HTTPException, status

from app.core.config import settings


def require_service_key(x_service_key: str = Header(default="")) -> None:
    """Only the Node API (which knows the shared key) may call processing routes."""
    if not hmac.compare_digest(x_service_key.encode(), settings.PROCESSING_SERVICE_KEY.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid service key")
