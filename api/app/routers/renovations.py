from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import RenovationItem, User
from ..schemas import RenovationCreate, RenovationOut, RenovationsResponse
from ..services.projects import get_owned_estimate, recalculate_estimate
from .estimates import _estimate_out

router = APIRouter(prefix="/api", tags=["renovations"])


def _response(db: Session, estimate) -> dict:
    items = list(
        db.scalars(
            select(RenovationItem)
            .where(RenovationItem.estimate_id == estimate.id)
            .order_by(RenovationItem.purchase_date.desc().nullslast(), RenovationItem.id.desc())
        ).all()
    )
    total = sum(float(item.amount) for item in items)
    return {
        "items": [RenovationOut.model_validate(item).model_dump(mode="json") for item in items],
        "total": round(total, 2),
        "count": len(items),
        "currency": estimate.currency,
        "estimate": _estimate_out(estimate, estimate.city),
    }


def _owned_item(db: Session, estimate_id: int, item_id: int, org_id: int) -> RenovationItem:
    item = db.scalar(
        select(RenovationItem).where(
            RenovationItem.id == item_id,
            RenovationItem.estimate_id == estimate_id,
            RenovationItem.org_id == org_id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Compra de adecuación no encontrada.")
    return item


@router.get("/estimates/{estimate_id}/renovations", response_model=RenovationsResponse)
def list_renovations(estimate_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    return _response(db, estimate)


def _ensure_not_sold(estimate) -> None:
    if (estimate.status or "analisis") == "vendido":
        raise HTTPException(
            status_code=409,
            detail="El proyecto está vendido: las adecuaciones históricas ya no se pueden modificar.",
        )


@router.post("/estimates/{estimate_id}/renovations", response_model=RenovationsResponse, status_code=status.HTTP_201_CREATED)
def create_renovation(
    estimate_id: int,
    payload: RenovationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    _ensure_not_sold(estimate)
    description = payload.description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="La descripción de la compra no puede estar vacía.")
    item = RenovationItem(
        estimate_id=estimate.id,
        org_id=user.org_id,
        description=description[:220],
        category=payload.category,
        supplier=(payload.supplier or "").strip() or None,
        amount=round(float(payload.amount), 2),
        currency=estimate.currency,
        purchase_date=payload.purchase_date,
        status=payload.status,
        notes=(payload.notes or "").strip() or None,
    )
    db.add(item)
    db.flush()
    recalculate_estimate(db, estimate)
    db.commit()
    db.refresh(estimate)
    return _response(db, estimate)


@router.put("/estimates/{estimate_id}/renovations/{item_id}", response_model=RenovationsResponse)
def update_renovation(
    estimate_id: int,
    item_id: int,
    payload: RenovationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    _ensure_not_sold(estimate)
    item = _owned_item(db, estimate_id, item_id, user.org_id)
    description = payload.description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="La descripción de la compra no puede estar vacía.")
    item.description = description[:220]
    item.category = payload.category
    item.supplier = (payload.supplier or "").strip() or None
    item.amount = round(float(payload.amount), 2)
    item.purchase_date = payload.purchase_date
    item.status = payload.status
    item.notes = (payload.notes or "").strip() or None
    db.flush()
    recalculate_estimate(db, estimate)
    db.commit()
    db.refresh(estimate)
    return _response(db, estimate)


@router.delete("/estimates/{estimate_id}/renovations/{item_id}", response_model=RenovationsResponse)
def delete_renovation(
    estimate_id: int,
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    estimate = get_owned_estimate(db, estimate_id, user.org_id)
    _ensure_not_sold(estimate)
    item = _owned_item(db, estimate_id, item_id, user.org_id)
    db.delete(item)
    db.flush()
    recalculate_estimate(db, estimate)
    db.commit()
    db.refresh(estimate)
    return _response(db, estimate)
