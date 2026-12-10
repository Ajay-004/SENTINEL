import hashlib
import re
import shutil
from pathlib import Path

from ..config import settings

_SAFE = re.compile(r"[^A-Za-z0-9._-]+")


def safe_filename(name: str) -> str:
    cleaned = _SAFE.sub("_", (name or "document").strip())
    cleaned = cleaned.strip("._-") or "document"
    return cleaned[:120]


def save_bytes(document_id: str, original_name: str, data: bytes) -> tuple[Path, str, int]:
    safe = safe_filename(original_name)
    if not safe.lower().endswith(".pdf"):
        safe = f"{safe}.pdf"
    path = settings.vault_dir / f"{document_id}_{safe}"
    path.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    return path, digest, len(data)


def resolve_document_path(path_value: str | Path) -> Path:
    raw = Path(path_value)
    root = settings.vault_dir.resolve()
    candidates: list[Path] = []
    if raw.is_absolute():
        candidates.append(raw)
        # Fallback for records saved with a stale machine-specific absolute path.
        if raw.name:
            candidates.append(settings.vault_dir / raw.name)
    else:
        candidates.append(settings.vault_dir / raw)

    seen: set[str] = set()
    primary: Path | None = None
    for candidate in candidates:
        try:
            resolved = candidate.resolve()
            resolved.relative_to(root)
        except Exception:
            continue
        key = str(resolved).lower()
        if key in seen:
            continue
        seen.add(key)
        if primary is None:
            primary = resolved
        if resolved.exists() and resolved.is_file():
            return resolved

    if primary is None:
        raise ValueError("Invalid document storage path.")
    return primary


def delete_file(path_value: str | None) -> None:
    if not path_value:
        return
    try:
        path = resolve_document_path(path_value)
    except ValueError:
        return
    try:
        if path.exists() and path.is_file():
            path.unlink()
    except OSError:
        pass


def delete_page_cache(document_id: str) -> None:
    cache_dir = settings.page_cache_dir / document_id
    if cache_dir.exists():
        shutil.rmtree(cache_dir, ignore_errors=True)


def page_cache_path(document_id: str, page: int) -> Path:
    folder = settings.page_cache_dir / document_id
    folder.mkdir(parents=True, exist_ok=True)
    return folder / f"page-{page}.png"
