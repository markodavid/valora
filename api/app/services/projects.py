"""Lógica compartida de proyectos: estimaciones, adecuaciones y recálculo del negocio."""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..models import Estimate, RenovationItem
from ..schemas import ValuationResult
from .valuation import reassess_final_price


def get_owned_estimate(db: Session, estimate_id: int, org_id: int) -> Estimate:
    """Devuelve la estimación de la organización o lanza 404."""
    row = db.scalar(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.id == estimate_id, Estimate.org_id == org_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Estimación no encontrada.")
    return row


def renovation_total_for(db: Session, estimate_id: int) -> float:
    total = db.scalar(
        select(func.coalesce(func.sum(RenovationItem.amount), 0.0)).where(RenovationItem.estimate_id == estimate_id)
    )
    return float(total or 0.0)


def recalculate_estimate(db: Session, estimate: Estimate) -> Estimate:
    """Recalcula utilidad, retorno y veredicto con las adecuaciones registradas.

    Mantiene el precio final de compra guardado y el precio de venta estimado; solo actualiza
    la inversión total (compra + costos + adecuaciones) y el veredicto.
    """
    total = renovation_total_for(db, estimate.id)
    result = estimate.result or {}
    current_price = float(result.get("final_purchase_price") or result.get("purchase_price") or 0.0)
    new_result = reassess_final_price(result, current_price, renovation_total=total)
    clean = ValuationResult.model_validate(new_result).model_dump(mode="json")
    estimate.result = clean
    new_input = dict(estimate.input or {})
    new_input["final_purchase_price"] = clean["final_purchase_price"]
    estimate.input = new_input
    return estimate
