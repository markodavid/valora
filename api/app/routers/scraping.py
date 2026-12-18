from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import City, ScrapeJob, User
from ..schemas import ScrapeJobOut, ScrapeRequest, SourceInfo
from ..scrapers import SOURCES, ScraperUnavailable, get_scraper, get_source
from ..services.ingestion import run_scrape_job

router = APIRouter(prefix="/api", tags=["scraping"])


@router.get("/sources", response_model=list[SourceInfo])
def list_sources() -> list[dict]:
    return SOURCES


@router.post("/scraping/run", response_model=ScrapeJobOut, status_code=status.HTTP_202_ACCEPTED)
def start_scrape(
    payload: ScrapeRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ScrapeJob:
    info = get_source(payload.source)
    if info is None:
        raise HTTPException(status_code=404, detail="Fuente desconocida.")
    if info["status"] != "live":
        raise HTTPException(
            status_code=400,
            detail=(
                f"La fuente «{info['name']}» no tiene extracción automática activa en esta versión. "
                "Consulta la descripción y la nota legal en el panel de fuentes."
            ),
        )
    city = db.scalar(select(City).where(City.code == payload.city_code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    if payload.city_code not in info["cities"]:
        raise HTTPException(status_code=400, detail=f"La fuente «{info['name']}» no cubre la ciudad seleccionada.")
    try:
        get_scraper(payload.source)
    except ScraperUnavailable as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    job = ScrapeJob(
        org_id=user.org_id,
        source=payload.source,
        city_code=payload.city_code,
        status="queued",
        limit_count=payload.limit,
        pages=payload.pages,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    background_tasks.add_task(run_scrape_job, job.id)
    return job


@router.get("/scraping/jobs", response_model=list[ScrapeJobOut])
def list_jobs(
    limit: int = Query(default=15, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ScrapeJob]:
    return list(
        db.scalars(
            select(ScrapeJob)
            .where(ScrapeJob.org_id == user.org_id)
            .order_by(ScrapeJob.created_at.desc(), ScrapeJob.id.desc())
            .limit(limit)
        ).all()
    )


@router.get("/scraping/jobs/{job_id}", response_model=ScrapeJobOut)
def get_job(job_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ScrapeJob:
    job = db.get(ScrapeJob, job_id)
    if job is None or job.org_id != user.org_id:
        raise HTTPException(status_code=404, detail="Trabajo de extracción no encontrado.")
    return job
