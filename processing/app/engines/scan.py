"""QR / barcode scanning with zxing-cpp. Never fetches or opens anything it decodes."""
import csv
import io
import re

import numpy as np
import pymupdf
import zxingcpp
from PIL import Image

from app.core.config import settings
from app.core.errors import ToolError
from app.engines import imaging
from app.engines.common import InputFile, Opts, OutFile, ToolResult

QR_NAMES = {"QRCode", "MicroQRCode", "rMQRCode"}


def classify(text: str):
    t = text.strip()
    low = t.lower()
    if low.startswith("wifi:"):
        def field(k):
            m = re.search(r"(?:^|;)" + k + r":((?:\\.|[^;])*)", t[5:])
            return re.sub(r"\\(.)", r"\1", m.group(1)) if m else ""
        return "wifi", {"ssid": field("S"), "password": field("P"), "security": field("T")}
    if low.startswith("begin:vcard"):
        parsed = {}
        for line in t.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                parsed.setdefault(k.split(";")[0].upper(), v)
        return "contact", {k: parsed[k] for k in ("FN", "ORG", "TEL", "EMAIL", "URL") if k in parsed}
    if re.match(r"^https?://", low):
        return "url", {}
    if low.startswith("mailto:"):
        return "email", {"to": t[7:].split("?")[0]}
    if low.startswith("tel:"):
        return "phone", {"number": t[4:]}
    if low.startswith(("sms:", "smsto:")):
        return "sms", {}
    if low.startswith("geo:"):
        return "location", {"coordinates": t[4:]}
    if low.startswith("upi://"):
        return "upi", {}
    return "text", {}


def _images_for(inp: InputFile):
    """Yield (page_label, numpy_image)."""
    if inp.ext == "pdf":
        try:
            doc = pymupdf.open(str(inp.path), filetype="pdf")
        except Exception:
            raise ToolError(f"Could not read '{inp.name}'")
        if doc.needs_pass:
            raise ToolError(f"'{inp.name}' is password-protected")
        for i in range(min(doc.page_count, 30)):
            pix = doc[i].get_pixmap(dpi=200, colorspace=pymupdf.csGRAY, alpha=False)
            yield i + 1, np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
    else:
        im, _ = imaging.open_image(inp)
        yield None, np.array(imaging.flatten(im).convert("L"))


def _scan(inputs, want_qr: bool):
    if not inputs:
        raise ToolError("Please choose at least one image or PDF")
    results = []
    for inp in inputs:
        for page, arr in _images_for(inp):
            found = zxingcpp.read_barcodes(arr, try_rotate=True, try_downscale=True)
            if not found:  # second pass on a downscaled copy helps with very large photos
                h, w = arr.shape[:2]
                if max(h, w) > 2000:
                    small = np.array(Image.fromarray(arr).resize((w // 2, h // 2)))
                    found = zxingcpp.read_barcodes(small, try_rotate=True)
            for r in found:
                fmt = r.format.name
                if (fmt in QR_NAMES) != want_qr:
                    continue
                kind, parsed = classify(r.text) if want_qr else ("code", {})
                results.append({"file": inp.name, "page": page, "format": fmt,
                                "type": kind, "text": r.text, "parsed": parsed})
    return results


def _csv(results):
    def safe(v):  # prevent spreadsheet formula injection
        v = "" if v is None else str(v)
        return "'" + v if v[:1] in ("=", "+", "-", "@") else v
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["file", "page", "format", "type", "text"])
    for r in results:
        w.writerow([safe(r["file"]), r["page"] or "", r["format"], r["type"], safe(r["text"])])
    return buf.getvalue().encode("utf-8-sig")


def _result(results, noun):
    meta = {"results": results, "count": len(results)}
    if not results:
        meta["note"] = f"No {noun} was found. Try a sharper, well-lit image with the code fully in view."
        return ToolResult([], meta)
    return ToolResult([OutFile(_csv(results), "scan-results.csv", "text/csv")], meta)


def scan_qr(inputs, o: Opts):
    return _result(_scan(inputs, True), "QR code")


def scan_barcode(inputs, o: Opts):
    return _result(_scan(inputs, False), "barcode")


TOOLS = {"qr-scan": scan_qr, "barcode-scan": scan_barcode}
