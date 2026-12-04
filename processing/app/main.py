from fastapi import FastAPI

from app.api.routes import health, process

# Docs disabled: this service is internal and should not advertise its surface.
app = FastAPI(title="Paperlane Processing", docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(health.router)
app.include_router(process.router)
