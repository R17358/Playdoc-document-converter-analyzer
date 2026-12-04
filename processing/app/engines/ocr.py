"""OCR with Tesseract. Languages must really be installed; we never pretend otherwise."""
import io
import os
import shutil

import pymupdf
import pytesseract
from PIL import ImageOps

from app.core.config import settings
from app.core.errors import ToolError
from app.engines import imaging
from app.engines.common import Opts, OutFile, ToolResult, parse_pages, safe_stem

def _configure_tesseract():
    """Find tesseract: TESSERACT_CMD from .env, then PATH, then the usual Windows install folders."""
    cmd = settings.TESSERACT_CMD or shutil.which("tesseract")
    if not cmd and os.name == "nt":
        for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")):
            cand = os.path.join(base, "Tesseract-OCR", "tesseract.exe")
            if os.path.isfile(cand):
                cmd = cand
                break
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd


_configure_tesseract()

LANG_LABELS = {"eng": "English", "hin": "Hindi", "mar": "Marathi", "guj": "Gujarati", "tam": "Tamil",
               "ben": "Bengali", "fra": "French", "deu": "German", "spa": "Spanish"}


def installed_languages():
    try:
        return sorted(l for l in pytesseract.get_languages(config="") if l != "osd")
    except Exception:
        return []


def _lang(o: Opts) -> str:
    wanted = o.str("language", "eng", max_len=20)
    parts = wanted.split("+")
    have = installed_languages()
    if not have:
        raise ToolError("OCR engine (Tesseract) is not available on this server", 503)
    for p in parts:
        if p not in LANG_LABELS:
            raise ToolError(f"Unsupported language '{p}'")
        if p not in have:
            raise ToolError(f"The {LANG_LABELS[p]} language pack is not installed on this server. "
                            f"Install tesseract-ocr-{p} (see README).", 503)
    return wanted


def _prep(im):
    g = ImageOps.grayscale(imaging.flatten(im))
    return ImageOps.autocontrast(g, cutoff=1)


def image_to_text(inputs, o: Opts):
    if not inputs:
        raise ToolError("Please choose at least one image")
    lang = _lang(o)
    chunks = []
    for inp in inputs:
        im, _ = imaging.open_image(inp)
        try:
            text = pytesseract.image_to_string(_prep(im), lang=lang, timeout=90)
        except RuntimeError:
            raise ToolError("OCR took too long on this image. Try a smaller one.")
        chunks.append(text.strip() if len(inputs) == 1 else f"=== {inp.name} ===\n{text.strip()}")
    text = "\n\n".join(chunks)
    meta = {"characters": len(text), "language": lang}
    if not text.strip():
        meta["note"] = "No text was recognised. Try a higher-resolution, well-lit, straight image."
    return ToolResult([OutFile(text.encode("utf-8"), "ocr-text.txt", "text/plain")], meta)


def pdf_ocr(inputs, o: Opts):
    if len(inputs) != 1:
        raise ToolError("Please provide exactly one PDF")
    lang = _lang(o)
    mode = o.str("mode", "searchable", ["searchable", "text"])
    dpi = o.int("dpi", 200, 100, 300)
    try:
        doc = pymupdf.open(str(inputs[0].path), filetype="pdf")
    except Exception:
        raise ToolError("Could not read this PDF")
    if doc.needs_pass:
        raise ToolError("This PDF is password-protected. Unlock it first.")
    pages = parse_pages(o.str("pages", "all"), doc.page_count)
    if len(pages) > settings.OCR_MAX_PAGES:
        raise ToolError(f"OCR is limited to {settings.OCR_MAX_PAGES} pages per file. Use the page range option.")
    out = pymupdf.open()
    texts = []
    for i in pages:
        pix = doc[i].get_pixmap(dpi=dpi, alpha=False)
        from PIL import Image
        im = _prep(Image.frombytes("RGB", (pix.width, pix.height), pix.samples))
        try:
            if mode == "searchable":
                page_pdf = pytesseract.image_to_pdf_or_hocr(im, lang=lang, extension="pdf",
                                                            config=f"--dpi {dpi}", timeout=90)
                out.insert_pdf(pymupdf.open("pdf", page_pdf))
            else:
                texts.append(f"--- Page {i + 1} ---\n" + pytesseract.image_to_string(im, lang=lang, timeout=90).strip())
        except RuntimeError:
            raise ToolError(f"OCR took too long on page {i + 1}")
    stem = safe_stem(inputs[0].name, "document")
    meta = {"pages": len(pages), "language": lang}
    if mode == "searchable":
        data = out.tobytes(garbage=3, deflate=True)
        return ToolResult([OutFile(data, f"{stem}_searchable.pdf", "application/pdf")], meta)
    return ToolResult([OutFile("\n\n".join(texts).encode("utf-8"), f"{stem}_ocr.txt", "text/plain")], meta)


TOOLS = {"ocr-image": image_to_text, "ocr-pdf": pdf_ocr}
