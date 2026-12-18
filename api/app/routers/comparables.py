import csv
import io

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import City, User
from ..schemas import CsvImportResult
from ..services.ingestion import CSV_TEMPLATE_HEADERS, import_csv_bytes

router = APIRouter(prefix="/api/comparables", tags=["comparables"])

MAX_UPLOAD_BYTES = 2 * 1024 * 1024


@router.post("/import", response_model=CsvImportResult)
async def import_comparables(
    city_code: str = Query(description="Código de ciudad: bogota | indianapolis"),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    city = db.scalar(select(City).where(City.code == city_code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    filename = (file.filename or "").lower()
    if not (filename.endswith(".csv") or filename.endswith(".txt")):
        raise HTTPException(status_code=400, detail="El archivo debe ser un CSV (.csv).")
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="El archivo supera el límite de 2 MB.")
    if not content.strip():
        raise HTTPException(status_code=400, detail="El archivo está vacío.")
    return import_csv_bytes(db, user.org_id, city, content)


@router.get("/template")
def csv_template(
    city_code: str = Query(default="bogota"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    city = db.scalar(select(City).where(City.code == city_code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(CSV_TEMPLATE_HEADERS)
    if city.code == "bogota":
        writer.writerow(
            [
                "Apartamento remodelado en Chapinero",
                "apartamento",
                "620000000",
                "92",
                "3",
                "2",
                "1",
                "12",
                "excelente",
                "recien_pintada",
                "remodelados",
                "1",
                "no",
                "4",
                "4.6486",
                "-74.0550",
                "Chapinero",
                "Calle 60 # 8-20",
                "",
                "",
            ]
        )
    else:
        writer.writerow(
            [
                "Updated bungalow near Broad Ripple",
                "single_family",
                "415000",
                "1680",
                "3",
                "2",
                "2",
                "28",
                "excelente",
                "recien_pintada",
                "remodelados",
                "1",
                "si",
                "",
                "39.8667",
                "-86.1417",
                "Broad Ripple",
                "6200 Carrollton Ave",
                "",
                "",
            ]
        )
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="plantilla_comparables_{city.code}.csv"'},
    )
