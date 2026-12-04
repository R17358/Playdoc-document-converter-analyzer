import io
import shutil

import pymupdf
import pytest
from fastapi.testclient import TestClient

from app.core.errors import ToolError
from app.engines.ocr import installed_languages
from tests.conftest import make_pdf, put, run, text_image

needs_tesseract = pytest.mark.skipif("eng" not in installed_languages(), reason="tesseract not installed")
from app.engines.office import find_soffice
needs_soffice = pytest.mark.skipif(not find_soffice(), reason="LibreOffice not installed")


@needs_tesseract
def test_ocr_image_english():
    out, meta = run("ocr-image", [(text_image("HELLO WORLD"), "t.png", "png")], {"language": "eng"})
    assert "HELLO" in out[0][1].decode().upper() and "WORLD" in out[0][1].decode().upper()


@needs_tesseract
def test_ocr_blank_image_says_so():
    from PIL import Image
    b = io.BytesIO(); Image.new("RGB", (300, 200), "white").save(b, "PNG")
    out, meta = run("ocr-image", [(b.getvalue(), "t.png", "png")])
    assert "No text" in meta["note"]


@needs_tesseract
def test_searchable_pdf_keeps_page_size_and_adds_text_layer():
    scan, _ = run("pdf-from-images", [(text_image("SEARCHABLE WORDS", (1654, 400), 140), "s.png", "png")],
                  {"pageSize": "fit"})
    src = pymupdf.open("pdf", scan[0][1])
    assert not src[0].get_text().strip()
    out, meta = run("ocr-pdf", [(scan[0][1], "s.pdf", "pdf")], {"mode": "searchable", "dpi": 150})
    res = pymupdf.open("pdf", out[0][1])
    assert "SEARCHABLE" in res[0].get_text().upper()
    assert abs(res[0].rect.width - src[0].rect.width) < 5


@needs_tesseract
def test_ocr_pdf_text_mode_and_page_limit(monkeypatch):
    scan, _ = run("pdf-from-images", [(text_image("PAGE TEXT"), "s.png", "png")])
    out, _ = run("ocr-pdf", [(scan[0][1], "s.pdf", "pdf")], {"mode": "text"})
    assert "PAGE" in out[0][1].decode().upper()
    from app.core.config import settings
    monkeypatch.setattr(settings, "OCR_MAX_PAGES", 2)
    with pytest.raises(ToolError, match="limited"):
        run("ocr-pdf", [(make_pdf(5), "s.pdf", "pdf")], {"mode": "text"})


def test_ocr_language_pack_missing_is_honest():
    if "hin" in installed_languages():
        pytest.skip("Hindi installed here")
    with pytest.raises(ToolError, match="Hindi language pack is not installed"):
        run("ocr-image", [(text_image(), "t.png", "png")], {"language": "hin"})
    with pytest.raises(ToolError, match="Unsupported language"):
        run("ocr-image", [(text_image(), "t.png", "png")], {"language": "xxx"})


@needs_soffice
def test_document_to_pdf_text_file():
    out, _ = run("document-to-pdf", [(b"Hello from LibreOffice\nSecond line", "note.txt", "txt")])
    d = pymupdf.open("pdf", out[0][1])
    assert d.page_count >= 1 and "Hello from LibreOffice" in d[0].get_text()


@needs_soffice
def test_document_to_pdf_rejects_garbage_and_bad_ext():
    with pytest.raises(ToolError):
        run("document-to-pdf", [(b"\x00\x01\x02 not a docx", "bad.docx", "docx")])
    with pytest.raises(ToolError, match="Unsupported"):
        run("document-to-pdf", [(b"x", "run.exe", "exe")])


def test_csv_xlsx_roundtrip():
    out, meta = run("document-csv-to-xlsx", [("a,b\n1,2\n3,4\n".encode(), "t.csv", "csv")])
    assert meta["rows"] == 3
    out2, _ = run("document-xlsx-to-csv", [(out[0][1], "t.xlsx", "xlsx")])
    assert out2[0][1].decode("utf-8-sig").replace("\r\n", "\n").startswith("a,b\n1,2")


# ---------------- storage safety ----------------
@pytest.mark.parametrize("key", ["../../etc/passwd", "a" * 31, "A" * 32, "/etc/passwd", "g" * 32])
def test_bad_storage_keys_rejected(key):
    from app.core.runner import execute
    with pytest.raises(ToolError):
        execute("pdf-merge", [{"key": key, "name": "x"}], {})


def test_unknown_tool():
    from app.core.runner import execute
    with pytest.raises(ToolError, match="Unknown tool"):
        execute("nope", [], {})


# ---------------- HTTP API (real isolated subprocess) ----------------
@pytest.fixture(scope="module")
def client():
    from app.main import app
    return TestClient(app)


H = {"X-Service-Key": "test-key-test-key-test-key-1234"}


def test_api_requires_service_key(client):
    assert client.post("/process", json={"tool": "pdf-merge"}).status_code == 401
    assert client.post("/process", json={"tool": "pdf-merge"}, headers={"X-Service-Key": "wrong"}).status_code == 401
    assert client.get("/tools").status_code == 401
    assert client.get("/health").status_code == 401
    assert client.get("/health/live").status_code == 200
    assert client.get("/docs").status_code == 404 and client.get("/openapi.json").status_code == 404


def test_api_health_reports_capabilities(client):
    j = client.get("/health", headers=H).json()
    assert j["tools"] >= 30 and "ocrLanguages" in j


def test_api_process_end_to_end(client):
    k1, k2 = put(make_pdf(2)), put(make_pdf(3))
    r = client.post("/process", headers=H, json={"tool": "pdf-merge", "inputs": [
        {"key": k1, "name": "a.pdf", "ext": "pdf"}, {"key": k2, "name": "b.pdf", "ext": "pdf"}]})
    assert r.status_code == 200, r.text
    out = r.json()["outputs"][0]
    assert out["filename"] == "merged.pdf" and out["mime"] == "application/pdf" and len(out["key"]) == 32


def test_api_error_mapping(client):
    k = put(make_pdf(1))
    r = client.post("/process", headers=H, json={"tool": "pdf-extract-pages", "inputs": [{"key": k, "name": "a.pdf"}],
                                                 "options": {"pages": "5"}})
    assert r.status_code == 422 and "out of range" in r.json()["detail"]
    assert client.post("/process", headers=H, json={"tool": "nope-tool", "inputs": []}).status_code == 404
    assert client.post("/process", headers=H, json={"tool": "pdf-merge", "inputs": [{"key": "../x" * 8, "name": "a"}]}).status_code == 400
    assert client.post("/process", headers=H, json={"tool": "BAD TOOL!", "inputs": []}).status_code == 422
    r = client.post("/process", headers=H, json={"tool": "pdf-merge", "inputs": [{"key": "0" * 32, "name": "a"}]})
    assert r.status_code == 404


def test_api_crash_isolated_and_reported(client, monkeypatch):
    """A job that exceeds the memory cap must not take the service down."""
    from app.core import runner
    monkeypatch.setattr(runner.settings, "PROCESSING_MEMORY_MB", 300)
    big = put(__import__("tests.conftest", fromlist=["noisy_png"]).noisy_png(2600, 2600))
    r = client.post("/process", headers=H, json={"tool": "image-convert", "inputs": [{"key": big, "name": "big.png"}],
                                                 "options": {"format": "webp"}})
    assert r.status_code in (422, 500)
    assert client.get("/health/live").status_code == 200
