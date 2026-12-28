from difflib import SequenceMatcher
from pathlib import Path
from .scanner import IMAGE_EXTENSIONS


def shingles(text, size=5):
    text = (text or '').casefold()
    if not text:
        return set()
    if len(text) <= size:
        return {text}
    return {text[i:i + size] for i in range(len(text) - size + 1)}


def _text_similarity(a, b):
    """Combine character-shingle Jaccard and sequence ratio for robust near matches."""
    if not a or not b:
        return 0.0, 0.0
    sa, sb = shingles(a), shingles(b)
    union = sa | sb
    jaccard = len(sa & sb) / len(union) if union else 0.0
    sequence = SequenceMatcher(None, a, b, autojunk=False).ratio()
    containment = len(sa & sb) / min(len(sa), len(sb)) if sa and sb else 0.0
    return max(jaccard, sequence), containment


def image_hash_distance(a, b):
    return (int(a, 16) ^ int(b, 16)).bit_count()


def compare_documents(records, threshold=0.80, containment_threshold=0.90,
                      filename_threshold=0.72, image_threshold=0.90):
    pairs = []
    for i, a in enumerate(records):
        for b in records[i + 1:]:
            pa, pb = Path(a['path']), Path(b['path'])
            ext_a, ext_b = pa.suffix.lower(), pb.suffix.lower()
            name_score = SequenceMatcher(None, pa.stem.casefold(), pb.stem.casefold(), autojunk=False).ratio()
            image_a, image_b = ext_a in IMAGE_EXTENSIONS, ext_b in IMAGE_EXTENSIONS
            relation, score, method = None, 0.0, ''

            # Exact means byte-for-byte identical. This is the only deletion-safe class.
            if a.get('file_hash') and a.get('file_hash') == b.get('file_hash'):
                relation, score, method = 'exact', 1.0, 'byte_identical_sha256'
            elif image_a and image_b:
                ha, hb = a.get('image_phash'), b.get('image_phash')
                if ha and hb:
                    distance = image_hash_distance(ha, hb)
                    score = 1.0 - distance / 64.0
                    if score >= image_threshold:
                        relation, method = ('exact' if distance == 0 else 'near'), 'perceptual_image_hash'
            elif not image_a and not image_b:
                ta, tb = a.get('text', ''), b.get('text', '')
                if ta and tb:
                    if a.get('content_hash') and a.get('content_hash') == b.get('content_hash'):
                        relation, score, method = 'exact', 1.0, 'normalized_text_hash'
                    else:
                        score, containment = _text_similarity(ta, tb)
                        if containment >= containment_threshold and (ta in tb or tb in ta):
                            relation, method = 'contains', 'text_containment'
                        elif score >= threshold:
                            relation, method = 'near', 'text_similarity'

            if relation:
                pairs.append({'a': a['path'], 'b': b['path'], 'relation': relation,
                              'similarity': round(score, 4),
                              'filename_similarity': round(name_score, 4),
                              'match_type': method})
            elif name_score >= filename_threshold:
                pairs.append({'a': a['path'], 'b': b['path'], 'relation': 'filename_only',
                              'similarity': round(score, 4),
                              'filename_similarity': round(name_score, 4),
                              'match_type': 'filename_similarity'})
    return pairs
