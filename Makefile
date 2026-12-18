.PHONY: api web test scrape-fincaraiz scrape-cali scrape-funza scrape-estately build

# API en desarrollo (http://127.0.0.1:8000, docs en /docs)
api:
	cd api && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Frontend en desarrollo (http://localhost:3000)
web:
	cd web && npm run dev

# Pruebas del backend
test:
	cd api && .venv/bin/python -m pytest -q

# Build de producción del frontend
build:
	cd web && npm run build

# Extracciones manuales (también se pueden lanzar desde la UI)
scrape-fincaraiz:
	cd api && .venv/bin/python -m app.scrapers.cli --source fincaraiz --city bogota --limit 30 --pages 1

scrape-cali:
	cd api && .venv/bin/python -m app.scrapers.cli --source fincaraiz --city cali --limit 30 --pages 1

scrape-funza:
	cd api && .venv/bin/python -m app.scrapers.cli --source fincaraiz --city funza --limit 30 --pages 1

scrape-estately:
	cd api && .venv/bin/python -m app.scrapers.cli --source estately --city indianapolis --limit 30 --pages 2
