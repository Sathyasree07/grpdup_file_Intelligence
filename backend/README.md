# Dupey backend

PowerShell (from this backend folder):

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

API docs: http://127.0.0.1:8000/docs

Image support: JPG/JPEG/PNG/GIF/BMP/TIFF/WEBP and HEIC inventory; perceptual image matching is enabled for formats Pillow can decode. HEIC may require an additional Pillow plugin. Text-based PDF/DOCX/PPTX/XLSX and common text formats are supported. Scanned PDFs need OCR and are not OCR'd here.
