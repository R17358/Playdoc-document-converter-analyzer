import io
import re
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

from app.core.errors import ToolError


@dataclass
class InputFile:
    path: Path
    name: str
    ext: str = ""


@dataclass
class OutFile:
    data: bytes
    filename: str
    mime: str


@dataclass
class ToolResult:
    outputs: list = field(default_factory=list)
    meta: dict = field(default_factory=dict)


HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
_MISSING = object()


class Opts:
    """Typed, validated access to the option dict coming from the API."""

    def __init__(self, raw):
        self.raw = raw or {}

    def _get(self, key):
        v = self.raw.get(key)
        return None if v is None or v == "" else v

    def has(self, key):
        return self._get(key) is not None

    def int(self, key, default=_MISSING, lo=None, hi=None):
        v = self._get(key)
        if v is None:
            if default is _MISSING:
                raise ToolError(f"Please provide '{key}'")
            return default
        try:
            n = int(float(v))
        except (TypeError, ValueError):
            raise ToolError(f"'{key}' must be a number")
        if (lo is not None and n < lo) or (hi is not None and n > hi):
            raise ToolError(f"'{key}' must be between {lo} and {hi}")
        return n

    def float(self, key, default=_MISSING, lo=None, hi=None):
        v = self._get(key)
        if v is None:
            if default is _MISSING:
                raise ToolError(f"Please provide '{key}'")
            return default
        try:
            n = float(v)
        except (TypeError, ValueError):
            raise ToolError(f"'{key}' must be a number")
        if (lo is not None and n < lo) or (hi is not None and n > hi):
            raise ToolError(f"'{key}' must be between {lo} and {hi}")
        return n

    def str(self, key, default=_MISSING, choices=None, max_len=2000):
        v = self._get(key)
        if v is None:
            if default is _MISSING:
                raise ToolError(f"Please provide '{key}'")
            return default
        s = str(v)
        if len(s) > max_len:
            raise ToolError(f"'{key}' is too long")
        if choices and s not in choices:
            raise ToolError(f"'{key}' must be one of: {', '.join(choices)}")
        return s

    def bool(self, key, default=False):
        v = self._get(key)
        if v is None:
            return default
        if isinstance(v, bool):
            return v
        return str(v).lower() in ("1", "true", "yes", "on")

    def color(self, key, default):
        v = self._get(key)
        if v is None:
            return default
        if not HEX_RE.match(str(v)):
            raise ToolError(f"'{key}' must be a hex colour like #1a2b3c")
        return str(v)


def hex_to_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def safe_stem(name: str, fallback="file") -> str:
    stem = Path(name or "").stem
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-")[:60]
    return stem or fallback


def make_zip(files) -> bytes:
    buf = io.BytesIO()
    seen = {}
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            name = f.filename
            if name in seen:
                seen[name] += 1
                p = Path(name)
                name = f"{p.stem}_{seen[name]}{p.suffix}"
            else:
                seen[name] = 0
            z.writestr(name, f.data)
    return buf.getvalue()


def parse_pages(spec, total, unique=True, empty_means_all=True):
    """'1-3,5,8-' -> zero-based page indices. Raises ToolError with a clear message."""
    spec = (spec or "").strip().lower()
    if spec in ("", "all"):
        if empty_means_all:
            return list(range(total))
        raise ToolError("Please enter which pages, for example 1-3,5")
    out = []
    for tok in spec.split(","):
        tok = tok.strip()
        if not tok:
            continue
        m = re.fullmatch(r"(\d+)?\s*-\s*(\d+)?", tok)
        if m and (m.group(1) or m.group(2)):
            a = int(m.group(1)) if m.group(1) else 1
            b = int(m.group(2)) if m.group(2) else total
            if a > b:
                raise ToolError(f"Invalid range '{tok}'")
            rng = range(a, b + 1)
        elif re.fullmatch(r"\d+", tok):
            rng = [int(tok)]
        else:
            raise ToolError(f"Could not understand '{tok}'. Use numbers and ranges like 1-3,5")
        for p in rng:
            if p < 1 or p > total:
                raise ToolError(f"Page {p} is out of range (the document has {total} pages)")
            out.append(p - 1)
    if unique:
        seen, res = set(), []
        for p in out:
            if p not in seen:
                seen.add(p)
                res.append(p)
        out = res
    if not out:
        raise ToolError("No pages selected")
    return out
