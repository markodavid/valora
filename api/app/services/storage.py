"""Almacenamiento local de archivos subidos (documentos legales y fotos del perfil público).

En producción conviene reemplazar este módulo por un bucket S3/Supabase Storage manteniendo
las mismas funciones (`save_upload`, `resolve_upload`, `delete_upload`).
"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

from fastapi import HTTPException, UploadFile

from ..config import settings

LEGAL_EXTENSIONS = {".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".webp", ".xlsx", ".xls", ".txt"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_LEGAL_BYTES = 15 * 1024 * 1024
MAX_PHOTO_BYTES = 8 * 1024 * 1024


def uploads_root() -> Path:
    root = Path(settings.upload_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


async def save_upload(
    file: UploadFile,
    subdir: str,
    allowed_extensions: set[str],
    max_bytes: int,
    label: str = "archivo",
) -> dict[str, Any]:
    original = Path(file.filename or label).name.strip() or label
    extension = Path(original).suffix.lower()
    if extension not in allowed_extensions:
        allowed = ", ".join(sorted(allowed_extensions))
        raise HTTPException(status_code=400, detail=f"Extensión no permitida para {label}. Usa: {allowed}.")
    content = await file.read(max_bytes + 1)
    if not content:
        raise HTTPException(status_code=400, detail="El archivo está vacío.")
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"El archivo supera el límite de {max_bytes // (1024 * 1024)} MB.")

    folder = uploads_root() / subdir
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{extension}"
    (folder / stored_name).write_bytes(content)

    content_type = file.content_type or "application/octet-stream"
    if extension in IMAGE_EXTENSIONS and not content_type.startswith("image/"):
        content_type = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}[extension]
    elif not content_type or content_type == "application/octet-stream":
        content_type = {".pdf": "application/pdf", ".txt": "text/plain"}.get(extension, content_type)

    return {
        "file_name": original[:255],
        "stored_path": f"{subdir.strip('/')}/{stored_name}",
        "content_type": content_type[:100],
        "size": len(content),
    }


def resolve_upload(relative_path: str | None) -> Path:
    if not relative_path:
        raise HTTPException(status_code=404, detail="Archivo no encontrado.")
    root = uploads_root().resolve()
    target = (root / relative_path).resolve()
    if target != root and root not in target.parents:
        raise HTTPException(status_code=404, detail="Archivo no encontrado.")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Archivo no encontrado.")
    return target


def delete_upload(relative_path: str | None) -> None:
    if not relative_path:
        return
    try:
        root = uploads_root().resolve()
        target = (root / relative_path).resolve()
        if target != root and root in target.parents:
            target.unlink(missing_ok=True)
    except OSError:
        pass
