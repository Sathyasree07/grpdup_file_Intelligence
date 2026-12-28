import os
from pathlib import Path
from datetime import datetime

SUPPORTED = {
    '.txt', '.md', '.pdf', '.docx', '.pptx', '.xlsx', '.csv', '.json',
    '.html', '.xml', '.eml', '.jpg', '.jpeg', '.png', '.gif', '.bmp',
    '.tif', '.tiff', '.webp', '.heic'
}
IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tif', '.tiff', '.webp', '.heic'}


def scan_folder(folder):
    root = Path(folder).expanduser().resolve()
    records, errors = [], []
    for current, dirs, filenames in os.walk(root):
        dirs[:] = [d for d in dirs if d not in {'.git', '.venv', 'venv', 'node_modules', '__pycache__'}]
        for filename in filenames:
            path = Path(current) / filename
            if path.suffix.lower() not in SUPPORTED:
                continue
            try:
                st = path.stat()
                records.append({
                    'name': path.name, 'path': str(path.resolve()),
                    'format': path.suffix.lower().lstrip('.') or 'unknown',
                    'extension': path.suffix.lower(), 'size_bytes': st.st_size,
                    'modified': datetime.fromtimestamp(st.st_mtime).astimezone().isoformat(timespec='seconds'),
                    'is_image': path.suffix.lower() in IMAGE_EXTENSIONS
                })
            except OSError as exc:
                errors.append({'path': str(path), 'error': str(exc)})
    records.sort(key=lambda x: x['path'].casefold())
    return records, errors
