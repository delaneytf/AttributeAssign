from __future__ import annotations

import csv
import io


def parse_csv(file_content: bytes) -> list[dict[str, str]]:
    text = file_content.decode("utf-8-sig")  # handles BOM
    reader = csv.DictReader(io.StringIO(text))

    raw_fields = reader.fieldnames or []
    stripped_fields = [f.strip() for f in raw_fields]
    reader.fieldnames = stripped_fields

    required_columns = {"imageId", "imageUrl", "groundTruthLabel", "attributes"}
    actual_columns = set(stripped_fields)

    # Try case-insensitive match and remap columns
    lower_to_required = {c.lower(): c for c in required_columns}
    remap = {}
    for actual in stripped_fields:
        if actual not in required_columns and actual.lower() in lower_to_required:
            remap[actual] = lower_to_required[actual.lower()]

    if remap:
        reader.fieldnames = [remap.get(f, f) for f in stripped_fields]
        actual_columns = set(reader.fieldnames)

    missing = required_columns - actual_columns
    if missing:
        raise ValueError(f"Missing required columns: {missing}. Found: {stripped_fields}")

    return list(reader)


def generate_csv(rows: list[dict[str, str]]) -> str:
    output = io.StringIO()
    fieldnames = ["imageId", "imageUrl", "groundTruthLabel", "attributes"]
    writer = csv.DictWriter(output, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue()
