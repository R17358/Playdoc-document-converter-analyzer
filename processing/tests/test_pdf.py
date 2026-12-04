import io
import zipfile

import pymupdf
import pytest

from app.core.errors import ToolError
from tests.conftest import make_pdf, noisy_jpeg, run, text_image


def pages(data):
    return pymupdf.open("pdf", data).page_count


def test_merge():
    out, meta = run("pdf-merge", [(make_pdf(2), "a.pdf", "pdf"), (make_pdf(3), "b.pdf", "pdf")])
    assert pages(out[0][1]) == 5 and meta["pages"] == 5


def test_merge_needs_two():
    with pytest.raises(ToolError):
        run("pdf-merge", [(make_pdf(2), "a.pdf", "pdf")])


def test_split_ranges_zip():
    out, _ = run("pdf-split", [(make_pdf(6), "d.pdf", "pdf")], {"mode": "ranges", "ranges": "1-2,3-6"})
    z = zipfile.ZipFile(io.BytesIO(out[0][1]))
    counts = sorted(pages(z.read(n)) for n in z.namelist())
    assert counts == [2, 4]


def test_split_every():
    out, meta = run("pdf-split", [(make_pdf(5), "d.pdf", "pdf")], {"mode": "every", "every": 2})
    assert meta["parts"] == 3


def test_extract_delete_rearrange_reverse():
    src = make_pdf(5)
    out, _ = run("pdf-extract-pages", [(src, "d.pdf", "pdf")], {"pages": "2-3,5"})
    d = pymupdf.open("pdf", out[0][1])
    assert d.page_count == 3 and "Page 2" in d[0].get_text() and "Page 5" in d[2].get_text()
    out, _ = run("pdf-delete-pages", [(src, "d.pdf", "pdf")], {"pages": "1,5"})
    assert pages(out[0][1]) == 3
    out, _ = run("pdf-rearrange", [(src, "d.pdf", "pdf")], {"order": "3,1,1"})
    d = pymupdf.open("pdf", out[0][1])
    assert d.page_count == 3 and "Page 3" in d[0].get_text()
    out, _ = run("pdf-reverse", [(src, "d.pdf", "pdf")])
    assert "Page 5" in pymupdf.open("pdf", out[0][1])[0].get_text()


def test_bad_ranges():
    with pytest.raises(ToolError, match="out of range"):
        run("pdf-extract-pages", [(make_pdf(3), "d.pdf", "pdf")], {"pages": "9"})
    with pytest.raises(ToolError, match="every page"):
        run("pdf-delete-pages", [(make_pdf(2), "d.pdf", "pdf")], {"pages": "1-2"})
    with pytest.raises(ToolError):
        run("pdf-extract-pages", [(make_pdf(3), "d.pdf", "pdf")], {"pages": "abc"})


def test_rotate():
    out, _ = run("pdf-rotate", [(make_pdf(2), "d.pdf", "pdf")], {"angle": "90", "pages": "1"})
    d = pymupdf.open("pdf", out[0][1])
    assert d[0].rotation == 90 and d[1].rotation == 0


def _image_pdf():
    doc = pymupdf.open()
    for _ in range(2):
        p = doc.new_page()
        p.insert_image(p.rect, stream=noisy_jpeg(1800, 1400))
    return doc.tobytes()


def test_compress_reduces_image_pdf():
    src = _image_pdf()
    out, meta = run("pdf-compress", [(src, "d.pdf", "pdf")], {"level": "high"})
    assert meta["newBytes"] < meta["originalBytes"] * 0.6
    assert pages(out[0][1]) == 2


def test_compress_target_size():
    src = _image_pdf()
    out, meta = run("pdf-compress", [(src, "d.pdf", "pdf")], {"targetKB": 400})
    assert meta["targetReached"] is True and len(out[0][1]) <= 400 * 1024


def test_compress_never_grows():
    src = make_pdf(1)
    out, meta = run("pdf-compress", [(src, "d.pdf", "pdf")], {"level": "high"})
    assert len(out[0][1]) <= len(src)


