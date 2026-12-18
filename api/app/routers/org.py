from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import Estimate, Organization, Property, User
from ..schemas import MemberCreate, OrganizationDetail, OrganizationUpdate, UserOut
from ..security import hash_password

router = APIRouter(prefix="/api/org", tags=["organization"])


def _org_detail(db: Session, org: Organization) -> dict:
    member_count = db.scalar(select(func.count()).select_from(User).where(User.org_id == org.id)) or 0
    estimates_count = db.scalar(select(func.count()).select_from(Estimate).where(Estimate.org_id == org.id)) or 0
    listings_count = (
        db.scalar(
            select(func.count())
            .select_from(Property)
            .where(Property.is_active.is_(True), or_(Property.org_id.is_(None), Property.org_id == org.id))
        )
        or 0
    )
    private_listings_count = (
        db.scalar(
            select(func.count())
            .select_from(Property)
            .where(Property.is_active.is_(True), Property.org_id == org.id)
        )
        or 0
    )
    return {
        "id": org.id,
        "name": org.name,
        "slug": org.slug,
        "plan": org.plan,
        "created_at": org.created_at,
        "member_count": member_count,
        "estimates_count": estimates_count,
        "listings_count": listings_count,
        "private_listings_count": private_listings_count,
    }


@router.get("", response_model=OrganizationDetail)
def get_organization(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    org = db.get(Organization, user.org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="Organización no encontrada.")
    return _org_detail(db, org)


@router.patch("", response_model=OrganizationDetail)
def update_organization(
    payload: OrganizationUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    org = db.get(Organization, admin.org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="Organización no encontrada.")
    org.name = payload.name.strip()
    db.commit()
    db.refresh(org)
    return _org_detail(db, org)


@router.get("/members", response_model=list[UserOut])
def list_members(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[User]:
    return list(db.scalars(select(User).where(User.org_id == user.org_id).order_by(User.id)).all())


@router.post("/members", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def add_member(
    payload: MemberCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> User:
    email = payload.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="Ya existe un usuario con este correo.")
    member = User(
        org_id=admin.org_id,
        email=email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=payload.role,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.delete("/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propio usuario.")
    member = db.get(User, user_id)
    if member is None or member.org_id != admin.org_id:
        raise HTTPException(status_code=404, detail="Miembro no encontrado.")
    # Las estimaciones históricas se conservan sin usuario asociado.
    db.query(Estimate).filter(Estimate.user_id == member.id).update({Estimate.user_id: None})
    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
