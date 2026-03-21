"""
Pekoba Backend — utils/file_utils.py
File system helpers: save, delete, ID generation.
"""

import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def generate_id() -> str:
    """Return a compact, collision-resistant unique identifier."""
    return uuid.uuid4().hex


def utc_now() -> str:
    """Current UTC timestamp as ISO-8601 string."""
    return datetime.now(timezone.utc).isoformat()


# ---- JSON storage helpers ----

def read_json(path: Path) -> Any:
    """Read and parse a JSON file. Raises FileNotFoundError if missing."""
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path: Path, data: Any) -> None:
    """Atomically write data as pretty-printed JSON."""
    path.parent.mkdir(parents=True, exist_ok=True)
    # Write to a temp file then rename for atomicity
    tmp = path.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
    tmp.replace(path)


def delete_json(path: Path) -> bool:
    """Delete a JSON file. Returns True if deleted, False if not found."""
    if path.exists():
        path.unlink()
        return True
    return False


def list_json_files(directory: Path) -> list[Path]:
    """Return all .json files in a directory, sorted by name."""
    if not directory.exists():
        return []
    return sorted(directory.glob("*.json"))


# ---- Binary file helpers ----

def save_file(source_path: Path, dest_path: Path) -> None:
    """Copy a file from source to destination, creating parent dirs."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source_path, dest_path)


def save_bytes(data: bytes, dest_path: Path) -> None:
    """Write raw bytes to dest_path, creating parent dirs."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_bytes(data)


def delete_file(path: Path) -> bool:
    """Delete a binary file. Returns True if deleted, False if not found."""
    if path.exists():
        path.unlink()
        return True
    return False


def file_size(path: Path) -> int:
    """Return file size in bytes, or 0 if file missing."""
    return path.stat().st_size if path.exists() else 0
