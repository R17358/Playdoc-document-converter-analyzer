"""QR code generation (own renderer for colours, dot styles, logo, PNG/JPG/SVG/PDF)."""
import base64
import io
import re
from urllib.parse import quote

import qrcode
from PIL import Image, ImageDraw

from app.core.errors import ToolError
from app.engines import imaging
from app.engines.common import Opts, OutFile, ToolResult, hex_to_rgb

EC = {"L": qrcode.constants.ERROR_CORRECT_L, "M": qrcode.constants.ERROR_CORRECT_M,
      "Q": qrcode.constants.ERROR_CORRECT_Q, "H": qrcode.constants.ERROR_CORRECT_H}
TYPES = ["url", "text", "wifi", "vcard", "phone", "email", "sms", "whatsapp", "geo", "upi", "event"]


def _esc_wifi(s):
    return re.sub(r'([\\;,:"])', r"\\\1", s)


def _esc_v(s):
    return s.replace("\\", "\\\\").replace("\n", "\\n").replace(",", "\\,").replace(";", "\\;")


def _digits(s, name):
    d = re.sub(r"[^\d+]", "", s)
    if len(re.sub(r"\D", "", d)) < 5:
        raise ToolError(f"Enter a valid {name}")
    return d


def build_payload(o: Opts) -> str:
    t = o.str("qrType", "url", TYPES)
    if t == "url":
        u = o.str("data").strip()
        if not re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", u):
            u = "https://" + u
        if not re.match(r"^https?://[^\s]+\.[^\s]+", u, re.I) and not re.match(r"^https?://localhost", u, re.I):
            raise ToolError("Enter a valid web address starting with http:// or https://")
        return u
    if t == "text":
        return o.str("data")
    if t == "wifi":
        sec = o.str("wifiSecurity", "WPA", ["WPA", "WEP", "nopass"])
        pw = "" if sec == "nopass" else o.str("wifiPassword", "")
        if sec != "nopass" and not pw:
            raise ToolError("Enter the Wi-Fi password")
        hidden = "true" if o.bool("wifiHidden") else "false"
        return f"WIFI:T:{sec};S:{_esc_wifi(o.str('ssid'))};P:{_esc_wifi(pw)};H:{hidden};;"
    if t == "vcard":
        first, last = o.str("firstName", ""), o.str("lastName", "")
        if not (first or last):
            raise ToolError("Enter a first or last name")
        lines = ["BEGIN:VCARD", "VERSION:3.0", f"N:{_esc_v(last)};{_esc_v(first)};;;",
                 f"FN:{_esc_v((first + ' ' + last).strip())}"]
        if o.has("org"): lines.append(f"ORG:{_esc_v(o.str('org'))}")
        if o.has("phone"): lines.append(f"TEL:{_digits(o.str('phone'), 'phone number')}")
        if o.has("email"): lines.append(f"EMAIL:{_esc_v(o.str('email'))}")
        if o.has("website"): lines.append(f"URL:{_esc_v(o.str('website'))}")
        lines.append("END:VCARD")
        return "\n".join(lines)
    if t == "phone":
        return "tel:" + _digits(o.str("phone"), "phone number")
    if t == "email":
        to = o.str("email")
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", to):
            raise ToolError("Enter a valid email address")
        q = []
        if o.has("subject"): q.append("subject=" + quote(o.str("subject")))
        if o.has("body"): q.append("body=" + quote(o.str("body")))
        return f"mailto:{to}" + ("?" + "&".join(q) if q else "")
    if t == "sms":
        n = _digits(o.str("phone"), "phone number")
        return f"SMSTO:{n}:{o.str('body', '')}"
    if t == "whatsapp":
        n = re.sub(r"\D", "", o.str("phone"))
        if len(n) < 8:
            raise ToolError("Enter the number with country code, for example 919876543210")
        return f"https://wa.me/{n}" + (f"?text={quote(o.str('body'))}" if o.has("body") else "")
    if t == "geo":
        lat, lng = o.float("lat", None, -90, 90), o.float("lng", None, -180, 180)
        if lat is None or lng is None:
            raise ToolError("Enter latitude and longitude")
        return f"geo:{lat},{lng}"
    if t == "upi":
        vpa = o.str("upiId")
        if not re.match(r"^[\w.\-]{2,}@[\w.\-]{2,}$", vpa):
            raise ToolError("Enter a valid UPI ID such as name@bank")
        q = [f"pa={quote(vpa)}", f"pn={quote(o.str('upiName', ''))}", "cu=INR"]
        if o.has("upiAmount"): q.append(f"am={o.float('upiAmount', None, 0.01, 10000000):.2f}")
        if o.has("body"): q.append(f"tn={quote(o.str('body'))}")
        return "upi://pay?" + "&".join(q)
    if t == "event":
        def dt(k):
            v = re.sub(r"[-:]", "", o.str(k))
            if not re.match(r"^\d{8}T\d{6}$", v):
                raise ToolError("Use date format YYYY-MM-DDTHH:MM, for example 2026-12-31T18:30")
            return v
        s = dt("eventStart"); e = dt("eventEnd") if o.has("eventEnd") else s
        return "\n".join(["BEGIN:VEVENT", f"SUMMARY:{_esc_v(o.str('subject'))}", f"DTSTART:{s}", f"DTEND:{e}",
                          f"LOCATION:{_esc_v(o.str('location', ''))}", "END:VEVENT"])
    raise ToolError("Unsupported QR type")


