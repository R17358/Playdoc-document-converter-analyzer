import io
import zipfile

import pymupdf
import pytest
from PIL import Image

from app.core.errors import ToolError
from tests.conftest import make_pdf, run, noisy_png


def scan_qr(png, name="q.png", ext="png"):
    _, meta = run("qr-scan", [(png, name, ext)])
    return meta["results"]


def gen(options, files=()):
    out, meta = run("qr-generate", list(files), options)
    return out[0], meta


@pytest.mark.parametrize("style", ["square", "dots", "rounded"])
def test_qr_roundtrip_styles(style):
    (name, data, mime), _ = gen({"qrType": "url", "data": "example.com/hello?x=1", "dotStyle": style})
    assert mime == "image/png"
    r = scan_qr(data)
    assert r and r[0]["text"] == "https://example.com/hello?x=1" and r[0]["type"] == "url"


def test_qr_colours_and_size():
    (_, data, _), _ = gen({"qrType": "text", "data": "colour test", "fgColor": "#0b3d91", "bgColor": "#fff7d6", "size": 700})
    assert Image.open(io.BytesIO(data)).size == (700, 700)
    assert scan_qr(data)[0]["text"] == "colour test"


def test_qr_transparent_png_and_jpg_pdf():
    (_, data, _), _ = gen({"qrType": "text", "data": "abc", "transparent": True})
    assert Image.open(io.BytesIO(data)).mode == "RGBA"
    (_, data, mime), _ = gen({"qrType": "text", "data": "abc", "format": "jpg"})
    assert mime == "image/jpeg" and scan_qr(data, "q.jpg", "jpg")[0]["text"] == "abc"
    (_, data, mime), _ = gen({"qrType": "text", "data": "pdf qr", "format": "pdf"})
    assert mime == "application/pdf"
    _, meta = run("qr-scan", [(data, "q.pdf", "pdf")])
    assert meta["results"][0]["text"] == "pdf qr"


def test_qr_svg_valid_and_scannable():
    (_, data, mime), _ = gen({"qrType": "text", "data": "svg qr", "format": "svg"})
    assert mime == "image/svg+xml" and data.startswith(b"<svg") and b"<script" not in data
    import xml.dom.minidom
    xml.dom.minidom.parseString(data)
    pix = pymupdf.open(stream=data, filetype="svg")[0].get_pixmap(dpi=150)
    assert scan_qr(pix.tobytes("png"))[0]["text"] == "svg qr"


def test_qr_logo_raises_error_correction():
    logo = io.BytesIO(); Image.new("RGB", (80, 80), "red").save(logo, "PNG")
    (_, data, _), meta = gen({"qrType": "url", "data": "https://example.com", "errorCorrection": "L"},
                             [(logo.getvalue(), "logo.png", "png")])
    assert meta["errorCorrection"] == "H" and meta["warnings"]
    assert scan_qr(data)[0]["text"] == "https://example.com"


def test_qr_wifi_vcard_roundtrip_and_parsing():
    (_, d, _), _ = gen({"qrType": "wifi", "ssid": "Home;Net", "wifiPassword": "p:ss,word", "wifiSecurity": "WPA"})
    r = scan_qr(d)[0]
    assert r["type"] == "wifi" and r["parsed"]["ssid"] == "Home;Net" and r["parsed"]["password"] == "p:ss,word"
    (_, d, _), _ = gen({"qrType": "vcard", "firstName": "Asha", "lastName": "Rao", "phone": "+91 98765 43210", "email": "a@b.co"})
    r = scan_qr(d)[0]
    assert r["type"] == "contact" and r["parsed"]["FN"] == "Asha Rao"


@pytest.mark.parametrize("opts,prefix", [
    ({"qrType": "phone", "phone": "+91 98765 43210"}, "tel:+919876543210"),
    ({"qrType": "email", "email": "me@x.com", "subject": "Hi there"}, "mailto:me@x.com?subject=Hi%20there"),
    ({"qrType": "whatsapp", "phone": "+91 98765 43210", "body": "hello"}, "https://wa.me/919876543210?text=hello"),
    ({"qrType": "geo", "lat": 19.07, "lng": 72.87}, "geo:19.07,72.87"),
    ({"qrType": "upi", "upiId": "shop@okbank", "upiName": "Shop", "upiAmount": 150}, "upi://pay?pa=shop%40okbank"),
])
def test_qr_types(opts, prefix):
    (_, d, _), _ = gen(opts)
    assert scan_qr(d)[0]["text"].startswith(prefix)


def test_qr_validation_and_warnings():
    with pytest.raises(ToolError):
        gen({"qrType": "url", "data": "javascript:alert(1)"})
    with pytest.raises(ToolError):
        gen({"qrType": "email", "email": "nope"})
    with pytest.raises(ToolError, match="too long"):
        gen({"qrType": "text", "data": "x" * 1300})
    _, meta = gen({"qrType": "text", "data": "x", "fgColor": "#dddddd", "bgColor": "#ffffff"})
    assert any("contrast" in w for w in meta["warnings"])
    _, meta = gen({"qrType": "text", "data": "x", "fgColor": "#ffffff", "bgColor": "#000000"})
    assert any("inverted" in w for w in meta["warnings"])


