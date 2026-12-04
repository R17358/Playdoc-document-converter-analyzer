"""Image tools built on Pillow."""
import io

from PIL import Image, ImageEnhance, ImageFilter, ImageOps

from app.core.errors import ToolError
from app.engines import imaging
from app.engines.common import Opts, OutFile, ToolResult, make_zip, safe_stem


def _need(inputs):
    if not inputs:
        raise ToolError("Please choose at least one image")
    return inputs


def _pack(files, meta=None, zipname="images.zip"):
    if len(files) == 1:
        return ToolResult(files, meta or {})
    return ToolResult([OutFile(make_zip(files), zipname, "application/zip")], meta or {})


def convert(inputs, o: Opts):
    fmt = o.str("format", "jpg", ["jpg", "png", "webp", "gif", "bmp", "tiff"])
    quality = o.int("quality", 90, 1, 100)
    files = []
    for inp in _need(inputs):
        im, _ = imaging.open_image(inp)
        data = imaging.encode(im, fmt, quality)
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}.{imaging.ext_of(fmt)}",
                             imaging.mime_of(fmt)))
    return _pack(files, {"count": len(files), "format": fmt}, "converted.zip")


# ----- compression -----
def _scaled(im, factor):
    w, h = im.size
    return im.resize((max(1, int(w * factor)), max(1, int(h * factor))), Image.LANCZOS)


def _encode_lossy(im, key, q):
    return imaging.encode(im, key, q)


def _png_quantized(im):
    buf = io.BytesIO()
    im.convert("RGBA").quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(buf, "PNG", optimize=True)
    return buf.getvalue()


def _fit_to_target(im, key, target, png_lossy):
    """Return (bytes, info). Tries quality search first, then progressive downscaling."""
    scale = 1.0
    cur = im
    for _ in range(14):
        if key in ("jpg", "webp"):
            lo, hi, best = 5, 95, None
            while lo <= hi:
                mid = (lo + hi) // 2
                data = _encode_lossy(cur, key, mid)
                if len(data) <= target:
                    best, lo = (data, mid), mid + 1
                else:
                    hi = mid - 1
            if best:
                return best[0], {"quality": best[1], "scale": round(scale, 2)}
        else:  # png
            data = imaging.encode(cur, "png")
            if len(data) > target and png_lossy:
                data = _png_quantized(cur)
            if len(data) <= target:
                return data, {"scale": round(scale, 2)}
        scale *= 0.85
        cur = _scaled(im, scale)
        if min(cur.size) < 32:
            break
    return None, {}


def compress(inputs, o: Opts):
    quality = o.int("quality", 75, 5, 95)
    target_kb = o.int("targetKB", None, 5, 50000)
    png_lossy = o.bool("pngLossy", False)
    files, rows = [], []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)
        orig = inp.path.read_bytes()
        key = fmt if fmt in ("jpg", "png", "webp") else "jpg"
        info = {}
        if target_kb:
            data, info = _fit_to_target(im, key, target_kb * 1024, png_lossy or key == "png" and True)
            reached = data is not None
            if not reached:
                data = _encode_lossy(_scaled(im, 0.1), key, 5)
        else:
            if key == "png":
                data = _png_quantized(im) if png_lossy else imaging.encode(im, "png")
            else:
                data = _encode_lossy(im, key, quality)
            reached = None
            if len(data) >= len(orig) and key == fmt:
                data, info = orig, {"note": "already optimised"}
        rows.append({"name": inp.name, "originalBytes": len(orig), "newBytes": len(data),
                     "targetReached": reached, **info})
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_compressed.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"files": rows}, "compressed.zip")


# ----- geometry -----
def _out_key(fmt, o):
    choice = o.str("format", "keep", ["keep", "jpg", "png", "webp"])
    if choice != "keep":
        return choice
    return fmt if fmt in imaging.FORMATS else "png"


