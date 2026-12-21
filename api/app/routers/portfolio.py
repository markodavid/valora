from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import Estimate, User
from ..schemas import PortfolioResponse
from .estimates import estimate_summary

router = APIRouter(prefix="/api", tags=["portfolio"])


@router.get("/portfolio", response_model=PortfolioResponse)
def get_portfolio(
    status_filter: str | None = Query(default=None, alias="status", description="Filtra por estado: analisis | comprado | vendido"),
    q: str | None = Query(default=None, description="Busca por título, tipo, ciudad o sector"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Portafolio de la organización: proyectos en análisis, comprados y vendidos, con totales."""
    rows = list(
        db.scalars(
            select(Estimate)
            .options(selectinload(Estimate.city), selectinload(Estimate.sector))
            .where(Estimate.org_id == user.org_id)
            .order_by(Estimate.created_at.desc(), Estimate.id.desc())
        ).all()
    )

    counts = {"all": 0, "analisis": 0, "comprado": 0, "vendido": 0}
    active_investment = 0.0
    active_renovations = 0.0
    realized_profit = 0.0
    realized_investment = 0.0
    needle = (q or "").strip().lower()
    items: list[dict] = []

    for row in rows:
        current = row.status or "analisis"
        counts["all"] += 1
        counts[current] = counts.get(current, 0) + 1
        result = row.result or {}
        investment = result.get("investment") or {}

        if current == "comprado":
            price = float(
                row.purchase_price_final
                or result.get("final_purchase_price")
                or investment.get("purchase_price")
                or 0.0
            )
            renovations = float(investment.get("renovation_total") or 0.0)
            buy_cost = float(investment.get("buy_cost_pct") or 0.0) / 100.0
            active_investment += price * (1.0 + buy_cost) + renovations
            active_renovations += renovations
        elif current == "vendido" and row.realized:
            realized_profit += float(row.realized.get("net_profit") or 0.0)
            realized_investment += float(row.realized.get("total_investment") or 0.0)

        if status_filter and status_filter not in ("all", current):
            continue
        if needle:
            haystack = " ".join(
                filter(
                    None,
                    [
                        row.label,
                        row.property_type,
                        row.city.name if row.city else None,
                        row.city.code if row.city else None,
                        row.sector.name if row.sector else None,
                    ],
                )
            ).lower()
            if needle not in haystack:
                continue
        items.append(estimate_summary(row))

    stats = {
        "active_investment": round(active_investment, 2),
        "active_renovations": round(active_renovations, 2),
        "realized_profit": round(realized_profit, 2),
        "realized_investment": round(realized_investment, 2),
        "realized_roi_pct": round(realized_profit / realized_investment * 100.0, 2) if realized_investment > 0 else None,
    }
    return {"counts": counts, "stats": stats, "items": items}
