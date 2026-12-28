from pathlib import Path
from difflib import SequenceMatcher
from PIL import Image, ImageOps
import imagehash
from .extractor import extract_text
from .hasher import normalize_text, sha256_text, sha256_file
from .scanner import IMAGE_EXTENSIONS


def analyze_records(records, progress_callback=None):
    analyzed, errors = [], []
    total = len(records)
    for index, record in enumerate(records, 1):
        item = dict(record)
        try:
            item['file_hash'] = sha256_file(record['path'])
            item['text'] = ''
            item['content_hash'] = ''
            item['image_phash'] = ''
            if Path(record['path']).suffix.lower() in IMAGE_EXTENSIONS:
                try:
                    with Image.open(record['path']) as im:
                        im = ImageOps.exif_transpose(im).convert('RGB')
                        item['image_phash'] = str(imagehash.phash(im))
                        item['image_width'], item['image_height'] = im.size
                        item['image_mode'] = im.mode
                except Exception as exc:
                    errors.append({'path': record['path'], 'error': f'Image analysis: {exc}'})
            else:
                raw = extract_text(record['path'])
                normalized = normalize_text(raw)
                item['text'] = normalized[:12000]
                item['character_count'] = len(normalized)
                item['content_hash'] = sha256_text(normalized) if normalized else ''
                item['content_preview'] = normalized[:500]
            analyzed.append(item)
        except Exception as exc:
            errors.append({'path': record.get('path'), 'error': str(exc)})
        if progress_callback:
            progress_callback(index, total, record.get('name', ''))
    return analyzed, errors
