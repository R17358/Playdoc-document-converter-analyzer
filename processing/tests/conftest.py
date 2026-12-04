import io
import os
import secrets
import tempfile
from pathlib import Path

_TMP = tempfile.mkdtemp(prefix="pl-test-")
os.environ["UPLOAD_DIR"] = _TMP
os.environ["PROCESSING_SERVICE_KEY"] = "test-key-test-key-test-key-1234"

import pymupdf  # noqa: E402
import pytest  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

from app.core.runner import execute  # noqa: E402


def put(data: bytes) -> str:
    key = secrets.token_hex(16)
    (Path(_TMP) / key).write_bytes(data)
    return key


def read(key: str) -> bytes:
    return (Path(_TMP) / key).read_bytes()


def run(tool, files=(), options=None):
    """files: list of (bytes, name, ext). Returns (list[(filename, bytes, mime)], meta)."""
    inputs = [{"key": put(b), "name": n, "ext": e} for b, n, e in files]
    res = execute(tool, inputs, options or {})
    return [(o["filename"], read(o["key"]), o["mime"]) for o in res["outputs"]], res["meta"]


def make_pdf(pages=3, prefix="Page"):
    doc = pymupdf.open()
    for i in range(pages):
        p = doc.new_page()
        p.insert_text((72, 100), f"{prefix} {i + 1} hello world", fontsize=20)
    return doc.tobytes()


def noisy_png(w=1200, h=900, seed=1):
    import random
    rnd = random.Random(seed)
    im = Image.frombytes("RGB", (w, h), bytes(rnd.getrandbits(8) for _ in range(w * h * 3)))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def noisy_jpeg(w=1600, h=1200):
    im = Image.open(io.BytesIO(noisy_png(w, h)))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=95)
    return buf.getvalue()


def text_image(text="HELLO WORLD", size=(900, 220), font_size=90):
    im = Image.new("RGB", size, "white")
    d = ImageDraw.Draw(im)
    d.text((30, 40), text, fill="black", font=ImageFont.load_default(size=font_size))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
def pdf3():
    return make_pdf(3)
