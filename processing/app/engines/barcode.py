"""Linear barcode generation with python-barcode, plus bulk QR/barcode label sheets."""
import csv
import io

import barcode as pybarcode
import pymupdf
from barcode.writer import ImageWriter, SVGWriter
from PIL import Image

from app.core.config import settings
from app.core.errors import ToolError
from app.engines import imaging, qr
from app.engines.common import Opts, OutFile, ToolResult, hex_to_rgb, make_zip, safe_stem

TYPES = {"code128": "Code 128", "code39": "Code 39", "ean13": "EAN-13", "ean8": "EAN-8",
         "upca": "UPC-A", "itf": "ITF"}


def _check_digit(body: str) -> str:
    """GS1 check digit for EAN-13 / EAN-8 / UPC-A bodies (without the check digit)."""
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return str((10 - total % 10) % 10)


def normalise(kind: str, data: str):
    """Validate + return (data_for_library, human_text, notes)."""
    data = data.strip()
    notes = []
    if kind in ("ean13", "ean8", "upca"):
        length = {"ean13": 13, "ean8": 8, "upca": 12}[kind]
        if not data.isdigit():
            raise ToolError(f"{TYPES[kind]} accepts digits only")
        if len(data) == length:
            body, given = data[:-1], data[-1]
            if _check_digit(body) != given:
                raise ToolError(f"Check digit is wrong. The correct last digit is {_check_digit(body)}.")
        elif len(data) == length - 1:
            body = data
            notes.append(f"Check digit {_check_digit(body)} was added automatically.")
        else:
            raise ToolError(f"{TYPES[kind]} needs {length - 1} digits (check digit is added) or {length} digits")
        return body, body + _check_digit(body), notes
    if kind == "itf":
        if not data.isdigit() or len(data) % 2:
            raise ToolError("ITF needs an even number of digits")
        return data, data, notes
    if kind == "code39":
        data = data.upper()
        if not all(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. $/+%" for c in data):
            raise ToolError("Code 39 supports A-Z, 0-9 and - . $ / + % space")
        return data, data, notes
    if not data or not data.isascii():
        raise ToolError("Code 128 supports ASCII characters only")
    return data, data, notes


def render(kind, data, fmt, o: Opts):
    body, shown, notes = normalise(kind, data)
    kwargs = {"add_checksum": o.bool("code39Checksum", False)} if kind == "code39" else {}
    if kwargs.get("add_checksum"):
        notes.append("A Code 39 modulo-43 check character was appended.")
    opts = {
        "module_width": o.float("moduleWidth", 0.33, 0.1, 1.0),
        "module_height": o.float("height", 15, 5, 60),
        "quiet_zone": o.float("margin", 6.5, 0, 25),
        "font_size": o.int("fontSize", 10, 4, 30),
        "foreground": o.color("fgColor", "#000000"),
        "background": o.color("bgColor", "#ffffff"),
        "write_text": o.bool("showText", True),
        "text_distance": 5.0,
    }
    try:
        if fmt == "svg":
            bc = pybarcode.get_barcode_class(kind)(body, writer=SVGWriter(), **kwargs)
            buf = io.BytesIO()
            bc.write(buf, opts)
            return buf.getvalue(), "image/svg+xml", shown, notes
        bc = pybarcode.get_barcode_class(kind)(body, writer=ImageWriter(format="PNG"), **kwargs)
        buf = io.BytesIO()
        bc.write(buf, {**opts, "dpi": 300})
    except ToolError:
        raise
    except Exception as e:
        raise ToolError(f"Could not create a {TYPES[kind]} barcode: {e}")
    if fmt == "png":
        return buf.getvalue(), "image/png", shown, notes
    img = Image.open(io.BytesIO(buf.getvalue())).convert("RGB")
    out = io.BytesIO()
    img.save(out, "PDF", resolution=300)
    return out.getvalue(), "application/pdf", shown, notes


def generate(inputs, o: Opts):
    kind = o.str("barcodeType", "code128", list(TYPES))
    fmt = o.str("format", "png", ["png", "svg", "pdf"])
    data, mime, shown, notes = render(kind, o.str("data", max_len=200), fmt, o)
    meta = {"encoded": shown, "notes": notes}
    if kind in ("ean13", "ean8", "upca"):
        meta["notes"].append("Retail product numbers (GTIN) must be officially allocated by GS1 "
                             "before use on products sold in shops.")
    return ToolResult([OutFile(data, f"barcode-{kind}.{fmt}", mime)], meta)


# ---------------- bulk ----------------
def _read_rows(inp):
    if inp.ext == "xlsx":
        import openpyxl
        try:
            with open(inp.path, "rb") as fh:  # file object: storage keys have no .xlsx extension
                wb = openpyxl.load_workbook(fh, read_only=True, data_only=True)
                ws = wb.worksheets[0]
                rows = [["" if c is None else str(c) for c in r] for r in ws.iter_rows(values_only=True)]
                wb.close()
        except Exception:
            raise ToolError("Could not read this Excel file")
        return rows
    raw = inp.path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    return [r for r in csv.reader(io.StringIO(text))]


def _label_sheet(items, cols):
    doc = pymupdf.open()
    pw, ph, m = 595, 842, 28
    cw = (pw - 2 * m) / cols
    ch = cw * 1.15
    rows = int((ph - 2 * m) // ch)
    per = cols * rows
    for start in range(0, len(items), per):
        page = doc.new_page(width=pw, height=ph)
        for k, (label, png) in enumerate(items[start:start + per]):
            r, c = divmod(k, cols)
            x, y = m + c * cw, m + r * ch
            page.insert_image(pymupdf.Rect(x + 8, y + 6, x + cw - 8, y + ch - 24), stream=png)
            cap = "".join(ch_ if ord(ch_) < 256 else "?" for ch_ in label)[:34]
            tw = pymupdf.get_text_length(cap, fontname="helv", fontsize=8)
            page.insert_text((x + cw / 2 - tw / 2, y + ch - 10), cap, fontsize=8, fontname="helv")
            page.draw_rect(pymupdf.Rect(x + 2, y + 2, x + cw - 2, y + ch - 2), color=(0.8, 0.8, 0.8), width=0.4)
    return doc.tobytes(garbage=3, deflate=True)


def _bulk(inputs, o: Opts, mode):
    if len(inputs) != 1:
        raise ToolError("Upload one CSV or Excel file")
    rows = [r for r in _read_rows(inputs[0]) if any(c.strip() for c in r)]
    if len(rows) < 2:
        raise ToolError("The file needs a header row and at least one data row")
    headers = [h.strip() for h in rows[0]]
    col = o.str("column", "")
    if col:
        if col not in headers:
            raise ToolError(f"Column '{col}' was not found. Columns: {', '.join(headers)[:200]}")
        ci = headers.index(col)
    else:
        ci = 0
    values = [r[ci].strip() for r in rows[1:] if len(r) > ci and r[ci].strip()]
    if not values:
        raise ToolError("That column has no values")
    if len(values) > settings.BULK_MAX_ROWS:
        raise ToolError(f"At most {settings.BULK_MAX_ROWS} rows per file")
    kind = o.str("barcodeType", "code128", list(TYPES))
    ec = o.str("errorCorrection", "M", list(qr.EC))
    fg, bg = o.color("fgColor", "#000000"), o.color("bgColor", "#ffffff")
    files, items, errors = [], [], []
    for i, v in enumerate(values, 1):
        try:
            if mode == "qr":
                img = qr.render_png(v, hex_to_rgb(fg), hex_to_rgb(bg), 400, 4, ec, "square", False)
                buf = io.BytesIO()
                img.save(buf, "PNG")
                png = buf.getvalue()
            else:
                png, _, _, _ = render(kind, v, "png", Opts({"showText": False, "fgColor": fg, "bgColor": bg}))
        except ToolError as e:
            errors.append({"row": i + 1, "value": v[:40], "error": e.message})
            continue
        files.append(OutFile(png, f"{mode}_{i:04d}_{safe_stem(v, 'code')[:30]}.png", "image/png"))
        items.append((v, png))
    if not files:
        raise ToolError("No valid codes could be created. First problem: " + errors[0]["error"])
    if o.bool("labelSheet", True):
        files.append(OutFile(_label_sheet(items, o.int("columns", 3, 1, 6)), "labels.pdf", "application/pdf"))
    meta = {"generated": len(items), "skipped": errors[:20], "skippedCount": len(errors)}
    return ToolResult([OutFile(make_zip(files), f"bulk-{mode}-codes.zip", "application/zip")], meta)


def bulk_qr(inputs, o):
    return _bulk(inputs, o, "qr")


def bulk_barcode(inputs, o):
    return _bulk(inputs, o, "barcode")


TOOLS = {"barcode-generate": generate, "qr-bulk": bulk_qr, "barcode-bulk": bulk_barcode}
