import hashlib, re


def normalize_text(text):
    return re.sub(r'\s+', ' ', str(text or '')).strip().casefold()


def sha256_text(text):
    return hashlib.sha256(normalize_text(text).encode('utf-8')).hexdigest()


def sha256_file(path, chunk_size=1024 * 1024):
    digest = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(chunk_size), b''):
            digest.update(chunk)
    return digest.hexdigest()
