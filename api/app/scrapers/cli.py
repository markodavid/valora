"""CLI para ejecutar extracciones desde cron o terminal.

Ejemplos:
    python -m app.scrapers.cli --list
    python -m app.scrapers.cli --source fincaraiz --city bogota --limit 30 --pages 1
    python -m app.scrapers.cli --source estately --city indianapolis --limit 30 --pages 2
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone

from ..database import SessionLocal
from ..models import ScrapeJob
from ..seed import init_db
from ..services.ingestion import run_scrape_job
from . import SOURCES


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Conectores de datos de Valora")
    parser.add_argument("--list", action="store_true", help="Lista las fuentes registradas")
    parser.add_argument("--source", help="Código de fuente (fincaraiz, estately)")
    parser.add_argument("--city", help="Código de ciudad (bogota, indianapolis)")
    parser.add_argument("--limit", type=int, default=30, help="Máximo de publicaciones (1-200)")
    parser.add_argument("--pages", type=int, default=1, help="Páginas por tipo de inmueble (1-10)")
    args = parser.parse_args(argv)

    if args.list:
        for source in SOURCES:
            print(f"{source['code']:<14} {source['status']:<9} {','.join(source['cities']):<24} {source['name']}")
        return 0
    if not args.source or not args.city:
        parser.error("Debes indicar --source y --city (o usar --list).")

    init_db()
    limit = max(1, min(200, args.limit))
    pages = max(1, min(10, args.pages))
    with SessionLocal() as db:
        job = ScrapeJob(
            org_id=None,
            source=args.source,
            city_code=args.city,
            status="queued",
            limit_count=limit,
            pages=pages,
            created_at=datetime.now(timezone.utc),
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        job_id = job.id

    run_scrape_job(job_id)

    with SessionLocal() as db:
        job = db.get(ScrapeJob, job_id)
        if job is None:
            print("No se encontró el trabajo.", file=sys.stderr)
            return 1
        print(f"[{job.status}] {job.source} · {job.city_code} · encontradas={job.found_count} nuevas={job.created_count} actualizadas={job.updated_count}")
        if job.message:
            print(job.message)
        if job.error:
            print(f"Error: {job.error}", file=sys.stderr)
        return 0 if job.status == "success" else 1


if __name__ == "__main__":
    raise SystemExit(main())
