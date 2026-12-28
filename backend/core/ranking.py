
from datetime import datetime


def _timestamp(value):
    try:
        return datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        ).timestamp()
    except (ValueError, TypeError, OverflowError):
        return 0


def rank_latest_candidates(families, records=None):

    records = records or []

    by_path = {
        record.get("path"): record
        for record in records
    }

    ranked = []

    for family in families:

        candidates = [
            by_path[path]
            for path in family.get("files", [])
            if path in by_path
        ]

        candidates.sort(
            key=lambda record: _timestamp(
                record.get("modified")
            ),
            reverse=True
        )

        if candidates:
            pick = {
                "path": candidates[0]["path"],
                "reason": (
                    "Most recently modified candidate. "
                    "Verify before deletion."
                )
            }
        else:
            paths = family.get("files", [])

            pick = {
                "path": paths[0] if paths else "",
                "reason": "No file metadata supplied. Review manually."
            }

        ranked.append({
            **family,
            "pick": pick
        })

    return ranked
