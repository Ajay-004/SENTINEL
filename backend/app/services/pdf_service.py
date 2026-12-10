import io
import textwrap
from pathlib import Path

import fitz

from ..config import settings


class PDFValidationError(Exception):
    pass


ALLOWED_MIME = {
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
    "binary/octet-stream",
}


def _clamav_scan(data: bytes) -> None:
    if not settings.clamav_host:
        return
    try:
        import clamd

        client = clamd.ClamdNetworkSocket(host=settings.clamav_host, port=settings.clamav_port, timeout=15)
        result = client.instream(io.BytesIO(data))
        status = (result or {}).get("stream")
        if status and status[0] == "FOUND":
            raise PDFValidationError("The uploaded file failed the malware scan and was rejected.")
    except PDFValidationError:
        raise
    except Exception:
        return


def validate_pdf(data: bytes, filename: str, content_type: str | None) -> dict:
    if not filename or not filename.lower().endswith(".pdf"):
        raise PDFValidationError("Only PDF documents are accepted.")
    if content_type and content_type.lower() not in ALLOWED_MIME:
        raise PDFValidationError("Invalid file type. Only PDF documents are accepted.")
    if not data:
        raise PDFValidationError("The uploaded file is empty.")
    if len(data) > settings.max_file_bytes:
        raise PDFValidationError(f"File exceeds the {settings.max_upload_mb} MB upload limit.")
    if not data.lstrip().startswith(b"%PDF-"):
        raise PDFValidationError("The uploaded file is not a valid PDF document.")
    if settings.block_pdf_javascript:
        lowered = data.lower()
        if b"/javascript" in lowered or b"/js" in lowered or b"/openaction" in lowered:
            raise PDFValidationError("This PDF contains active script content and was blocked by the security policy.")
    _clamav_scan(data)
    try:
        document = fitz.open(stream=data, filetype="pdf")
    except Exception:
        raise PDFValidationError("The PDF is corrupted or could not be opened.")
    try:
        if document.needs_pass:
            raise PDFValidationError("Password-protected PDFs are not supported.")
        page_count = document.page_count
        if page_count < 1:
            raise PDFValidationError("The PDF does not contain any pages.")
        embedded = []
        try:
            embedded = document.embfile_names()
        except Exception:
            embedded = []
        if embedded:
            raise PDFValidationError("PDFs with embedded file attachments are not permitted.")
    finally:
        document.close()
    return {"pageCount": page_count, "sizeBytes": len(data)}


def _ocr_page(page: fitz.Page) -> str:
    if not settings.ocr_enabled:
        return ""
    try:
        import pytesseract
        from PIL import Image

        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
        image = Image.open(io.BytesIO(pix.tobytes("png")))
        return pytesseract.image_to_string(image)
    except Exception:
        return ""


def _extract_tables(page: fitz.Page) -> str:
    try:
        finder = page.find_tables()
        tables = getattr(finder, "tables", [])
        parts: list[str] = []
        for table in tables:
            try:
                rows = table.extract()
            except Exception:
                continue
            for row in rows:
                cells = [str(cell).strip() for cell in row if cell is not None and str(cell).strip()]
                if cells:
                    parts.append(" | ".join(cells))
        return "\n".join(parts)
    except Exception:
        return ""


def extract_pages(file_path: str | Path) -> list[dict]:
    path = Path(file_path)
    if not path.exists():
        raise PDFValidationError("Stored PDF could not be located.")
    document = fitz.open(str(path))
    pages: list[dict] = []
    try:
        for index in range(document.page_count):
            page = document.load_page(index)
            text = page.get_text("text") or ""
            if len(text.strip()) < 20:
                ocr_text = _ocr_page(page)
                if len(ocr_text.strip()) > len(text.strip()):
                    text = ocr_text
            tables = _extract_tables(page)
            combined = text.strip()
            if tables:
                combined = f"{combined}\n\n[EXTRACTED TABLE]\n{tables}".strip()
            pages.append({"page": index + 1, "text": combined, "tables": tables})
    finally:
        document.close()
    return pages


def page_count(file_path: str | Path) -> int:
    path = Path(file_path)
    document = fitz.open(str(path))
    try:
        return document.page_count
    finally:
        document.close()


def render_page_png(file_path: str | Path, page_number: int, cache_file: Path) -> bytes:
    path = Path(file_path)
    if not path.exists():
        raise PDFValidationError("Stored PDF could not be located.")
    document = fitz.open(str(path))
    try:
        if page_number < 1 or page_number > document.page_count:
            raise PDFValidationError("Requested page is outside the document range.")
        if cache_file.exists():
            return cache_file.read_bytes()
        page = document.load_page(page_number - 1)
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        png = pix.tobytes("png")
        cache_file.write_bytes(png)
        return png
    finally:
        document.close()


def build_edited_pdf(title: str, body: str, source_text: str = "", operation: str = "append") -> bytes:
    """Build a text-based PDF from admin edits, optionally merged with source text."""
    header = (title or "Knowledge update").strip()
    edited = (body or "").strip()
    source = (source_text or "").strip()
    if operation == "prepend" and source:
        combined = f"{edited}\n\n--- Original document content ---\n{source}"
    elif operation == "append" and source:
        combined = f"{source}\n\n--- Admin update ---\n{edited}"
    else:
        combined = edited or source
    if not combined.strip():
        raise PDFValidationError("There is no content to publish.")

    document = fitz.open()
    try:
        page = document.new_page()
        page.set_mediabox(fitz.Rect(0, 0, 595, 842))
        y = 58
        page.insert_textbox(fitz.Rect(48, y - 22, 547, y + 16), header, fontsize=15, fontname="hebo")
        y += 36
        page.draw_line(fitz.Point(48, y - 8), fitz.Point(547, y - 8), color=(0.2, 0.2, 0.2), width=0.8)
        y += 18
        for paragraph in combined.split("\n"):
            for line in textwrap.wrap(paragraph.strip() or " ", width=105) or [""]:
                if y > 790:
                    page = document.new_page()
                    y = 58
                page.insert_text(fitz.Point(48, y), line[:220], fontsize=10, fontname="helv")
                y += 13
        return document.tobytes(garbage=3, deflate=True)
    finally:
        document.close()


def text_from_pdf(file_path: str | Path) -> str:
    return "\n".join(page.get("text", "") for page in extract_pages(file_path)).strip()
