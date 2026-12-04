import io

import pytest
from PIL import Image

from app.core.config import settings
from app.core.errors import ToolError
from tests.conftest import noisy_jpeg, noisy_png, run


def img(data):
    return Image.open(io.BytesIO(data))


def test_convert_png_to_jpg_flattens_alpha():
    rgba = Image.new("RGBA", (40, 40), (255, 0, 0, 0))
    b = io.BytesIO(); rgba.save(b, "PNG")
    out, _ = run("image-convert", [(b.getvalue(), "t.png", "png")], {"format": "jpg"})
    im = img(out[0][1])
    assert im.format == "JPEG" and im.getpixel((5, 5))[0] > 240 and im.getpixel((5, 5))[1] > 240


def test_convert_batch_zip():
    out, _ = run("image-convert", [(noisy_png(50, 50), "a.png", "png"), (noisy_png(50, 50, 2), "b.png", "png")],
                 {"format": "webp"})
    assert out[0][0].endswith(".zip")


def test_compress_to_target():
    out, meta = run("image-compress", [(noisy_jpeg(), "p.jpg", "jpg")], {"targetKB": 100})
    assert len(out[0][1]) <= 100 * 1024 and meta["files"][0]["targetReached"] is True


def test_compress_quality_reduces():
    src = noisy_jpeg(800, 600)
    out, meta = run("image-compress", [(src, "p.jpg", "jpg")], {"quality": 30})
    assert len(out[0][1]) < len(src)


def test_compress_png_lossless_ok():
    out, _ = run("image-compress", [(noisy_png(100, 100), "p.png", "png")], {})
    assert img(out[0][1]).format == "PNG"


def test_resize_keep_aspect():
    out, _ = run("image-resize", [(noisy_png(400, 200), "p.png", "png")], {"width": 100})
    assert img(out[0][1]).size == (100, 50)
    out, _ = run("image-resize", [(noisy_png(400, 200), "p.png", "png")], {"mode": "percent", "percent": 50})
    assert img(out[0][1]).size == (200, 100)


def test_resize_requires_dimension():
    with pytest.raises(ToolError):
        run("image-resize", [(noisy_png(40, 40), "p.png", "png")], {})


def test_crop_and_bounds():
    out, _ = run("image-crop", [(noisy_png(100, 100), "p.png", "png")], {"x": 10, "y": 10, "width": 30, "height": 20})
    assert img(out[0][1]).size == (30, 20)
    with pytest.raises(ToolError, match="outside"):
        run("image-crop", [(noisy_png(100, 100), "p.png", "png")], {"x": 90, "y": 0, "width": 30, "height": 20})


def test_rotate_and_flip():
    out, _ = run("image-rotate", [(noisy_png(100, 50), "p.png", "png")], {"angle": 90})
    assert img(out[0][1]).size == (50, 100)


def test_adjust_grayscale():
    out, _ = run("image-adjust", [(noisy_png(50, 50), "p.png", "png")], {"grayscale": True})
    r, g, b = img(out[0][1]).convert("RGB").getpixel((3, 3))
    assert r == g == b


def test_strip_exif():
    im = Image.new("RGB", (60, 40), "blue")
    exif = Image.Exif(); exif[0x010F] = "SecretCam"; exif[0x0112] = 1
    b = io.BytesIO(); im.save(b, "JPEG", exif=exif)
    assert b"SecretCam" in b.getvalue()
    out, _ = run("image-strip-exif", [(b.getvalue(), "p.jpg", "jpg")])
    assert b"SecretCam" not in out[0][1] and not img(out[0][1]).getexif()


def test_exif_orientation_respected():
    im = Image.new("RGB", (100, 40), "green")
    exif = Image.Exif(); exif[0x0112] = 6  # rotate 270 -> becomes 40x100
    b = io.BytesIO(); im.save(b, "JPEG", exif=exif)
    out, _ = run("image-convert", [(b.getvalue(), "p.jpg", "jpg")], {"format": "png"})
    assert img(out[0][1]).size == (40, 100)


def test_pixel_limit(monkeypatch):
    monkeypatch.setattr(settings, "MAX_IMAGE_PIXELS", 1000)
    with pytest.raises(ToolError, match="too large"):
        run("image-convert", [(noisy_png(100, 100), "p.png", "png")], {"format": "jpg"})


def test_not_an_image():
    with pytest.raises(ToolError, match="Could not read"):
        run("image-convert", [(b"this is not an image at all", "p.png", "png")], {"format": "jpg"})
