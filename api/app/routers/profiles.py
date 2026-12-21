import secrets
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import Estimate, Organization, ProjectPhoto, PublicProfile, User
from ..schemas import (
    ProfilePhotoOut,
    PublicProfileOut,
    PublicProfilePublicOut,
    PublicProfileUpdate,
)
from ..seed import slugify
from ..services.projects import get_owned_estimate
from ..services.storage import IMAGE_EXTENSIONS, MAX_PHOTO_BYTES, delete_upload, resolve_upload, save_upload

router = APIRouter(prefix="/api", tags=["profiles"])


def _unique_slug(db: Session, label: str) -> str:
    base = slugify(label)[:56].strip("-") or "inmueble"
    for _ in range(10):
        candidate = f"{base}-{secrets.token_hex(3)}"
        if db.scalar(select(PublicProfile.id).where(PublicProfile.slug == candidate)) is None:
            return candidate
    return f"inmueble-{uuid4().hex[:10]}"


def _load_profile(db: Session, estimate_id: int) -> PublicProfile | None:
    return db.scalar(
        select(PublicProfile)
        .options(selectinload(PublicProfile.photos))
        .where(PublicProfile.estimate_id == estimate_id)
        .execution_options(populate_existing=True)
    )


def _get_or_create_profile(db: Session, estimate: Estimate, user: User) -> PublicProfile:
    profile = _load_profile(db, estimate.id)
    if profile is not None:
        return profile
    profile = PublicProfile(
        estimate_id=estimate.id,
        org_id=estimate.org_id,
        slug=_unique_slug(db, estimate.label or "inmueble"),
        is_published=False,
        headline=(estimate.label or "Inmueble en venta")[:220],
        description=None,
        contact_name=user.full_name,
        contact_email=user.email,
    )
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        # Otra solicitud concurrente creó el perfil primero (p. ej. doble montaje en desarrollo).
        db.rollback()
    loaded = _load_profile(db, estimate.id)
    if loaded is None:
        raise HTTPException(status_code=500, detail="No se pudo crear el perfil público.")
    return loaded


def _photo_out(profile: PublicProfile, photo: ProjectPhoto) -> dict:
    return {
        "id": photo.id,
        "file_name": photo.file_name,
        "content_type": photo.content_type,
        "size": photo.size,
        "sort_order": photo.sort_order,
        "created_at": photo.created_at,
        "url_path": f"/api/public/profiles/{profile.slug}/photos/{photo.id}",
    }


def _profile_out(profile: PublicProfile, estimate: Estimate) -> dict:
    result = estimate.result or {}
    return {
        "estimate_id": estimate.id,
        "slug": profile.slug,
        "public_path": f"/p/{profile.slug}",
        "is_published": profile.is_published,
        "headline": profile.headline,
        "description": profile.description,
        "price_override": profile.price_override,
        "suggested_price": float(result.get("sale_price") or 0.0),
        "currency": estimate.currency,
        "contact_name": profile.contact_name,
        "contact_phone": profile.contact_phone,
        "contact_email": profile.contact_email,
        "photos": [_photo_out(profile, photo) for photo in profile.photos],
        "updated_at": profile.updated_at,
    }


def _load_estimate_for_profile(db: Session, estimate_id: int) -> Estimate:
    estimate = db.scalar(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.id == estimate_id)
    )
    if estimate is None:
        raise HTTPException(status_code=404, detail="Estimación no encontrada.")
    return estimate


