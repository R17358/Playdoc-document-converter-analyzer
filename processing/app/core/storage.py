"""Shared-volume storage. Keys are random hex only -> no path traversal is possible."""
import os
import re
import secrets
from pathlib import Path

from app.core.config import settings
from app.core.errors import ToolError

KEY_RE = re.compile(r"^[a-f0-9]{32}$")


def path_for(key: str) -> Path:
    if not isinstance(key, str) or not KEY_RE.match(key):
        raise ToolError("Invalid file reference", 400)
    root = Path(settings.UPLOAD_DIR).resolve()
    p = (root / key).resolve()
    if p.parent != root:
        raise ToolError("Invalid file reference", 400)
    if not p.is_file():
        raise ToolError("Input file not found (it may have expired)", 404)
    return p


def write_output(data: bytes) -> str:
    key = secrets.token_hex(16)
    root = Path(settings.UPLOAD_DIR)
    tmp = root / f".{key}.tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, root / key)
    return key
