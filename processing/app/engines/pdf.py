"""PDF tools built on PyMuPDF. Every tool: (inputs, Opts) -> ToolResult."""
import io

import pymupdf
from PIL import Image, ImageOps

from app.core.config import settings
from app.core.errors import ToolError
from app.engines import imaging
from app.engines.common import (InputFile, Opts, OutFile, ToolResult, hex_to_rgb,
                                make_zip, parse_pages, safe_stem)

pymupdf.TOOLS.mupdf_display_errors(False)
PDF = "application/pdf"


# ---------- helpers ----------
def open_pdf(inp: InputFile, password=None):
    try:
        doc = pymupdf.open(str(inp.path), filetype="pdf")
    except Exception:
        raise ToolError(f"Could not read '{inp.name}'. The PDF may be damaged.")
    if doc.needs_pass:
        if not password or not doc.authenticate(password):
            doc.close()
            raise ToolError(f"'{inp.name}' is password-protected. Unlock it first or enter the password.")
    if doc.page_count > settings.MAX_PDF_PAGES:
        doc.close()
        raise ToolError(f"PDFs are limited to {settings.MAX_PDF_PAGES} pages here")
    if doc.page_count == 0:
        doc.close()
        raise ToolError(f"'{inp.name}' has no pages")
    return doc


def save(doc) -> bytes:
    return doc.tobytes(garbage=3, deflate=True)


def one(inputs):
    if len(inputs) != 1:
        raise ToolError("Please provide exactly one PDF")
    return inputs[0]


def pdf_out(data, name):
    return OutFile(data, name, PDF)


# ---------- structure tools ----------
def merge(inputs, o: Opts):
    if len(inputs) < 2:
        raise ToolError("Choose at least two PDFs to merge")
    out = pymupdf.open()
    total = 0
    for inp in inputs:
        d = open_pdf(inp, o.str("password", None))
        total += d.page_count
        if total > settings.MAX_PDF_PAGES * 2:
            raise ToolError("The combined document is too large")
        out.insert_pdf(d)
        d.close()
    return ToolResult([pdf_out(save(out), "merged.pdf")], {"pages": total})


def split(inputs, o: Opts):
    inp = one(inputs)
    doc = open_pdf(inp)
    n = doc.page_count
    mode = o.str("mode", "ranges", ["ranges", "every", "each"])
    groups = []
    if mode == "each":
        groups = [(i, i) for i in range(n)]
    elif mode == "every":
        step = o.int("every", 1, 1, n)
        groups = [(i, min(i + step, n) - 1) for i in range(0, n, step)]
    else:
        spec = o.str("ranges")
        for tok in spec.split(","):
            idx = parse_pages(tok.strip(), n, empty_means_all=False)
            if idx != list(range(idx[0], idx[-1] + 1)):
                raise ToolError(f"'{tok.strip()}' is not a continuous range")
            groups.append((idx[0], idx[-1]))
    if len(groups) > 200:
        raise ToolError("Too many output files (maximum 200)")
    stem = safe_stem(inp.name, "document")
    files = []
    for i, (a, b) in enumerate(groups, 1):
        part = pymupdf.open()
        part.insert_pdf(doc, from_page=a, to_page=b)
        files.append(pdf_out(save(part), f"{stem}_part{i}.pdf"))
    doc.close()
    if len(files) == 1:
        return ToolResult(files, {"parts": 1})
    return ToolResult([OutFile(make_zip(files), f"{stem}_split.zip", "application/zip")],
                      {"parts": len(files)})


def _select(inputs, o, build_indices, outname):
    inp = one(inputs)
    doc = open_pdf(inp, o.str("password", None))
    idx = build_indices(doc.page_count)
    doc.select(idx)
    data = save(doc)
    return ToolResult([pdf_out(data, f"{safe_stem(inp.name, 'document')}_{outname}.pdf")],
                      {"pages": len(idx)})


def extract(inputs, o):
    spec = o.str("pages")
    return _select(inputs, o, lambda n: parse_pages(spec, n, empty_means_all=False), "extracted")


def delete(inputs, o):
    spec = o.str("pages")

    def build(n):
        gone = set(parse_pages(spec, n, empty_means_all=False))
        keep = [i for i in range(n) if i not in gone]
        if not keep:
            raise ToolError("You cannot delete every page")
        return keep

    return _select(inputs, o, build, "edited")


def rearrange(inputs, o):
    spec = o.str("order")
    return _select(inputs, o,
                   lambda n: parse_pages(spec, n, unique=False, empty_means_all=False), "reordered")


def reverse(inputs, o):
    return _select(inputs, o, lambda n: list(range(n - 1, -1, -1)), "reversed")


def rotate(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp)
    angle = int(o.str("angle", "90", ["90", "180", "270"]))
    for i in parse_pages(o.str("pages", "all"), doc.page_count):
        p = doc[i]
        p.set_rotation((p.rotation + angle) % 360)
    return ToolResult([pdf_out(save(doc), f"{safe_stem(inp.name, 'document')}_rotated.pdf")])