def _luminance(rgb):
    def ch(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def _contrast(a, b):
    la, lb = sorted((_luminance(a), _luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def _matrix(payload, ec):
    qr = qrcode.QRCode(error_correction=EC[ec], border=0, box_size=1)
    try:
        qr.add_data(payload)
        qr.make(fit=True)
    except Exception:
        raise ToolError("That content is too long for a QR code. Shorten it or lower the error correction.")
    return qr.get_matrix()


def _in_finder(r, c, n):
    return (r < 7 and c < 7) or (r < 7 and c >= n - 7) or (r >= n - 7 and c < 7)


def render_png(payload, fg, bg, size, margin, ec, style, transparent, logo=None):
    m = _matrix(payload, ec)
    n = len(m)
    cells = n + 2 * margin
    scale = max(4, size // cells)
    px = cells * scale
    mode, bgc = ("RGBA", bg + (0,)) if transparent else ("RGB", bg)
    img = Image.new(mode, (px, px), bgc)
    d = ImageDraw.Draw(img)
    fgc = fg + ((255,) if transparent else ())
    for r in range(n):
        for c in range(n):
            if not m[r][c]:
                continue
            x, y = (c + margin) * scale, (r + margin) * scale
            if style == "square" or _in_finder(r, c, n):
                d.rectangle([x, y, x + scale - 1, y + scale - 1], fill=fgc)
            elif style == "dots":
                pad = scale * 0.12
                d.ellipse([x + pad, y + pad, x + scale - 1 - pad, y + scale - 1 - pad], fill=fgc)
            else:
                d.rounded_rectangle([x, y, x + scale - 1, y + scale - 1], radius=scale * 0.35, fill=fgc)
    if logo is not None:
        box = int(px * 0.2)
        lg = logo.convert("RGBA")
        lg.thumbnail((box, box), Image.LANCZOS)
        pad = max(4, scale // 2)
        bx, by = (px - lg.width) // 2, (px - lg.height) // 2
        d.rounded_rectangle([bx - pad, by - pad, bx + lg.width + pad, by + lg.height + pad],
                            radius=pad, fill=(255, 255, 255, 255) if transparent else bg)
        img.alpha_composite(lg, (bx, by)) if mode == "RGBA" else img.paste(lg, (bx, by), lg)
    if px != size and size:
        img = img.resize((size, size), Image.NEAREST if px > size else Image.NEAREST)
    return img


def render_svg(payload, fg, bg, size, margin, ec, style, transparent, logo=None):
    m = _matrix(payload, ec)
    n = len(m)
    cells = n + 2 * margin
    f, b = "#%02x%02x%02x" % fg, "#%02x%02x%02x" % bg
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
             f'viewBox="0 0 {cells} {cells}" shape-rendering="crispEdges">']
    if not transparent:
        parts.append(f'<rect width="{cells}" height="{cells}" fill="{b}"/>')
    path = []
    for r in range(n):
        for c in range(n):
            if not m[r][c]:
                continue
            x, y = c + margin, r + margin
            if style == "square" or _in_finder(r, c, n):
                path.append(f"M{x},{y}h1v1h-1z")
            elif style == "dots":
                parts.append(f'<circle cx="{x + .5}" cy="{y + .5}" r="0.44" fill="{f}"/>')
            else:
                parts.append(f'<rect x="{x}" y="{y}" width="1" height="1" rx="0.35" fill="{f}"/>')
    if path:
        parts.append(f'<path fill="{f}" d="{"".join(path)}"/>')
    if logo is not None:
        buf = io.BytesIO()
        lg = logo.convert("RGBA")
        lg.thumbnail((256, 256))
        lg.save(buf, "PNG")
        w = cells * 0.2
        s = min(w / lg.width, w / lg.height)
        lw, lh = lg.width * s, lg.height * s
        x, y = (cells - lw) / 2, (cells - lh) / 2
        parts.append(f'<rect x="{x - .4}" y="{y - .4}" width="{lw + .8}" height="{lh + .8}" rx=".4" fill="#fff"/>')
        parts.append(f'<image x="{x}" y="{y}" width="{lw}" height="{lh}" '
                     f'href="data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}"/>')
    parts.append("</svg>")
    return "\n".join(parts).encode()


def generate(inputs, o: Opts):
    payload = build_payload(o)
    if len(payload) > 1200:
        raise ToolError("Content is too long for a QR code (maximum 1200 characters)")
    fg_hex, bg_hex = o.color("fgColor", "#000000"), o.color("bgColor", "#ffffff")
    fg, bg = hex_to_rgb(fg_hex), hex_to_rgb(bg_hex)
    fmt = o.str("format", "png", ["png", "jpg", "svg", "pdf"])
    size = o.int("size", 512, 128, 2048)
    margin = o.int("margin", 4, 0, 16)
    ec = o.str("errorCorrection", "M", list(EC))
    style = o.str("dotStyle", "square", ["square", "dots", "rounded"])
    transparent = o.bool("transparent") and fmt in ("png", "svg")
    logo = None
    warnings = []
    if inputs:
        logo, _ = imaging.open_image(inputs[0])
        if ec != "H":
            ec = "H"
            warnings.append("Error correction was raised to H so the logo does not stop the code scanning.")
    if not transparent and _contrast(fg, bg) < 3:
        warnings.append("Low contrast between the code and background colours. Some scanners may fail.")
    if not transparent and _luminance(fg) > _luminance(bg):
        warnings.append("The code is lighter than its background (inverted). Many scanners cannot read this.")
    if fmt == "svg":
        data, mime = render_svg(payload, fg, bg, size, margin, ec, style, transparent, logo), "image/svg+xml"
    else:
        img = render_png(payload, fg, bg, size, margin, ec, style, transparent, logo)
        buf = io.BytesIO()
        if fmt == "png":
            img.save(buf, "PNG", optimize=True)
            mime = "image/png"
        elif fmt == "jpg":
            img.convert("RGB").save(buf, "JPEG", quality=95)
            mime = "image/jpeg"
        else:
            img.convert("RGB").save(buf, "PDF", resolution=150)
            mime = "application/pdf"
        data = buf.getvalue()
    return ToolResult([OutFile(data, f"qr-code.{fmt}", mime)],
                      {"warnings": warnings, "characters": len(payload), "errorCorrection": ec})


TOOLS = {"qr-generate": generate}