def test_from_images_and_back():
    out, meta = run("pdf-from-images", [(text_image(), "a.png", "png"), (text_image("TWO"), "b.png", "png")])
    assert pages(out[0][1]) == 2
    out2, _ = run("pdf-to-images", [(out[0][1], "x.pdf", "pdf")], {"format": "png", "dpi": 100})
    z = zipfile.ZipFile(io.BytesIO(out2[0][1]))
    assert len(z.namelist()) == 2 and z.namelist()[0].endswith(".png")


def test_to_images_single_page_returns_image():
    out, _ = run("pdf-to-images", [(make_pdf(3), "x.pdf", "pdf")], {"format": "jpg", "pages": "2"})
    assert out[0][2] == "image/jpeg"


def test_to_text():
    out, meta = run("pdf-to-text", [(make_pdf(2), "x.pdf", "pdf")])
    assert b"Page 2 hello world" in out[0][1]


def test_to_text_scanned_note():
    pdf, _ = run("pdf-from-images", [(text_image(), "a.png", "png")])
    _, meta = run("pdf-to-text", [(pdf[0][1], "x.pdf", "pdf")])
    assert "OCR" in meta["note"]


def test_watermark_and_numbers():
    out, _ = run("pdf-watermark", [(make_pdf(2), "x.pdf", "pdf")], {"text": "CONFIDENTIAL"})
    assert "CONFIDENTIAL" in pymupdf.open("pdf", out[0][1])[0].get_text()
    out, _ = run("pdf-page-numbers", [(make_pdf(3), "x.pdf", "pdf")], {"format": "Page {n} of {total}"})
    d = pymupdf.open("pdf", out[0][1])
    assert "Page 3 of 3" in d[2].get_text()


def test_stamp_on_rotated_page_is_upright():
    """Numbers on a rotated page must read upright for the viewer (checked with OCR)."""
    import pytesseract
    from PIL import Image
    src = pymupdf.open("pdf", make_pdf(1))
    src[0].set_rotation(90)
    out, _ = run("pdf-page-numbers", [(src.tobytes(), "x.pdf", "pdf")],
                 {"format": "N{n}Z", "fontSize": 28, "startAt": 7})
    pix = pymupdf.open("pdf", out[0][1])[0].get_pixmap(dpi=150)
    im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    assert "N7Z" in pytesseract.image_to_string(im).replace(" ", "")


def test_protect_and_unlock():
    out, _ = run("pdf-protect", [(make_pdf(2), "x.pdf", "pdf")], {"password": "s3cret!"})
    locked = out[0][1]
    d = pymupdf.open("pdf", locked)
    assert d.needs_pass
    with pytest.raises(ToolError, match="password"):
        run("pdf-unlock", [(locked, "x.pdf", "pdf")], {"password": "wrong"})
    out, _ = run("pdf-unlock", [(locked, "x.pdf", "pdf")], {"password": "s3cret!"})
    assert not pymupdf.open("pdf", out[0][1]).needs_pass


def test_locked_pdf_needs_password_for_other_tools():
    out, _ = run("pdf-protect", [(make_pdf(2), "x.pdf", "pdf")], {"password": "s3cret!"})
    with pytest.raises(ToolError, match="password"):
        run("pdf-extract-pages", [(out[0][1], "x.pdf", "pdf")], {"pages": "1"})


def test_corrupt_pdf():
    with pytest.raises(ToolError, match="damaged|Could not"):
        run("pdf-merge", [(b"%PDF-1.4 not really", "a.pdf", "pdf"), (b"junk", "b.pdf", "pdf")])


@pytest.mark.parametrize("rot", [0, 90, 180])
def test_watermark_is_centred_on_any_page_rotation(rot):
    import numpy as np
    d = pymupdf.open(); p = d.new_page(); p.set_rotation(rot)
    out, _ = run("pdf-watermark", [(d.tobytes(), "x.pdf", "pdf")],
                 {"text": "WATERMARK", "fontSize": 60, "opacity": 1, "angle": 45, "color": "#000000"})
    pix = pymupdf.open("pdf", out[0][1])[0].get_pixmap(dpi=72, colorspace=pymupdf.csGRAY)
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
    ys, xs = np.where(a < 128)
    assert abs(xs.mean() - a.shape[1] / 2) < 15 and abs(ys.mean() - a.shape[0] / 2) < 15
