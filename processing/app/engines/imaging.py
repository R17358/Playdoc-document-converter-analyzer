"""Shared, hardened image helpers (decompression-bomb limits, EXIF orientation, encoders)."""
import io

from PIL import Image, ImageOps

from app.core.config import settings
from app.core.errors import ToolError
from app.engines.common import InputFile

try:  # HEIC/HEIF (and AVIF) decoding
    import pillow_heif

    pillow_heif.register_heif_opener()
except Exception:  # pragma: no cover
    pass

Image.MAX_IMAGE_PIXELS = settings.MAX_IMAGE_PIXELS

FORMATS = {
    "jpg": ("JPEG", "image/jpeg", "jpg"),
    "jpeg": ("JPEG", "image/jpeg", "jpg"),
    "png": ("PNG", "image/png", "png"),
    "webp": ("WEBP", "image/webp", "webp"),
    "gif": ("GIF", "image/gif", "gif"),
    "bmp": ("BMP", "image/bmp", "bmp"),
    "tiff": ("TIFF", "image/tiff", "tiff"),
}
PIL_TO_KEY = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "GIF": "gif", "BMP": "bmp", "TIFF": "tiff"}


def open_image(inp: InputFile):
    """Returns (image, original_format_key_or_None). Image is fully loaded and upright."""
    try:
        im = Image.open(inp.path)
        w, h = im.size
        if w * h > settings.MAX_IMAGE_PIXELS:
            raise ToolError("This image is too large to process safely")
        fmt = PIL_TO_KEY.get(im.format or "")
        im.load()
        im = ImageOps.exif_transpose(im)
        return im, fmt
    except ToolError:
        raise
    except Image.DecompressionBombError:
        raise ToolError("This image is too large to process safely")
    except Exception:
        raise ToolError(f"Could not read '{inp.name}' as an image. The file may be damaged.")


def has_alpha(im) -> bool:
    return im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)


def flatten(im, bg=(255, 255, 255)):
    """Composite transparency over a background colour and return RGB."""
    if has_alpha(im):
        rgba = im.convert("RGBA")
        base = Image.new("RGBA", rgba.size, bg + (255,))
        base.alpha_composite(rgba)
        return base.convert("RGB")
    return im.convert("RGB")


def encode(im, key: str, quality=90) -> bytes:
    fmt, _, _ = FORMATS[key]
    buf = io.BytesIO()
    if fmt == "JPEG":
        flatten(im).save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
    elif fmt == "PNG":
        im.save(buf, "PNG", optimize=True)
    elif fmt == "WEBP":
        im.save(buf, "WEBP", quality=quality, method=4)
    elif fmt == "GIF":
        im.convert("RGBA" if has_alpha(im) else "RGB").save(buf, "GIF")
    elif fmt == "BMP":
        flatten(im).save(buf, "BMP")
    elif fmt == "TIFF":
        im.save(buf, "TIFF", compression="tiff_lzw")
    return buf.getvalue()


def mime_of(key):
    return FORMATS[key][1]


def ext_of(key):
    return FORMATS[key][2]