# ---------- compression ----------
LEVELS = {"low": (2400, 85), "medium": (1600, 68), "high": (1100, 45)}


def _recompress_images(doc, max_px, quality):
    seen = set()
    for page in doc:
        for img in page.get_images(full=True):
            xref, smask = img[0], img[1]
            if xref in seen or smask:  # leave transparent images untouched
                continue
            seen.add(xref)
            try:
                info = doc.extract_image(xref)
                raw = info["image"]
                with Image.open(io.BytesIO(raw)) as im:
                    im.load()
                    if im.mode not in ("RGB", "L"):
                        im = im.convert("RGB")
                    w, h = im.size
                    scale = min(1.0, max_px / max(w, h))
                    if scale < 1:
                        im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
                    buf = io.BytesIO()
                    im.save(buf, "JPEG", quality=quality, optimize=True)
                if len(buf.getvalue()) < len(raw):
                    page.replace_image(xref, stream=buf.getvalue())
            except Exception:
                continue


def _compress_once(path, name, level):
    doc = open_pdf(InputFile(path, name))
    if level != "lossless":
        _recompress_images(doc, *LEVELS[level])
    data = doc.tobytes(garbage=4, deflate=True, clean=True)
    doc.close()
    return data


def compress(inputs, o):
    inp = one(inputs)
    original = inp.path.read_bytes()
    level = o.str("level", "medium", ["lossless", "low", "medium", "high"])
    target_kb = o.int("targetKB", None, 10, 200000)
    attempts = ["lossless", "low", "medium", "high"] if target_kb else [level]
    best, used, reached = None, None, False
    for lv in attempts:
        data = _compress_once(inp.path, inp.name, lv)
        if best is None or len(data) < len(best):
            best, used = data, lv
        if target_kb and len(data) <= target_kb * 1024:
            best, used, reached = data, lv, True
            break
    if len(best) >= len(original):
        best, used = original, "unchanged"
    meta = {"originalBytes": len(original), "newBytes": len(best), "levelUsed": used}
    if target_kb:
        meta["targetReached"] = reached and len(best) <= target_kb * 1024
    if used == "unchanged":
        meta["note"] = "This PDF is already well optimised, so it was returned unchanged."
    return ToolResult([pdf_out(best, f"{safe_stem(inp.name, 'document')}_compressed.pdf")], meta)


# ---------- conversion ----------
def from_images(inputs, o):
    if not inputs:
        raise ToolError("Choose at least one image")
    size = o.str("pageSize", "a4", ["a4", "fit"])
    margin = o.int("margin", 18, 0, 100)
    out = pymupdf.open()
    for inp in inputs:
        im, _ = imaging.open_image(inp)
        im = imaging.flatten(im)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=92)
        w, h = im.size
        if size == "fit":
            pw, ph = w * 0.75, h * 0.75
            page = out.new_page(width=pw, height=ph)
            page.insert_image(page.rect, stream=buf.getvalue())
        else:
            pw, ph = (842, 595) if w > h else (595, 842)
            page = out.new_page(width=pw, height=ph)
            box = pymupdf.Rect(margin, margin, pw - margin, ph - margin)
            ratio = min(box.width / w, box.height / h)
            iw, ih = w * ratio, h * ratio
            x0, y0 = box.x0 + (box.width - iw) / 2, box.y0 + (box.height - ih) / 2
            page.insert_image(pymupdf.Rect(x0, y0, x0 + iw, y0 + ih), stream=buf.getvalue())
    return ToolResult([pdf_out(save(out), "images.pdf")], {"pages": len(inputs)})


def to_images(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp, o.str("password", None))
    fmt = o.str("format", "png", ["png", "jpg"])
    dpi = o.int("dpi", 150, 50, 300)
    pages = parse_pages(o.str("pages", "all"), doc.page_count)
    if len(pages) > 100:
        raise ToolError("Please select at most 100 pages at a time")
    stem = safe_stem(inp.name, "page")
    files = []
    for i in pages:
        pix = doc[i].get_pixmap(dpi=dpi, alpha=False)
        data = pix.tobytes("png") if fmt == "png" else pix.tobytes("jpg", jpg_quality=90)
        files.append(OutFile(data, f"{stem}_page{i + 1}.{fmt}", imaging.mime_of(fmt)))
    if len(files) == 1:
        return ToolResult(files, {"pages": 1})
    return ToolResult([OutFile(make_zip(files), f"{stem}_images.zip", "application/zip")],
                      {"pages": len(files)})


def to_text(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp, o.str("password", None))
    chunks = []
    for i, p in enumerate(doc, 1):
        chunks.append(f"--- Page {i} ---\n{p.get_text().strip()}\n")
    text = "\n".join(chunks)
    has_text = any(c.split("\n", 1)[1].strip() for c in chunks)
    meta = {"pages": doc.page_count}
    if not has_text:
        meta["note"] = "No text layer was found. This looks like a scanned PDF. Use the OCR tool instead."
    return ToolResult([OutFile(text.encode("utf-8"), f"{safe_stem(inp.name, 'document')}.txt",
                               "text/plain")], meta)


