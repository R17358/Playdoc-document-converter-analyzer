from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.errors import ToolError
from app.core.runner import run_isolated
from app.core.security import require_service_key

router = APIRouter(dependencies=[Depends(require_service_key)])


class InputRef(BaseModel):
    key: str = Field(min_length=32, max_length=32)
    name: str = Field(default="file", max_length=255)
    ext: str = Field(default="", max_length=10)


class ProcessRequest(BaseModel):
    tool: str = Field(min_length=3, max_length=64, pattern=r"^[a-z0-9-]+$")
    inputs: list[InputRef] = Field(default_factory=list, max_length=settings.MAX_INPUT_FILES)
    options: dict[str, Any] = Field(default_factory=dict)


@router.post("/process")
def process(req: ProcessRequest):
    # Sync handler: FastAPI runs it in a worker thread; the job itself runs in an isolated process.
    try:
        return run_isolated(req.tool, [i.model_dump() for i in req.inputs], req.options)
    except ToolError as e:
        raise HTTPException(e.status, e.message)


@router.get("/tools")
def tools():
    from app.engines import TOOLS
    return {"tools": sorted(TOOLS)}
