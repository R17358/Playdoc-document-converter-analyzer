from app.engines import barcode, image, ocr, office, pdf, qr, scan

TOOLS = {}
for _m in (pdf, image, qr, scan, barcode, ocr, office):
    TOOLS.update(_m.TOOLS)