def test_scan_multiple_codes_in_one_image():
    a = gen({"qrType": "text", "data": "first"})[0][1]
    b = gen({"qrType": "text", "data": "second"})[0][1]
    sheet = Image.new("RGB", (1100, 560), "white")
    sheet.paste(Image.open(io.BytesIO(a)), (20, 20)); sheet.paste(Image.open(io.BytesIO(b)), (560, 20))
    buf = io.BytesIO(); sheet.save(buf, "PNG")
    assert {x["text"] for x in scan_qr(buf.getvalue())} == {"first", "second"}


def test_scan_nothing_found_is_not_an_error():
    out, meta = run("qr-scan", [(noisy_png(300, 300), "n.png", "png")])
    assert meta["count"] == 0 and out == [] and "No QR code" in meta["note"]


def test_scan_csv_blocks_formula_injection():
    (_, d, _), _ = gen({"qrType": "text", "data": "=HYPERLINK(\"http://evil\")"})
    out, _ = run("qr-scan", [(d, "q.png", "png")])
    assert b"'=HYPERLINK" in out[0][1]


# ---------------- barcodes ----------------
def scan_bc(png):
    _, meta = run("barcode-scan", [(png, "b.png", "png")])
    return meta["results"]


@pytest.mark.parametrize("kind,data,expect", [
    ("code128", "Hello-123", "Hello-123"),
    ("code39", "ABC-123", "ABC-123"),
    ("ean13", "590123412345", "5901234123457"),     # 12 digits -> check digit added
    ("ean13", "5901234123457", "5901234123457"),
    ("ean8", "9638507", "96385074"),
    ("upca", "03600029145", "0036000291452"),   # scanners report UPC-A as EAN-13 with a leading 0
    ("itf", "12345678", "12345678"),
])
def test_barcode_roundtrip(kind, data, expect):
    out, meta = run("barcode-generate", [], {"barcodeType": kind, "data": data})
    res = scan_bc(out[0][1])
    assert res and res[0]["text"] == expect, (kind, res)


def test_barcode_wrong_check_digit_and_bad_input():
    with pytest.raises(ToolError, match="correct last digit is 7"):
        run("barcode-generate", [], {"barcodeType": "ean13", "data": "5901234123450"})
    with pytest.raises(ToolError):
        run("barcode-generate", [], {"barcodeType": "ean13", "data": "12ab"})
    with pytest.raises(ToolError):
        run("barcode-generate", [], {"barcodeType": "itf", "data": "123"})
    with pytest.raises(ToolError):
        run("barcode-generate", [], {"barcodeType": "code39", "data": "no lowercase é"})


def test_barcode_gs1_note_and_svg_pdf():
    out, meta = run("barcode-generate", [], {"barcodeType": "ean13", "data": "590123412345", "format": "svg"})
    assert out[0][1].lstrip().startswith(b"<?xml") and any("GS1" in n for n in meta["notes"])
    out, _ = run("barcode-generate", [], {"barcodeType": "code128", "data": "x", "format": "pdf", "showText": False})
    assert out[0][2] == "application/pdf" and pymupdf.open("pdf", out[0][1]).page_count == 1


# ---------------- bulk ----------------
def test_bulk_qr_from_csv():
    csv_data = "id,name\nA1,Alice\nB2,Bob\nC3,Cara\n".encode()
    out, meta = run("qr-bulk", [(csv_data, "ids.csv", "csv")], {"column": "id", "columns": 2})
    z = zipfile.ZipFile(io.BytesIO(out[0][1]))
    pngs = [n for n in z.namelist() if n.endswith(".png")]
    assert len(pngs) == 3 and "labels.pdf" in z.namelist() and meta["generated"] == 3
    assert scan_qr(z.read(pngs[1]))[0]["text"] == "B2"


def test_bulk_barcode_skips_invalid_rows():
    csv_data = "code\n5901234123457\nBADROW\n4006381333931\n".encode()
    out, meta = run("barcode-bulk", [(csv_data, "c.csv", "csv")], {"barcodeType": "ean13", "labelSheet": False})
    assert meta["generated"] == 2 and meta["skippedCount"] == 1 and meta["skipped"][0]["row"] == 3


def test_bulk_xlsx_and_errors():
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active
    ws.append(["Student ID"]); ws.append(["S-001"]); ws.append(["S-002"])
    b = io.BytesIO(); wb.save(b)
    out, meta = run("qr-bulk", [(b.getvalue(), "s.xlsx", "xlsx")], {"column": "Student ID"})
    assert meta["generated"] == 2
    with pytest.raises(ToolError, match="not found"):
        run("qr-bulk", [(b.getvalue(), "s.xlsx", "xlsx")], {"column": "Nope"})
    with pytest.raises(ToolError, match="header row"):
        run("qr-bulk", [(b"only header\n", "s.csv", "csv")])