def _owned_profile_for_photo(db: Session, photo_id: int, org_id: int) -> tuple[ProjectPhoto, PublicProfile, Estimate]:
    photo = db.scalar(select(ProjectPhoto).where(ProjectPhoto.id == photo_id, ProjectPhoto.org_id == org_id))
    if photo is None:
        raise HTTPException(status_code=404, detail="Foto no encontrada.")
    profile_row = db.get(PublicProfile, photo.profile_id)
    if profile_row is None:
        raise HTTPException(status_code=404, detail="Perfil no encontrado.")
    profile = _load_profile(db, profile_row.estimate_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Perfil no encontrado.")
    estimate = _load_estimate_for_profile(db, profile.estimate_id)
    return photo, profile, estimate


# ------------------------------------------------------------------ perfil (propietario)
@router.get("/estimates/{estimate_id}/profile", response_model=PublicProfileOut)
def get_profile(estimate_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    profile = _get_or_create_profile(db, estimate, user)
    return _profile_out(profile, estimate)


@router.patch("/estimates/{estimate_id}/profile", response_model=PublicProfileOut)
def update_profile(
    estimate_id: int,
    payload: PublicProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    profile = _get_or_create_profile(db, estimate, user)
    data = payload.model_dump(exclude_unset=True)

    if "headline" in data:
        headline = (data["headline"] or "").strip()
        if not headline:
            raise HTTPException(status_code=422, detail="El titular del perfil no puede estar vacío.")
        profile.headline = headline[:220]
    if "description" in data:
        profile.description = (data["description"] or "").strip() or None
    if "price_override" in data:
        profile.price_override = data["price_override"]
    if "contact_name" in data:
        profile.contact_name = (data["contact_name"] or "").strip() or None
    if "contact_phone" in data:
        profile.contact_phone = (data["contact_phone"] or "").strip() or None
    if "contact_email" in data:
        profile.contact_email = str(data["contact_email"]).strip() if data["contact_email"] else None
    if "is_published" in data and data["is_published"] is not None:
        profile.is_published = bool(data["is_published"])
    db.commit()
    loaded = _load_profile(db, estimate.id)
    assert loaded is not None
    return _profile_out(loaded, estimate)


@router.post("/estimates/{estimate_id}/profile/photos", response_model=PublicProfileOut, status_code=status.HTTP_201_CREATED)
async def upload_profile_photo(
    estimate_id: int,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    profile = _get_or_create_profile(db, estimate, user)
    saved = await save_upload(file, f"profiles/{estimate.id}", IMAGE_EXTENSIONS, MAX_PHOTO_BYTES, "foto")
    next_order = max([photo.sort_order for photo in profile.photos], default=-1) + 1
    photo = ProjectPhoto(
        profile_id=profile.id,
        org_id=user.org_id,
        sort_order=next_order,
        file_name=saved["file_name"],
        stored_path=saved["stored_path"],
        content_type=saved["content_type"],
        size=saved["size"],
    )
    db.add(photo)
    db.commit()
    loaded = _load_profile(db, estimate.id)
    assert loaded is not None
    return _profile_out(loaded, estimate)


@router.post("/profile/photos/{photo_id}/cover", response_model=PublicProfileOut)
def set_profile_photo_cover(photo_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    photo, profile, estimate = _owned_profile_for_photo(db, photo_id, user.org_id)
    lowest = min([item.sort_order for item in profile.photos], default=0)
    photo.sort_order = lowest - 1
    db.commit()
    loaded = _load_profile(db, estimate.id)
    assert loaded is not None
    return _profile_out(loaded, estimate)


@router.delete("/profile/photos/{photo_id}", response_model=PublicProfileOut)
def delete_profile_photo(photo_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    photo, profile, estimate = _owned_profile_for_photo(db, photo_id, user.org_id)
    old_path = photo.stored_path
    db.delete(photo)
    db.commit()
    delete_upload(old_path)
    loaded = _load_profile(db, estimate.id)
    assert loaded is not None
    return _profile_out(loaded, estimate)


@router.get("/profile/photos/{photo_id}/content")
def get_owned_profile_photo_content(
    photo_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> FileResponse:
    """Contenido de una foto para vista previa del propietario (incluso si el perfil es borrador)."""
    photo = db.scalar(select(ProjectPhoto).where(ProjectPhoto.id == photo_id, ProjectPhoto.org_id == user.org_id))
    if photo is None:
        raise HTTPException(status_code=404, detail="Foto no encontrada.")
    path = resolve_upload(photo.stored_path)
    return FileResponse(path, media_type=photo.content_type or "image/jpeg", headers={"Cache-Control": "private, max-age=60"})


# ------------------------------------------------------------------ perfil público (sin autenticación)
@router.get("/public/profiles/{slug}", response_model=PublicProfilePublicOut)
def get_public_profile(slug: str, db: Session = Depends(get_db)) -> dict:
    profile = db.scalar(
        select(PublicProfile).options(selectinload(PublicProfile.photos)).where(PublicProfile.slug == slug)
    )
    if profile is None or not profile.is_published:
        raise HTTPException(status_code=404, detail="Perfil no disponible.")
    estimate = db.scalar(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.id == profile.estimate_id)
    )
    if estimate is None:
        raise HTTPException(status_code=404, detail="Perfil no disponible.")

    result = estimate.result or {}
    data = estimate.input or {}
    sector = estimate.sector
    city = estimate.city
    sector_snapshot = result.get("sector") or {}
    sector_name = sector_snapshot.get("name") or (sector.name if sector else None)
    location_label = f"{sector_name}, {city.name}" if sector_name else city.name
    if sector is not None:
        approx_lat, approx_lng = sector.center_lat, sector.center_lng
    else:
        approx_lat, approx_lng = round(estimate.lat, 2), round(estimate.lng, 2)
    org = db.get(Organization, profile.org_id)
    price_is_estimated = profile.price_override is None
    price = float(profile.price_override) if profile.price_override is not None else float(result.get("sale_price") or 0.0)
    photos = [
        {"id": photo.id, "url_path": f"/api/public/profiles/{profile.slug}/photos/{photo.id}", "is_cover": index == 0}
        for index, photo in enumerate(profile.photos)
    ]
    return {
        "slug": profile.slug,
        "headline": profile.headline,
        "description": profile.description,
        "price": price,
        "currency": estimate.currency,
        "price_is_estimated": price_is_estimated,
        "property_type": str(data.get("property_type") or "apartamento"),
        "area_input": float(data.get("area") or result.get("area_input") or estimate.area_m2),
        "area_unit": str(result.get("area_unit") or city.area_unit),
        "rooms": int(data.get("rooms") or 0),
        "bathrooms": float(data.get("bathrooms") or 0),
        "parking": int(data.get("parking") or 0),
        "floors": int(data.get("floors") or 1),
        "patio": bool(data.get("patio")),
        "stratum": data.get("stratum"),
        "age_years": int(data.get("age_years") or 0),
        "condition": str(data.get("condition") or "bueno"),
        "city_name": city.name,
        "sector_name": sector_name,
        "location_label": location_label,
        "approx_lat": approx_lat,
        "approx_lng": approx_lng,
        "photos": photos,
        "contact_name": profile.contact_name,
        "contact_phone": profile.contact_phone,
        "contact_email": profile.contact_email,
        "organization_name": org.name if org else None,
        "published_at": profile.updated_at,
        "updated_at": profile.updated_at,
    }


@router.get("/public/profiles/{slug}/photos/{photo_id}")
def get_public_profile_photo(slug: str, photo_id: int, db: Session = Depends(get_db)) -> FileResponse:
    profile = db.scalar(select(PublicProfile).where(PublicProfile.slug == slug, PublicProfile.is_published.is_(True)))
    if profile is None:
        raise HTTPException(status_code=404, detail="Foto no encontrada.")
    photo = db.scalar(select(ProjectPhoto).where(ProjectPhoto.id == photo_id, ProjectPhoto.profile_id == profile.id))
    if photo is None:
        raise HTTPException(status_code=404, detail="Foto no encontrada.")
    path = resolve_upload(photo.stored_path)
    return FileResponse(path, media_type=photo.content_type or "image/jpeg", headers={"Cache-Control": "public, max-age=300"})
