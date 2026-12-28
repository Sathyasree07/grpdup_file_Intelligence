
from pathlib import Path
import csv
import json
import io
import email
from email import policy

TEXT_EXTENSIONS = {
    ".txt", ".md", ".csv", ".json", ".html", ".htm", ".xml"
}


def _read_text_file(path):
    return Path(path).read_text(encoding="utf-8", errors="replace")


def _extract_pdf(path):
    import fitz

    pages = []
    with fitz.open(path) as document:
        for page in document:
            text = page.get_text("text").strip()

            # Scanned PDF pages often have no embedded text.
            if not text:
                try:
                    import pytesseract
                    from PIL import Image

                    pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
                    image = Image.open(
                        io.BytesIO(pix.tobytes("png"))
                    )
                    text = pytesseract.image_to_string(image).strip()
                except Exception:
                    pass

            if text:
                pages.append(text)

    return "\n".join(pages)


def _extract_docx(path):
    from docx import Document

    document = Document(path)
    parts = []

    for paragraph in document.paragraphs:
        if paragraph.text.strip():
            parts.append(paragraph.text)

    for table in document.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text for cell in row.cells))

    return "\n".join(parts)


def _extract_pptx(path):
    from pptx import Presentation

    presentation = Presentation(path)
    parts = []

    for slide_number, slide in enumerate(presentation.slides, start=1):
        parts.append(f"Slide {slide_number}")

        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False):
                text = shape.text.strip()
                if text:
                    parts.append(text)

            if getattr(shape, "has_table", False):
                for row in shape.table.rows:
                    parts.append(
                        " | ".join(cell.text for cell in row.cells)
                    )

    return "\n".join(parts)


def _extract_xlsx(path):
    from openpyxl import load_workbook

    workbook = load_workbook(
        path,
        read_only=True,
        data_only=True
    )

    parts = []

    try:
        for sheet in workbook.worksheets:
            parts.append(f"Sheet: {sheet.title}")

            for row in sheet.iter_rows(values_only=True):
                values = [
                    str(value) for value in row
                    if value is not None
                ]

                if values:
                    parts.append(" | ".join(values))
    finally:
        workbook.close()

    return "\n".join(parts)


def _extract_eml(path):
    with open(path, "rb") as file:
        message = email.message_from_binary_file(
            file,
            policy=policy.default
        )

    parts = []

    for header in ("subject", "from", "to", "date"):
        value = message.get(header)
        if value:
            parts.append(f"{header.title()}: {value}")

    if message.is_multipart():
        for part in message.walk():
            if part.get_content_type() == "text/plain":
                try:
                    parts.append(part.get_content())
                except Exception:
                    payload = part.get_payload(decode=True)
                    if payload:
                        parts.append(
                            payload.decode("utf-8", errors="replace")
                        )
    elif message.get_content_type() == "text/plain":
        try:
            parts.append(message.get_content())
        except Exception:
            pass

    return "\n".join(parts)


def _extract_image_ocr(path):
    try:
        import pytesseract
        from PIL import Image, ImageOps

        image = Image.open(path)
        image = ImageOps.exif_transpose(image).convert("RGB")

        return pytesseract.image_to_string(image).strip()
    except Exception:
        return ""


def extract_text(file_path):
    """
    Extract readable text from supported files.
    Returns an empty string only when no text could be extracted.
    """
    path = Path(file_path)
    extension = path.suffix.lower()

    try:
        if extension in TEXT_EXTENSIONS:
            return _read_text_file(path)

        if extension == ".pdf":
            return _extract_pdf(path)

        if extension == ".docx":
            return _extract_docx(path)

        if extension == ".pptx":
            return _extract_pptx(path)

        if extension == ".xlsx":
            return _extract_xlsx(path)

        if extension == ".eml":
            return _extract_eml(path)

        if extension in {
            ".jpg", ".jpeg", ".png", ".bmp",
            ".tif", ".tiff", ".webp"
        }:
            return _extract_image_ocr(path)

        # HEIC requires pillow-heif to be installed and registered.
        if extension == ".heic":
            try:
                from pillow_heif import register_heif_opener
                register_heif_opener()
                return _extract_image_ocr(path)
            except Exception:
                return ""

        return ""

    except Exception as error:
        raise RuntimeError(
            f"Could not extract {path.name}: {error}"
        ) from error