def resize(inputs, o: Opts):
    mode = o.str("mode", "pixels", ["pixels", "percent"])
    files = []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)
        w, h = im.size
        if mode == "percent":
            f = o.float("percent", 50, 1, 400) / 100
            nw, nh = w * f, h * f
        else:
            tw, th = o.int("width", None, 1, 20000), o.int("height", None, 1, 20000)
            if tw is None and th is None:
                raise ToolError("Enter a width, a height, or both")
            if o.bool("keepAspect", True):
                if tw and th:
                    f = min(tw / w, th / h)
                elif tw:
                    f = tw / w
                else:
                    f = th / h
                nw, nh = w * f, h * f
            else:
                nw, nh = tw or w, th or h
        nw, nh = max(1, round(nw)), max(1, round(nh))
        if nw * nh > 50_000_000:
            raise ToolError("The requested size is too large")
        key = _out_key(fmt, o)
        data = imaging.encode(im.resize((nw, nh), Image.LANCZOS), key, o.int("quality", 90, 1, 100))
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_{nw}x{nh}.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"count": len(files)}, "resized.zip")


def crop(inputs, o: Opts):
    files = []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)
        x, y = o.int("x", 0, 0), o.int("y", 0, 0)
        w, h = o.int("width", None, 1), o.int("height", None, 1)
        if x + w > im.width or y + h > im.height:
            raise ToolError(f"The crop area is outside the image ({im.width}x{im.height} px)")
        key = _out_key(fmt, o)
        data = imaging.encode(im.crop((x, y, x + w, y + h)), key, 92)
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_cropped.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"count": len(files)}, "cropped.zip")


def rotate(inputs, o: Opts):
    angle = o.int("angle", 90, -360, 360)
    files = []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)
        if o.bool("flipH"):
            im = ImageOps.mirror(im)
        if o.bool("flipV"):
            im = ImageOps.flip(im)
        if angle % 360:
            im = im.convert("RGBA").rotate(-angle, expand=True, resample=Image.BICUBIC)
        key = _out_key(fmt, o)
        if key == "jpg":
            im = imaging.flatten(im)
        data = imaging.encode(im, key, 92)
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_rotated.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"count": len(files)}, "rotated.zip")


def adjust(inputs, o: Opts):
    files = []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)
        alpha = im.getchannel("A") if imaging.has_alpha(im) else None
        rgb = im.convert("RGB")
        rgb = ImageEnhance.Brightness(rgb).enhance(o.float("brightness", 1, 0.1, 3))
        rgb = ImageEnhance.Contrast(rgb).enhance(o.float("contrast", 1, 0.1, 3))
        rgb = ImageEnhance.Color(rgb).enhance(o.float("saturation", 1, 0, 3))
        rgb = ImageEnhance.Sharpness(rgb).enhance(o.float("sharpness", 1, 0, 4))
        blur = o.float("blur", 0, 0, 20)
        if blur:
            rgb = rgb.filter(ImageFilter.GaussianBlur(blur))
        if o.bool("grayscale"):
            rgb = ImageOps.grayscale(rgb).convert("RGB")
        if o.bool("sepia"):
            g = ImageOps.grayscale(rgb)
            rgb = ImageOps.colorize(g, "#2b1a0a", "#f3e2c3", mid="#9a7a52")
        if alpha is not None:
            rgb = rgb.convert("RGBA")
            rgb.putalpha(alpha)
        key = _out_key(fmt, o)
        data = imaging.encode(rgb, key, 92)
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_edited.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"count": len(files)}, "edited.zip")


def strip_exif(inputs, o: Opts):
    files = []
    for inp in _need(inputs):
        im, fmt = imaging.open_image(inp)  # exif_transpose bakes in orientation first
        if im.mode not in ("RGB", "RGBA", "L"):
            im = im.convert("RGBA" if imaging.has_alpha(im) else "RGB")
        clean = Image.frombytes(im.mode, im.size, im.tobytes())  # raw pixel copy: no metadata survives
        key = fmt if fmt in ("jpg", "png", "webp") else "png"
        data = imaging.encode(clean, key, 95)
        files.append(OutFile(data, f"{safe_stem(inp.name, 'image')}_clean.{imaging.ext_of(key)}",
                             imaging.mime_of(key)))
    return _pack(files, {"count": len(files)}, "clean.zip")


TOOLS = {
    "image-convert": convert, "image-compress": compress, "image-resize": resize,
    "image-crop": crop, "image-rotate": rotate, "image-adjust": adjust,
    "image-strip-exif": strip_exif,
}
