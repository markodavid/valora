from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import LegalDocument, User
from ..schemas import LegalDocumentOut
from ..services.projects import get_owned_estimate
from ..services.storage import LEGAL_EXTENSIONS, MAX_LEGAL_BYTES, delete_upload, resolve_upload, save_upload

router = APIRouter(prefix="/api", tags=["legal"])

LEGAL_STATUSES = {"pendiente", "recibido", "firmado", "radicado"}


def _doc_out(doc: LegalDocument) -> dict:
    data = LegalDocumentOut.model_validate(doc).model_dump(mode="json")
    data["has_file"] = bool(doc.stored_path)
    return data


def _parse_date(value: str | None) -> date | None:
    if value is None:
        return None
    text = value.strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Fecha inválida (usa el formato AAAA-MM-DD).") from exc


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _validate_url(value: str | None) -> str | None:
    cleaned = _clean(value)
    if cleaned and not (cleaned.startswith("http://") or cleaned.startswith("https://")):
        raise HTTPException(status_code=422, detail="La URL externa debe comenzar con http:// o https://.")
    return cleaned


def _validate_status(value: str) -> str:
    cleaned = value.strip().lower()
    if cleaned not in LEGAL_STATUSES:
        raise HTTPException(status_code=422, detail="Estado no válido. Usa: pendiente, recibido, firmado o radicado.")
    return cleaned


def _owned_document(db: Session, doc_id: int, org_id: int) -> LegalDocument:
    doc = db.scalar(select(LegalDocument).where(LegalDocument.id == doc_id, LegalDocument.org_id == org_id))
    if doc is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado.")
    return doc


@router.get("/estimates/{estimate_id}/legal-documents", response_model=list[LegalDocumentOut])
def list_legal_documents(
    estimate_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict]:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    docs = list(
        db.scalars(
            select(LegalDocument)
            .where(LegalDocument.estimate_id == estimate.id)
            .order_by(LegalDocument.created_at.desc(), LegalDocument.id.desc())
        ).all()
    )
    return [_doc_out(doc) for doc in docs]


@router.post("/estimates/{estimate_id}/legal-documents", response_model=LegalDocumentOut, status_code=status.HTTP_201_CREATED)
async def create_legal_document(
    estimate_id: int,
    title: str = Form(...),
    doc_type: str = Form(...),
    doc_status: str = Form("pendiente", alias="status"),
    issued_at: str | None = Form(None),
    notes: str | None = Form(None),
    external_url: str | None = Form(None),
    file: UploadFile | None = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    clean_title = title.strip()
    clean_type = doc_type.strip()
    if not clean_title:
        raise HTTPException(status_code=422, detail="El título del documento no puede estar vacío.")
    if not clean_type:
        raise HTTPException(status_code=422, detail="El tipo de documento no puede estar vacío.")

    saved = None
    if file is not None and file.filename:
        saved = await save_upload(file, f"legal/{estimate.id}", LEGAL_EXTENSIONS, MAX_LEGAL_BYTES, "documento")

    doc = LegalDocument(
        estimate_id=estimate.id,
        org_id=user.org_id,
        title=clean_title[:220],
        doc_type=clean_type[:80],
        status=_validate_status(doc_status or "pendiente"),
        issued_at=_parse_date(issued_at),
        notes=_clean(notes),
        external_url=_validate_url(external_url),
        file_name=saved["file_name"] if saved else None,
        stored_path=saved["stored_path"] if saved else None,
        content_type=saved["content_type"] if saved else None,
        file_size=saved["size"] if saved else None,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _doc_out(doc)


@router.patch("/legal-documents/{doc_id}", response_model=LegalDocumentOut)
async def update_legal_document(
    doc_id: int,
    title: str | None = Form(None),
    doc_type: str | None = Form(None),
    doc_status: str | None = Form(None, alias="status"),
    issued_at: str | None = Form(None),
    notes: str | None = Form(None),
    external_url: str | None = Form(None),
    file: UploadFile | None = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = _owned_document(db, doc_id, user.org_id)
    if title is not None:
        clean_title = title.strip()
        if not clean_title:
            raise HTTPException(status_code=422, detail="El título del documento no puede estar vacío.")
        doc.title = clean_title[:220]
    if doc_type is not None:
        clean_type = doc_type.strip()
        if not clean_type:
            raise HTTPException(status_code=422, detail="El tipo de documento no puede estar vacío.")
        doc.doc_type = clean_type[:80]
    if doc_status is not None:
        doc.status = _validate_status(doc_status)
    if issued_at is not None:
        doc.issued_at = _parse_date(issued_at)
    if notes is not None:
        doc.notes = _clean(notes)
    if external_url is not None:
        doc.external_url = _validate_url(external_url)

    old_path = doc.stored_path
    if file is not None and file.filename:
        saved = await save_upload(file, f"legal/{doc.estimate_id}", LEGAL_EXTENSIONS, MAX_LEGAL_BYTES, "documento")
        doc.file_name = saved["file_name"]
        doc.stored_path = saved["stored_path"]
        doc.content_type = saved["content_type"]
        doc.file_size = saved["size"]
        if old_path and old_path != doc.stored_path:
            delete_upload(old_path)

    db.commit()
    db.refresh(doc)
    return _doc_out(doc)


@router.get("/legal-documents/{doc_id}/download")
def download_legal_document(doc_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> FileResponse:
    doc = _owned_document(db, doc_id, user.org_id)
    if not doc.stored_path:
        raise HTTPException(status_code=404, detail="El documento no tiene archivo adjunto.")
    path = resolve_upload(doc.stored_path)
    return FileResponse(
        path,
        media_type=doc.content_type or "application/octet-stream",
        filename=doc.file_name or "documento",
    )


@router.delete("/legal-documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_legal_document(doc_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    doc = _owned_document(db, doc_id, user.org_id)
    old_path = doc.stored_path
    db.delete(doc)
    db.commit()
    delete_upload(old_path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
