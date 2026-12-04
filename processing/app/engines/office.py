"""Office conversions via LibreOffice (headless) and simple spreadsheet conversions."""
import csv
import io
import os
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path

from app.core.config import settings
from app.core.errors import ToolError
from app.engines.common import Opts, OutFile, ToolResult, safe_stem

ALLOWED = {"doc", "docx", "odt", "rtf", "txt", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"}


def find_soffice():
    """SOFFICE_PATH from .env, then PATH, then the usual Windows install folders."""
    exe = settings.SOFFICE_PATH or shutil.which("soffice") or shutil.which("libreoffice")
    if not exe and os.name == "nt":
        for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")):
            cand = os.path.join(base, "LibreOffice", "program", "soffice.exe")
            if os.path.isfile(cand):
                return cand
    return exe


def _soffice():
    exe = find_soffice()
    if not exe:
        raise ToolError("LibreOffice is not installed on this server", 503)
    return exe


def to_pdf(inputs, o: Opts):
    if len(inputs) != 1:
        raise ToolError("Please provide exactly one document")
    inp = inputs[0]
    ext = (inp.ext or "").lower()
    if ext not in ALLOWED:
        ext = Path(inp.name).suffix.lstrip(".").lower()
    if ext not in ALLOWED:
        raise ToolError("Unsupported document type")
    exe = _soffice()
    work = Path(tempfile.mkdtemp(prefix="lo-"))
    try:
        src = work / f"input.{ext}"
        shutil.copyfile(inp.path, src)
        profile = work / "profile"
        cmd = [exe, f"-env:UserInstallation={profile.as_uri()}", "--headless", "--norestore",
               "--nolockcheck", "--convert-to", "pdf", "--outdir", str(work / "out"), str(src)]
        try:
            subprocess.run(cmd, cwd=work, capture_output=True, timeout=100, check=False,
                           env={**os.environ, "HOME": str(work)})
        except subprocess.TimeoutExpired:
            raise ToolError("The document took too long to convert")
        pdf = work / "out" / "input.pdf"
        if not pdf.is_file() or pdf.stat().st_size == 0:
            raise ToolError("This document could not be converted. It may be damaged or password-protected.")
        data = pdf.read_bytes()
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return ToolResult([OutFile(data, f"{safe_stem(inp.name, 'document')}.pdf", "application/pdf")],
                      {"note": "Layout is produced by LibreOffice and can differ slightly from Microsoft Office."})


def xlsx_to_csv(inputs, o: Opts):
    import openpyxl
    if len(inputs) != 1:
        raise ToolError("Please provide exactly one Excel file")
    try:
        with open(inputs[0].path, "rb") as fh:  # file object: storage keys have no .xlsx extension
            wb = openpyxl.load_workbook(fh, read_only=True, data_only=True)
            idx = o.int("sheet", 1, 1, len(wb.worksheets)) - 1
            ws = wb.worksheets[idx]
            buf = io.StringIO()
            w = csv.writer(buf)
            for row in ws.iter_rows(values_only=True):
                w.writerow(["" if c is None else c for c in row])
            wb.close()
    except ToolError:
        raise
    except Exception:
        raise ToolError("Could not read this Excel file")
    return ToolResult([OutFile(buf.getvalue().encode("utf-8-sig"),
                               f"{safe_stem(inputs[0].name, 'sheet')}.csv", "text/csv")],
                      {"sheetName": ws.title})


def csv_to_xlsx(inputs, o: Opts):
    import openpyxl
    if len(inputs) != 1:
        raise ToolError("Please provide exactly one CSV file")
    raw = inputs[0].path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    wb = openpyxl.Workbook()
    ws = wb.active
    n = 0
    for row in csv.reader(io.StringIO(text)):
        ws.append(row)
        n += 1
        if n > 200000:
            raise ToolError("The CSV has too many rows (maximum 200,000)")
    out = io.BytesIO()
    wb.save(out)
    return ToolResult([OutFile(out.getvalue(), f"{safe_stem(inputs[0].name, 'sheet')}.xlsx",
                               "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")],
                      {"rows": n})


TOOLS = {"document-to-pdf": to_pdf, "document-xlsx-to-csv": xlsx_to_csv, "document-csv-to-xlsx": csv_to_xlsx}