# ---------- stamping tools ----------
def _norm(o_rotation):
    return o_rotation % 360


def _text_at(page, visual_pt, text, size, color, opacity=1.0, angle=0, pivot=None):
    """Insert text at a point given in *visual* (rotated) coordinates, upright for the viewer.
    `pivot` (visual coordinates) is the point the text is rotated around when angle != 0."""
    p = pymupdf.Point(visual_pt) * page.derotation_matrix
    morph = None
    if angle:
        pv = pymupdf.Point(pivot or visual_pt) * page.derotation_matrix
        morph = (pv, pymupdf.Matrix(-angle))
    page.insert_text(p, text, fontsize=size, fontname="helv", color=color,
                     fill_opacity=opacity, rotate=_norm(page.rotation), morph=morph)


def _page_label(text):
    return "".join(ch if ord(ch) < 256 else "?" for ch in text)  # base-14 fonts are Latin-1 only


def watermark(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp)
    text = _page_label(o.str("text", max_len=80))
    size = o.int("fontSize", 48, 8, 200)
    opacity = o.float("opacity", 0.25, 0.05, 1)
    angle = o.int("angle", 45, -90, 90)
    color = tuple(c / 255 for c in hex_to_rgb(o.color("color", "#888888")))
    placement = o.str("placement", "center", ["center", "tile"])
    for page in doc:
        r = page.rect
        tw = pymupdf.get_text_length(text, fontname="helv", fontsize=size)
        if placement == "center":
            pts = [(r.width / 2 - tw / 2, r.height / 2 + size / 3)]
        else:
            pts = [(x, y) for y in range(int(size * 2), int(r.height), int(size * 4))
                   for x in range(int(size), int(r.width), int(tw + size * 2))]
        for pt in pts[:200]:
            _text_at(page, pt, text, size, color, opacity, angle,
                     pivot=(pt[0] + tw / 2, pt[1] - size * 0.3))
    return ToolResult([pdf_out(save(doc), f"{safe_stem(inp.name, 'document')}_watermarked.pdf")])


def page_numbers(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp)
    fmt = _page_label(o.str("format", "{n}", max_len=60))
    pos = o.str("position", "bottom-center",
                ["bottom-center", "bottom-right", "bottom-left", "top-center", "top-right", "top-left"])
    start = o.int("startAt", 1, 0, 100000)
    size = o.int("fontSize", 11, 6, 48)
    total = doc.page_count
    for i, page in enumerate(doc):
        label = fmt.replace("{n}", str(i + start)).replace("{total}", str(total + start - 1))
        r = page.rect
        tw = pymupdf.get_text_length(label, fontname="helv", fontsize=size)
        m = 28
        x = {"left": m, "center": r.width / 2 - tw / 2, "right": r.width - m - tw}[pos.split("-")[1]]
        y = r.height - m + size / 2 if pos.startswith("bottom") else m + size / 2
        _text_at(page, (x, y), label, size, (0.1, 0.1, 0.1))
    return ToolResult([pdf_out(save(doc), f"{safe_stem(inp.name, 'document')}_numbered.pdf")])


# ---------- security ----------
def protect(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp)
    user_pw = o.str("password")
    if len(user_pw) < 4:
        raise ToolError("Use a password with at least 4 characters")
    perm = pymupdf.PDF_PERM_ACCESSIBILITY
    if o.bool("allowPrint", True):
        perm |= pymupdf.PDF_PERM_PRINT | pymupdf.PDF_PERM_PRINT_HQ
    if o.bool("allowCopy", False):
        perm |= pymupdf.PDF_PERM_COPY
    data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw=user_pw,
                       owner_pw=user_pw + "-owner", permissions=perm, garbage=3, deflate=True)
    return ToolResult([pdf_out(data, f"{safe_stem(inp.name, 'document')}_protected.pdf")],
                      {"encryption": "AES-256"})


def unlock(inputs, o):
    inp = one(inputs)
    doc = open_pdf(inp, o.str("password", None))  # needs the correct password if protected
    data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_NONE, garbage=3, deflate=True)
    return ToolResult([pdf_out(data, f"{safe_stem(inp.name, 'document')}_unlocked.pdf")])


TOOLS = {
    "pdf-merge": merge, "pdf-split": split, "pdf-extract-pages": extract,
    "pdf-delete-pages": delete, "pdf-rearrange": rearrange, "pdf-reverse": reverse,
    "pdf-rotate": rotate, "pdf-compress": compress, "pdf-from-images": from_images,
    "pdf-to-images": to_images, "pdf-to-text": to_text, "pdf-watermark": watermark,
    "pdf-page-numbers": page_numbers, "pdf-protect": protect, "pdf-unlock": unlock,
}
