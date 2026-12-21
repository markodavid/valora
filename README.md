# Valora · Valoración inmobiliaria por comparables, riesgo y negocio

Aplicación web **multi-inmobiliaria** para calcular cuánto vale una propiedad, cuánto debería pagarse por ella, cuánto podría venderse y si la compra es un buen negocio. Cubre **Bogotá, Cali y Funza (COP, m²)** e **Indianápolis (USD, ft²)**, con apartamentos, casas, apartaestudios y **lotes**, mapa interactivo con **capas de riesgo geológico y seguridad**, y un motor explicable que ajusta el precio por atributos y por riesgo. Cada proyecto incluye además **ciclo de vida de compra y venta (con portafolio histórico)**, **adecuaciones y compras**, **perfil público para mostrar la casa** y una **sección jurídica** con documentos y contratos.

> Las estimaciones son **referenciales** y no reemplazan un avalúo certificado ni constituyen asesoría financiera personalizada.

## Capturas de pantalla

Capturas tomadas de la aplicación en ejecución (cuenta demo, diciembre de 2026). La pantalla de comparables incluye una extracción en vivo de Fincaraiz (Cali) y Estately (Indianápolis) además de la semilla demo.

| Portada | Mapa con capas de riesgo (Cali, Siloé) |
|---|---|
| ![Portada de Valora](docs/screenshots/01-landing.png) | ![Mapa con capas de riesgo geológico y seguridad](docs/screenshots/02-mapa-riesgo-cali.png) |
| **Resultado de valoración y veredicto (Cali, Siloé)** | **Riesgo de la ubicación y desglose del precio** |
| ![Precio de compra recomendado, venta estimada y veredicto](docs/screenshots/03-estimacion-cali-siloe.png) | ![Riesgo geológico, seguridad y descuento combinado](docs/screenshots/04-riesgo-y-desglose.png) |
| **Explorar lotes (Funza)** | **Estimación de un lote** |
| ![Explorar lotes en Funza](docs/screenshots/05-explorar-lotes-funza.png) | ![Estimación de lote en Funza](docs/screenshots/06-estimacion-lote-funza.png) |
| **Comparables y fuentes: scraping en vivo + CSV** | **Catálogo de comparables** |
| ![Comparables y fuentes](docs/screenshots/08-comparables-fuentes.png) | ![Catálogo de comparables](docs/screenshots/09-catalogo-comparables.png) |

| **Precio final de compra y veredicto (Cali, Siloé)** | **Desglose de un lote (Funza)** |
| ![Simulador de precio final de compra con barra deslizable](docs/screenshots/12-precio-final-compra.png) | ![Desglose de un lote en Funza](docs/screenshots/07-lote-desglose.png) |
| **Proyecto: adecuaciones y compras** | **Perfil público del inmueble** |
| ![Adecuaciones y compras del proyecto](docs/screenshots/13-proyecto-adecuaciones.png) | ![Perfil público del inmueble](docs/screenshots/15a-perfil-publico-hero.png) |
| **Editor del perfil público y fotos** | **Sección jurídica y documentos** |
| ![Editor del perfil público con fotos](docs/screenshots/14-proyecto-perfil-publico.png) | ![Sección jurídica y documentos del proyecto](docs/screenshots/16-proyecto-juridico.png) |
| **Proyecto vendido: resultado realizado** | **Portafolio: compradas, vendidas y en análisis** |
| ![Proyecto vendido con utilidad y retorno realizados](docs/screenshots/17-proyecto-vendido.png) | ![Portafolio con propiedades compradas, vendidas y en análisis](docs/screenshots/18-portafolio.png) |

Más capturas: [portafolio filtrado por búsqueda](docs/screenshots/18b-portafolio-filtro.png) · [perfil público completo](docs/screenshots/15-perfil-publico.png) · [vista móvil: panel](docs/screenshots/10-movil-panel.png) · [vista móvil: mapa](docs/screenshots/11-movil-mapa.png).

## Arquitectura

![Arquitectura de Valora](docs/architecture/valora-architecture.svg)

Vista de overview: navegador (Next.js + MapLibre GL), proceso FastAPI con los motores de valoración, riesgo e ingesta, scraping en segundo plano y base de datos. Generado con **Archify** (validate, deliver, check y browser-check aprobados; 23 referencias de código verificadas contra el commit `3e713e9`).

- [Abrir el diagrama interactivo (GitHub Pages)](https://markodavid.github.io/valora/architecture/valora-architecture.html) · también se puede abrir localmente desde [docs/architecture/valora-architecture.html](docs/architecture/valora-architecture.html)
- [Ver el SVG completo](docs/architecture/valora-architecture.svg)

Deliberadamente no muestra cada router, componente React ni prueba; el detalle de módulos está en la sección 2 y las fórmulas en la sección 4. Las zonas de riesgo, la semilla y los costos/plusvalías son datos demo configurables.

---

## 1. Stack

| Capa | Herramienta |
|---|---|
| Web | Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + lucide-react |
| Mapa | MapLibre GL JS 6 + tiles CARTO Positron / OpenStreetMap (sin API key); capas GeoJSON de riesgo y seguridad |
| API | Python + FastAPI + SQLAlchemy 2 + Pydantic 2 |
| Base de datos | SQLite por defecto (cero configuración); compatible con PostgreSQL vía `DATABASE_URL` |
| Archivos | Almacenamiento local en `api/uploads/` (fotos del perfil y documentos jurídicos), aislado por organización; reemplazable por S3/Supabase Storage |
| Scraping | `httpx` + parsers de JSON estructurado (Fincaraiz y Estately activos) |
| Auth | JWT (HS256) + PBKDF2-SHA256 (stdlib) |
| Pruebas | `pytest` (34 pruebas de backend) + verificación E2E con Playwright sobre Chrome real |

```
real_estate/
├── api/                         # FastAPI
│   ├── app/
│   │   ├── main.py              # app, CORS, lifespan (crea tablas + semilla)
│   │   ├── models.py            # Organization, User, City, Sector, RiskZone, Property, Estimate, ScrapeJob
│   │   ├── schemas.py           # contratos Pydantic
│   │   ├── seed.py              # 4 ciudades, 40 sectores, 53 zonas de riesgo, 1.070 publicaciones demo
│   │   ├── services/
│   │   │   ├── valuation.py     # comparables (CMA) + compra/venta/negocio
│   │   │   ├── risk.py          # riesgo geológico y seguridad por punto; geometrías de zonas
│   │   │   ├── ingestion.py     # normalización, upsert, CSV, ejecución de scraping
│   │   │   ├── projects.py      # recálculo del proyecto con adecuaciones
│   │   │   ├── storage.py       # guardado local de fotos y documentos (uploads)
│   │   │   └── serializers.py
│   │   ├── scrapers/            # fincaraiz.py, estately.py, base.py, __init__.py (registro), cli.py
│   │   └── routers/             # auth, catalog, risk, properties, estimates, renovations, profiles, legal, scraping, comparables, org
│   ├── sample_data/             # CSV de ejemplo (incluye lotes)
│   ├── tests/                   # pytest
│   ├── requirements.txt
│   └── .env.example
├── web/                         # Next.js
│   ├── src/app/                 # /, /login, /register, /app, /app/comparables, /app/organizacion,
│   │                            # /app/proyectos/[id] (adecuaciones, perfil y jurídico), /p/[slug] (perfil público)
│   ├── src/components/          # MapView, EstimateForm, EstimateResult, RiskPreview, PropertyCard, AppShell, UI
│   │   └── project/             # ProjectRenovations, ProjectPublicProfile, ProjectLegal
│   ├── src/lib/                 # api, auth, types, format, cityConfig, estimateForm, riskUi
│   ├── public/maplibre/         # worker de MapLibre (copiado por postinstall)
│   └── scripts/copy-maplibre-worker.mjs
├── docs/
│   ├── architecture/            # diagrama Archify (HTML interactivo + SVG para README)
│   └── screenshots/             # capturas reales de la aplicación
├── Makefile
└── README.md
```

---

## 2. Inicio rápido

Requisitos: **Node.js 20+** y **Python 3.11+** (probado con Node 24 y Python 3.15). No necesitas Docker ni base de datos externa.

> **Si ya tenías una versión anterior del proyecto:** el esquema cambió (nuevas ciudades, zonas de riesgo, columnas de plusvalía/seguridad y costos). Borra `api/valora.db` antes de arrancar para que se regenere con la semilla nueva.

### API

```bash
cd api
python3 -m venv .venv                 # o: uv venv .venv
.venv/bin/pip install -r requirements.txt   # o: uv pip install -r requirements.txt
cp .env.example .env                  # opcional: ajusta JWT_SECRET
.venv/bin/uvicorn app.main:app --reload --port 8000
```

- API: <http://localhost:8000>
- Documentación interactiva (Swagger): <http://localhost:8000/docs>
- Al arrancar se crea `api/valora.db` y se carga la semilla: 4 ciudades, 40 sectores, 53 zonas de riesgo, 1.070 publicaciones demo y la organización demo.

### Web

```bash
cd web
npm install        # el postinstall copia el worker de MapLibre a public/maplibre/
cp .env.local.example .env.local   # opcional; por defecto usa http://localhost:8000
npm run dev
```

Abre <http://localhost:3000>.

### Cuenta demo

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `demo@valora.app` | `demo1234` |
| Agente | `agente@valora.app` | `demo1234` |

El botón **«Ver demo con datos»** del landing (o `/login?demo=1`) inicia sesión automáticamente con la cuenta demo. También puedes registrar tu propia inmobiliaria en `/register`.

### Atajos

```bash
make api                # API en desarrollo
make web                # frontend en desarrollo
make test               # pytest
make build              # build de producción del frontend
make scrape-fincaraiz   # extracción CLI (Bogotá)
make scrape-estately    # extracción CLI (Indianápolis)
```

Para Cali o Funza con el CLI:

```bash
cd api
.venv/bin/python -m app.scrapers.cli --source fincaraiz --city cali --limit 30 --pages 1
.venv/bin/python -m app.scrapers.cli --source fincaraiz --city funza --limit 30 --pages 1
```

---

## 3. Qué incluye la aplicación

### `/app` — Mapa y calculadora

- **Cuatro ciudades**: Bogotá, Cali, Funza e Indianápolis, con selector persistente en el panel.
- **Explorar zona**: sector, clic libre en el mapa, radio configurable (500 m–3 km en Colombia; 800 m–5 km en Indianápolis), búsqueda por texto y filtros por tipo (incluye **lotes**), habitaciones mínimas, precio máximo y área mínima.
- **Mapa** con marcadores de precio, círculo de radio, centro de búsqueda y **dos capas de riesgo activables por separado**:
  - **Riesgo geológico**: polígonos de influencia de fallas (buffer alto y medio) o corredor de inundación, coloreados por nivel (rojo alto, ámbar medio, verde bajo).
  - **Seguridad del sector**: un polígono circular por sector coloreado según el nivel de seguridad.
  - La leyenda indica los colores y recuerda que son **datos demo ilustrativos**.
- **Vista previa de riesgo de la ubicación** en Explorar y en el formulario: nivel geológico, sector de seguridad, índice y descuento combinado sobre compra. Se recalcula al hacer clic en el mapa o cambiar de sector.
- **Lista de propiedades** ordenadas por cercanía. Al expandir una tarjeta se ven todos sus atributos (para lotes, solo área y ubicación) y el botón **«Estimar una similar»** precarga el formulario.
- **Estimar precio y negocio**:
  - Tipo de inmueble: apartamento, casa, apartaestudio, lote (según ciudad) o single family / condo / townhouse / lote en Indianápolis.
  - Para **lotes** solo se piden área, ubicación, radio y horizonte; se ocultan habitaciones, baños, acabados y estrato.
  - Para inmuebles construidos: área, habitaciones, baños, parqueaderos, antigüedad, pisos/niveles, estrato (Colombia), estado general, pintura, estado de baños y patio/terraza.
  - Radio de búsqueda de comparables y **horizonte de inversión** (1, 3 o 5 años).
- **Resultado**:
  - **Precio de compra recomendado** con rango, confianza, valor de mercado sin riesgo, descuento por riesgo y venta estimada.
  - **Precio final de compra (simulador)**: barra deslizable + campo numérico para fijar cuánto se pagaría realmente por el inmueble. Arranca en el precio recomendado y recalcula en vivo utilidad, retorno, brecha y **veredicto**; muestra si estás por debajo o por encima del recomendado, el ahorro/sobreprecio, accesos rápidos a «Usar recomendado» y «Usar punto de equilibrio», y guarda el precio final en la estimación y su historial.
  - **Precio de venta estimado** al horizonte (no cambia al mover el precio final de compra), utilidad neta, inversión total, retorno anualizado vs. retorno exigido, brecha, costos de venta y punto de equilibrio.
  - **Veredicto**: «Buen negocio: comprar», «Negocio ajustado: comprar con cautela», «No recomendado: no comprar para este horizonte» (o «Buen negocio, pero con riesgo alto»), calculado con el precio final de compra elegido y con explicación y motivos.
  - **Riesgo de la ubicación**: fichas de riesgo geológico y seguridad (nivel, zona, intensidad, índice de seguridad, descuento y fuente), descuento combinado y fórmula.
  - **Desglose** de todos los ajustes: atributos, luego riesgo geológico y seguridad, con valor de mercado y precio de compra.
  - **Comparables usados** con peso, precio ajustado y enlace a la publicación; se resaltan en el mapa y el mapa vuela hacia ellos.
- Si editas el formulario o mueves el punto después de calcular, aparece un aviso de datos desactualizados.
- **Historial** de la organización (con veredicto, precio final de compra, resultado y chip de estado —Comprada/Vendida—); puedes reabrir estimaciones de cualquier ciudad.
- Botón **«Adecuaciones, perfil y jurídico»** en el resultado: abre el proyecto del inmueble, donde se marca como comprado o vendido.

### `/app/proyectos/[id]` — Proyecto del inmueble

Cada estimación se convierte en un proyecto con tres pestañas. El encabezado resume el negocio (precio final, adecuaciones, inversión total, venta estimada, utilidad neta, retorno anualizado y veredicto) y se actualiza en vivo; cuando el proyecto está vendido, el resumen cambia al resultado real (precio de compra, adecuaciones, inversión total, precio real de venta, utilidad realizada y retorno realizado).

- **Ciclo de vida del proyecto (En análisis → Comprada → Vendida)**:
  - **«Comprar inmueble»** fija el precio final de compra elegido en la calculadora y la fecha de compra (por defecto hoy) y pasa el proyecto a **Comprada**. A partir de ese momento el precio final queda bloqueado en la calculadora (para cambiarlo hay que volver a análisis con «Volver a análisis»).
  - Con el proyecto comprado se pueden seguir registrando adecuaciones. **«Marcar como vendida»** pide el precio real de venta y la fecha (no anterior a la compra ni futura), pasa el proyecto a **Vendida** y calcula la utilidad, el ROI y el retorno anualizado realizados, incluida la comparación contra el precio de venta estimado.
  - Un proyecto vendido conserva el histórico: las adecuaciones quedan **congeladas** (solo lectura) y la sección jurídica y el perfil público siguen disponibles. **«Reabrir venta»** devuelve el proyecto a Comprada y borra el resultado de la venta; desde Comprada se puede volver a Análisis.
  - Barra de estado con los tres pasos, fecha y resumen del resultado, mensajes de confirmación y validación.
- **Adecuaciones y compras**: registra las compras o gastos de adecuación de la casa (descripción, categoría —pintura, baños, cocina, pisos, eléctrico, plomería, carpintería, ventanas, fachada, jardín, otros—, proveedor, monto, fecha, estado —planeado, comprado, instalado— y notas), con sugerencias rápidas, edición, eliminación y total por categoría. **Cada compra se suma a la inversión total del proyecto y recalcula automáticamente utilidad, retorno y veredicto.** Las adecuaciones son costo de inversión: el precio de venta estimado no cambia automáticamente; si las obras mejoran el estado del inmueble, se recomienda volver a estimar con el estado final.
- **Perfil público**: ficha comercial para mostrar la casa a clientes, con titular, descripción, precio de venta publicado (opcional; si se deja vacío se usa el precio de venta estimado), datos de contacto del asesor y galería de fotos (JPG, PNG o WebP de hasta 8 MB; portada, cambio de portada y eliminación). El perfil se guarda como **borrador** y se publica con un interruptor; al publicarlo se obtiene un enlace `/p/{slug}` para copiar o abrir. La ficha pública **no expone riesgo, inversión, comparables ni documentos jurídicos**.
- **Jurídico y documentos**: expediente administrativo de la casa con documentos y contratos (certificado de tradición y libertad, escritura pública, contrato de compraventa, promesa, arrendamiento, poder, licencia de construcción, impuesto predial, acta de entrega, otros). Cada documento tiene título, tipo, estado (pendiente, recibido, firmado, radicado), fecha, notas, archivo adjunto opcional (PDF, Word, imagen, Excel o TXT de hasta 15 MB) y enlace externo opcional; se puede editar, reemplazar el archivo, descargar con autenticación y eliminar. Los archivos son privados de la organización y nunca se sirven en el perfil público.

### `/app/portafolio` — Portafolio de propiedades

Vista dedicada al histórico de la organización (enlace **Portafolio** en la navegación superior):

- **Totales por estado**: en análisis, compradas (con inversión activa incluida la compra y las adecuaciones) y vendidas (con ganancia realizada), además del **retorno realizado** agregado de las ventas cerradas.
- **Tarjetas por proyecto** con estado, ciudad, sector, tipo, área, precio final de compra, adecuaciones, venta estimada o real, utilidad estimada o realizada, fecha relevante (creado, comprado o vendido) y retorno (anualizado proyectado o ROI y anualizado realizados). Cada tarjeta abre `/app/proyectos/{id}`.
- **Filtros** por estado (Todas, En análisis, Compradas, Vendidas) con contadores y **búsqueda** por título, sector, ciudad o tipo. Los totales se muestran por moneda (COP y USD) cuando la organización tiene proyectos en varias ciudades.
- Estado vacío con explicación del flujo y enlace a la calculadora.

### `/p/[slug]` — Perfil público del inmueble

Página pública (sin sesión) con la ficha comercial: galería de fotos con miniaturas, titular, precio de venta, características del inmueble (tipo, área, habitaciones, baños, parqueaderos, pisos, patio, antigüedad, estado, estrato, sector), descripción, ubicación aproximada (sector y ciudad, sin dirección exacta) y botones de contacto directo por **WhatsApp**, llamada o correo. Si el perfil no está publicado o el enlace no existe, muestra una página de «perfil no disponible».

### `/app/comparables` — Comparables y fuentes

- **Extraer datos en vivo**: Fincaraiz (Bogotá, Cali o Funza) o Estately (Indianápolis), con ciudad, límite, páginas y polling de estado.
- **Importar comparables CSV**: carga archivos propios (máx. 2 MB), validación por fila, reporte de errores y plantilla descargable para las 4 ciudades. Los comparables importados son **privados de la organización**.
- **Catálogo** con búsqueda y filtros por ciudad/fuente, paginación y enlaces originales.
- **Registro de fuentes** con estado real (activa, pendiente, archivo, demo) y nota legal.

### `/app/organizacion` — Organización

- Estadísticas de miembros, estimaciones y comparables visibles/privados.
- Renombrar la organización (solo admin), agregar y eliminar miembros con rol `admin` o `agent`.

### Landing, login y registro

- Landing con propuesta de valor, ejemplo de desglose con riesgo, explicación de las capas de riesgo y del veredicto, cobertura de las 4 ciudades y fuentes.
- Registro crea una organización nueva y un usuario administrador; login con JWT.

---

## 4. Motor de valoración, riesgo e inversión

Implementado en `api/app/services/valuation.py` y `api/app/services/risk.py`.

### 4.1 Valor de mercado por comparables (CMA)

1. **Selección**: publicaciones activas de la ciudad visibles para la organización. Se prefieren inmuebles del mismo grupo (`apartamento`/`apartaestudio`/`condo`, `casa`/`single_family`/`townhouse`, `lote`). Si hay menos de 4 dentro del radio pedido, se amplía hasta 10× (con aviso) y, si aún faltan, se relajan los tipos con menor peso (0.2).
2. **Ajuste de cada comparable al sujeto** (factores multiplicativos):

| Atributo | Ajuste relativo |
|---|---|
| Área (construidos) | Elasticidad 0.92: `(área_sujeto / área_comparable)^(0.92 − 1)` |
| Área (lotes) | Elasticidad 0.90; **único** ajuste de atributos para lotes |
| Habitaciones | ±3.5% por diferencia (factor limitado a 0.72–1.35) |
| Baños | ±4.5% por diferencia (0.75–1.35) |
| Parqueaderos | ±3.5% por diferencia (0.80–1.25) |
| Pisos / niveles | ±1.5% por diferencia (0.85–1.20) |
| Estado general | `excelente 1.08 · bueno 1.00 · regular 0.90 · malo 0.78` |
| Pintura | `recién pintada 1.035 · buena 1.00 · requiere pintura 0.945` |
| Estado de baños | `remodelados 1.05 · buenos 1.00 · regulares 0.93` |
| Antigüedad | `f(edad) = 0.70 + 0.30·e^(−edad/35)`; se usa `f(sujeto) / f(comparable)` |
| Patio / terraza | +3.5% frente a un comparable sin patio |
| Estrato (Colombia, construidos) | ±2% por punto (0.85–1.15) cuando ambos tienen estrato |

3. **Ponderación**: `peso = distancia × vigencia × similitud de área × tipo` (gaussiana de distancia con σ = 0.6 × radio efectivo, vigencia `0.4 + 0.6·e^(−meses/24)`, similitud de área log-normal, tipo 1.0 / 0.8 / 0.2).
4. **Atípicos**: se descartan comparables fuera de `[0.62 × mediana ponderada, 1.55 × mediana ponderada]`; si quedan menos de 3, se toman los más cercanos a la mediana.
5. **Valor de mercado** (`market_value` / `estimate`): media ponderada del precio ajustado por m² × área; rango = cuartiles ponderados 25–75; dispersión = `(Q75 − Q25) / media`.
6. **Confianza**: `alta` (≥8 comparables, dispersión ≤22%, sin ampliar radio), `media` (≥4, ≤40%, radio ≤2.5×), `baja` en el resto.
7. **Redondeo**: COP a 100.000 (total) y 1.000 (por m²); USD a 1.000 (total) y 5 (por ft²).

### 4.2 Riesgo geológico y seguridad

Cada punto se evalúa contra las zonas de la ciudad (`risk_zones`):

- **Riesgo geológico**: point-in-polygon sobre los polígonos de falla/inundación; si hay varios, se toma el de mayor riesgo. Si el punto queda fuera de todos, se aplica el nivel bajo preventivo.
- **Seguridad**: se usa la zona de seguridad (un polígono circular por sector) cuyo centro esté más cerca del punto; el puntaje `safety_score` (0–100) define el nivel.

| Componente | Nivel | Descuento sobre el valor de mercado | Prima de retorno exigido |
|---|---|---|---|
| Riesgo geológico | alto / medio / bajo | 12% / 6% / 2% | +3.0 / +1.2 / 0 pp |
| Seguridad (nivel de riesgo) | alto (seguridad baja) / medio (media) / bajo (alta) | 9% / 4% / 0% | +2.0 / +0.8 / 0 pp |

- Seguridad: `safety_score ≥ 70` → seguridad alta (riesgo bajo); `45–69` → media; `< 45` → baja (riesgo alto).
- **Descuento combinado**: `1 − (1 − d_geológico) × (1 − d_seguridad)`.
- **Precio de compra recomendado** = valor de mercado × (1 − descuento combinado). El rango de compra aplica el mismo factor a los cuartiles 25–75.
- Nivel de riesgo combinado: el peor de los dos componentes.
- El monto del descuento y cada componente aparecen en el desglose y en las advertencias cuando el riesgo es alto.

> **Datos de riesgo = demo ilustrativos.** Las trazas de fallas (Usme, Soacha y Torca en Bogotá; Cali y Aguablanca en Cali; Subachoque en Funza), el corredor del río White en Indianápolis y los índices de seguridad por sector fueron construidos para demostrar el flujo. No son datos oficiales. Antes de un uso real deben reemplazarse por SGC, FEMA/USGS, Policía Nacional, DANE y autoridades locales; la arquitectura de zonas ya está preparada para ello (solo se reemplazan los registros de `risk_zones`).

### 4.3 Precio de venta y veredicto de negocio (con precio final de compra)

El valor de mercado y el riesgo determinan el **precio de compra recomendado**; el usuario puede fijar después un **precio final de compra** `P` distinto (lo que realmente pagaría) con la barra deslizable del resultado. Además, en la pestaña **Adecuaciones** del proyecto se registran las compras de remodelación `A` (suma de todas las adecuaciones). El análisis de inversión se evalúa con `P` y `A`; el precio de venta esperado no depende de lo que se pague hoy ni del gasto en adecuaciones (se calcula con el modelo de mercado).

Con `P` = precio final de compra (por defecto, el recomendado), `P_rec` = precio de compra recomendado, `A` = total de adecuaciones registradas, `g` = plusvalía anual esperada del sector, `h` = horizonte (años), `c_c` = costo de compra, `c_v` = costo de venta:

```
precio_venta     = P_rec × (1 + g)^h                 (redondeado; no depende del precio pagado ni de A)
inversión        = P × (1 + c_c) + A
costos_venta     = precio_venta × c_v
ingreso_neto     = precio_venta − costos_venta
utilidad_neta    = ingreso_neto − inversión
retorno_total    = utilidad_neta / inversión
retorno_anual    = (1 + retorno_total)^(1/h) − 1
retorno_exigido  = base + prima_geológica + prima_seguridad
brecha           = retorno_anual − retorno_exigido
precio_equilibrio = máx(0, ingreso_neto − A) / (1 + c_c)   (máximo a pagar para no perder, dada A)
variación_vs_recomendado = (P / P_rec − 1) × 100
```

| Ciudad | Costo de compra | Costo de venta | Retorno base exigido |
|---|---|---|---|
| Bogotá, Cali, Funza | 3.5% (notaría, registro, documentos) | 4.0% (comisión + impuestos/otros) | 5.0% |
| Indianápolis | 2.5% (cierre) | 5.0% (comisiones) | 5.0% |

**Veredicto** (`investment.verdict`), recalculado para cada precio final:

- `comprar` — «Buen negocio: comprar» si `brecha ≥ 0`. Si el riesgo combinado es alto, la etiqueta es «Buen negocio, pero con riesgo alto» y se recomienda verificar el riesgo con un experto.
- `cautela` — «Negocio ajustado: comprar con cautela» si `−2 pp ≤ brecha < 0`: solo tiene sentido si se negocia por debajo de ese precio o se mejoran las condiciones del inmueble.
- `no_comprar` — «No recomendado: no comprar para este horizonte» si `brecha < −2 pp`.

En la UI, la barra deslizable y el campo numérico parten del precio recomendado; al cambiarlos se llama a `PATCH /api/estimates/{id}/final-price` (con un pequeño debounce) y se actualizan el veredicto, la utilidad, el retorno y el historial. El servidor redondea el precio final al paso de la moneda (100.000 COP o 1.000 USD). Al agregar, editar o eliminar una compra de adecuación, el backend recalcula el mismo análisis con `P` guardado y el nuevo `A` y persiste el resultado (el precio final y las adecuaciones se conservan entre sí). Ejemplo con la semilla: en Cali (Siloé), bajar el precio final de 439,4 M a 351,5 M COP (−20%) convierte un «No recomendado» (retorno 2,3% vs. 10,0% exigido) en «Buen negocio, pero con riesgo alto» (retorno 10,2%). En Cali (Granada), un apartamento con retorno 5,1% pasa de «Buen negocio: comprar» a «Negocio ajustado: comprar con cautela» al registrar 40 M COP en adecuaciones (retorno 3,5% vs. 5,0% exigido).

**No incluye arriendo, impuestos locales detallados ni costos de mantenimiento**; la plusvalía `g`, los costos y el retorno base son parámetros del modelo (semilla y `City`/`Sector`) calibrables por ciudad. El cálculo es referencial y no constituye asesoría financiera personalizada.

### 4.4 Lotes

- Tipo `lote` disponible en las 4 ciudades (en Indianápolis se muestra como «Lot / terreno»).
- Los comparables se seleccionan preferentemente del grupo `lote`; el único ajuste de atributos es el área (elasticidad 0.90). El riesgo geológico y la seguridad se aplican igual que a cualquier inmueble.
- En la API, los campos de habitaciones, baños, parqueaderos, antigüedad, acabados y estrato se ignoran para lotes (se normalizan a valores neutros).
- La comparación contra el promedio del sector usa lotes contra lotes; para inmuebles construidos usa el mismo grupo (apartamentos con apartamentos; casas con casas).

### 4.5 Unidades y sector

- Internamente todo se guarda en m² y moneda local de la ciudad. En Indianápolis la UI muestra ft² y precio por ft² (1 ft² = 0.09290304 m²).
- El sector se toma del seleccionado o del más cercano (4.5 km en Colombia, 9 km en Indianápolis). Cada sector define plusvalía anual esperada, seguridad y precio de referencia en la semilla.
- Fase 2 (no incluida): modelo hedónico con LightGBM + SHAP usando el histórico de `Estimate`, `risk_zones` oficiales y series de precios.

### 4.6 Proyecto: ciclo de vida, adecuaciones, perfil público y jurídico

- **Modelo de datos**: `estimates` añade `status` (`analisis` | `comprado` | `vendido`, por defecto `analisis`), `purchased_at`, `sold_at`, `purchase_price_final`, `actual_sale_price` y `realized` (resultado de la venta en JSON); `renovation_items` (compras de adecuación por estimación), `public_profiles` (uno por estimación, con `slug` único y estado de publicación), `project_photos` (fotos del perfil) y `legal_documents` (documentos/contratos con archivo o enlace). Todas las tablas llevan `org_id`/`estimate_id` y se filtran por la organización autenticada. Al arrancar, `ensure_schema_upgrades()` agrega las columnas nuevas a bases SQLite existentes sin borrar datos.
- **Resultado realizado de la venta** (`analyze_realized_sale` en `services/valuation.py`): con `P` = precio final fijado al comprar, `A` = adecuaciones acumuladas, `V` = precio real de venta, `c_c` = costo de compra, `c_v` = costo de venta y `d` = días de tenencia:

  ```
  inversión_total   = P × (1 + c_c) + A
  costos_venta      = V × c_v
  ingreso_neto      = V − costos_venta
  utilidad_real     = ingreso_neto − inversión_total
  roi               = utilidad_real / inversión_total
  retorno_anualizado = (1 + roi)^(365 / d) − 1     (si d > 0 y roi > −1)
  venta_vs_estimado = (V / venta_estimada − 1) × 100
  ```

  Las adecuaciones son editables durante el estado Comprada y quedan bloqueadas cuando el proyecto está Vendida. El precio final de compra solo se puede ajustar en estado Análisis. Las transiciones inválidas (comprar dos veces, vender sin comprar, fechas futuras o venta anterior a la compra) responden `409`/`422`. `GET /api/portfolio` devuelve contadores por estado, totales (inversión activa, adecuaciones activas, utilidad realizada, inversión realizada y ROI realizado) e ítems filtrables por estado y texto, siempre acotados a la organización.
- **Recálculo**: las mutaciones de adecuaciones llaman a `recalculate_estimate()` → `reassess_final_price(result, precio_final_actual, renovation_total=A)` y guardan el resultado en `estimates.result`; el historial refleja el nuevo veredicto y utilidad.
- **Privacidad**: el perfil público solo se sirve si `is_published = true`; las fotos públicas solo responden con el perfil publicado (el propietario las previsualiza con un endpoint autenticado `/api/profile/photos/{id}/content`). Los documentos jurídicos se descargan únicamente con JWT y pertenencia a la organización. El catálogo de un perfil público no incluye coordenadas exactas ni datos internos.
- **Archivos**: se guardan en `UPLOAD_DIR` (por defecto `api/uploads/`) con nombres aleatorios y se eliminan al borrar el registro; las rutas se resuelven de forma segura. Límites: 8 MB por foto (JPG/PNG/WebP) y 15 MB por documento (PDF/Word/imagen/Excel/TXT). En producción se recomienda sustituir `services/storage.py` por un bucket de objetos (S3, Supabase Storage, GCS) con URLs firmadas.
- **Enlaces públicos**: el `slug` se genera a partir del título de la estimación más un sufijo aleatorio y se mantiene estable; el enlace público tiene la forma `/p/{slug}`.

---

## 5. Datos, scraping y fuentes

### Cobertura

| Ciudad | Moneda / unidad | Sectores | Demo (construidos + lotes) | Extracción en vivo | Riesgo demo |
|---|---|---|---|---|---|
| Bogotá | COP / m² | 12 | 324 (264 + 60) | Fincaraiz | Fallas Usme, Soacha y Torca |
| Cali | COP / m² | 10 | 270 (220 + 50) | Fincaraiz | Fallas Cali y Aguablanca |
| Funza | COP / m² | 8 | 216 (176 + 40) | Fincaraiz | Falla Subachoque |
| Indianápolis | USD / ft² | 10 | 260 (220 + 40) | Estately | Corredor del río White |

Total: **1.070 publicaciones demo**, 40 sectores y 53 zonas de riesgo (13 geológicas + 40 de seguridad).

### Fuentes

| Fuente | Estado | Ciudades | Cómo funciona |
|---|---|---|---|
| **Fincaraiz** | Activa | Bogotá, Cali, Funza | Descarga la página de resultados de apartamentos, casas, apartaestudios y lotes (`/venta/{tipo}/{ciudad}/…[/paginaN]`) y lee `__NEXT_DATA__` → `props.pageProps.fetchResult.searchFast.data`. Normaliza precio COP, m², habitaciones, baños, garaje, estrato, antigüedad, coordenadas, barrio, imagen y URL. Los lotes se normalizan sin acabados. |
| **Estately** | Activa | Indianápolis | Descarga `https://www.estately.com/IN/Indianapolis?page=N` y lee `MapPage-react-component` → `mapPageData.data`. Convierte ft² a m², descarta alquileres y vendidos, mapea house/condo/townhouse/land y obtiene `yearBuilt` del JSON-LD. |
| **Metrocuadrado** | Pendiente | Bogotá | Resultados renderizados en cliente; requiere Playwright y selectores DOM. Registrada con nota legal; no se simula. |
| **Habi** | Pendiente | Bogotá | Inventario propio; requiere portal/API o convenio. |
| **Realtor.com / Zillow** | Pendiente | Indianápolis | Responden 403/429 a HTTP simple; requieren Playwright o acuerdo de datos MLS. |
| **Importación CSV** | Disponible | 4 ciudades | Archivo propio por organización, plantilla descargable, validación por fila. |
| **Datos demo** | Interna | 4 ciudades | 1.070 publicaciones sintéticas y deterministas (incluye lotes) etiquetadas «Demo». |
| **Zonas de riesgo** | Demo ilustrativa | 4 ciudades | Polígonos geológicos y de seguridad en `risk_zones`, editables/reemplazables. |

### Cómo se ejecuta el scraping

- **Desde la UI**: `/app/comparables` → «Extraer datos en vivo». Se crea un `ScrapeJob` y FastAPI lo ejecuta en segundo plano (`BackgroundTasks`); la UI hace polling cada 1.8 s y refresca el catálogo al terminar.
- **CLI** (ideal para cron):

```bash
cd api
.venv/bin/python -m app.scrapers.cli --list
.venv/bin/python -m app.scrapers.cli --source fincaraiz --city bogota --limit 30 --pages 1
.venv/bin/python -m app.scrapers.cli --source fincaraiz --city cali --limit 30 --pages 1
.venv/bin/python -m app.scrapers.cli --source fincaraiz --city funza --limit 30 --pages 1
.venv/bin/python -m app.scrapers.cli --source estately --city indianapolis --limit 30 --pages 2
```

- Los scrapers hacen una pausa de ~0.6 s entre peticiones, consultan `robots.txt` de forma best-effort (Fincaraiz permite las URLs configuradas; Estately responde 403 a `robots.txt`, lo que se registra) y hacen *upsert* por `(source, external_id)` en el catálogo compartido (`org_id = NULL`).
- Los scrapers **no se ejecutan en las pruebas automáticas** para no depender de la red. Si un portal cambia su estructura, el conector falla con un mensaje claro y hay que actualizar el parser en `api/app/scrapers/`.
- Fincaraiz puede devolver avisos de municipios vecinos (p. ej. Mosquera en la búsqueda de Funza); se asignan al sector más cercano y el filtro de atípicos del motor mitiga valores extremos.

### Nota legal importante

- **Fincaraiz**: respeta `robots.txt` y los términos de uso del portal. Uso previsto: referencias de mercado; revisa permisos antes de un uso comercial masivo y no revendas los datos.
- **Estately**: los listados provienen de MIBOR/IDX y su aviso restringe el uso a fines **personales y no comerciales del consumidor**. Antes de uso comercial se requiere acuerdo o revisión legal.
- **Metrocuadrado, Habi, Zillow y Realtor.com** no están activos; no deben implementarse sin revisar sus términos.
- **Datos demo y zonas de riesgo**: ficticios/ilustrativos; no representan ofertas reales ni amenazas oficiales.
- **Veredicto de inversión**: herramienta de apoyo; no constituye asesoría financiera, tributaria ni legal.

### Formato CSV

Descarga la plantilla desde la UI (`/api/comparables/template?city_code=bogota|cali|funza|indianapolis`) o usa los ejemplos de `api/sample_data/` (incluyen una fila de lote). Encabezados reconocidos:

`titulo, tipo, precio, area, habitaciones, banos, parqueaderos, antiguedad, estado, pintura, estado_banos, pisos, patio, estrato, lat, lng, barrio, direccion, url, imagen`

- `area` se interpreta en la **unidad local** (m² en Colombia, ft² en Indianápolis). También se aceptan `area_m2` / `area_sqft` o `unidad_area` (`m2`/`sqft`).
- `tipo` acepta `apartamento`, `casa`, `apartaestudio`, `lote`, `single_family`, `condo`, `townhouse` (y sinónimos como `house`, `apartment`, `land`, `terreno`).
- Para lotes, las columnas de habitaciones, baños y acabados pueden ir vacías o en cero.
- Valores: estado `excelente|bueno|regular|malo`; pintura `recien_pintada|buena|requiere_pintura`; baños `remodelados|buenos|regulares` (se aceptan sinónimos).
- Filas sin precio, área o coordenadas válidas, o con moneda distinta a la ciudad, se omiten y se reportan (máximo 25 errores).

---

## 6. API principal

Autenticación: `Authorization: Bearer <token>`. Documentación completa en `/docs`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del servicio |
| POST | `/api/auth/register` | Crea organización + usuario administrador y devuelve token |
| POST | `/api/auth/login` | Inicio de sesión |
| GET | `/api/auth/me` | Usuario y organización actuales |
| GET | `/api/cities` | Ciudades configuradas (incluye costos de transacción y retorno base) |
| GET | `/api/cities/{code}/sectors` | Sectores con precio medio (construidos), plusvalía y seguridad |
| GET | `/api/cities/{code}/risk-zones` | Zonas de riesgo geológico y seguridad (GeoJSON) para las capas del mapa |
| GET | `/api/risk/assess?city=&lat=&lng=` | Evaluación de riesgo del punto y descuento combinado |
| GET | `/api/properties/nearby` | Propiedades dentro de un radio con filtros y distancia |
| GET | `/api/properties` | Catálogo paginado (ciudad, fuente, tipo, texto) |
| GET | `/api/properties/{id}` | Detalle de una propiedad visible |
| POST | `/api/estimates` | Calcula y guarda valoración, riesgo, compra, venta y veredicto (acepta `final_purchase_price` opcional) |
| PATCH | `/api/estimates/{id}/final-price` | Fija el precio final de compra y recalcula/guarda el veredicto de negocio (solo en estado Análisis) |
| GET | `/api/estimates` | Historial de la organización con veredicto, precio de compra y estado (`?status=analisis|comprado|vendido`) |
| GET | `/api/estimates/{id}` | Detalle completo de una estimación (incluye estado, fechas y resultado realizado) |
| POST | `/api/estimates/{id}/purchase` | Marca el proyecto como comprado (`purchase_date` opcional) y fija el precio final de compra |
| POST | `/api/estimates/{id}/sell` | Marca el proyecto como vendido con `sale_price` y `sale_date` opcional; calcula utilidad, ROI y retorno realizados |
| POST | `/api/estimates/{id}/reopen` | Revierte un paso del ciclo: Vendida → Comprada o Comprada → Análisis |
| GET | `/api/portfolio` | Portafolio de la organización con contadores, totales e ítems (`?status=` y `?q=`) |
| GET / POST | `/api/estimates/{id}/renovations` | Lista / registra compras de adecuaciones (devuelve el proyecto recalculado) |
| PUT / DELETE | `/api/estimates/{id}/renovations/{item_id}` | Edita / elimina una compra y recalcula el proyecto |
| GET / PATCH | `/api/estimates/{id}/profile` | Consulta / actualiza el perfil público (titular, descripción, precio, contacto, publicación) |
| POST | `/api/estimates/{id}/profile/photos` | Sube una foto del perfil (multipart, máx. 8 MB) |
| POST / DELETE | `/api/profile/photos/{photo_id}/cover` · `/api/profile/photos/{photo_id}` | Define portada / elimina foto |
| GET | `/api/profile/photos/{photo_id}/content` | Vista previa autenticada de una foto (incluye borradores) |
| GET | `/api/public/profiles/{slug}` | Perfil público publicado (sin autenticación) |
| GET | `/api/public/profiles/{slug}/photos/{photo_id}` | Foto de un perfil publicado (sin autenticación) |
| GET / POST | `/api/estimates/{id}/legal-documents` | Lista / registra documento o contrato (multipart; archivo opcional) |
| PATCH / DELETE | `/api/legal-documents/{doc_id}` | Actualiza (metadatos y/o reemplaza archivo) / elimina documento |
| GET | `/api/legal-documents/{doc_id}/download` | Descarga autenticada del archivo adjunto |
| GET | `/api/sources` | Registro de fuentes y notas legales (pública) |
| POST | `/api/scraping/run` | Lanza un trabajo de extracción (202) |
| GET | `/api/scraping/jobs` | Trabajos recientes de la organización |
| GET | `/api/scraping/jobs/{id}` | Estado de un trabajo |
| POST | `/api/comparables/import?city_code=` | Importa CSV (multipart, máx. 2 MB) |
| GET | `/api/comparables/template?city_code=` | Descarga plantilla CSV |
| GET / PATCH | `/api/org` | Consulta / renombra la organización |
| GET / POST | `/api/org/members` | Lista / agrega miembros (POST solo admin) |
| DELETE | `/api/org/members/{id}` | Elimina miembro (solo admin, no a sí mismo) |

Ejemplo de estimación (lote en Funza):

```bash
curl -X POST http://localhost:8000/api/estimates \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "city_code": "funza", "lat": 4.7080, "lng": -74.2180,
    "property_type": "lote", "area": 300, "horizon_years": 3
  }'
```

Campos clave de `result`:

- `market_value`, `estimate`, `low`, `high`, `price_per_local_unit`: valor de mercado por comparables (sin riesgo).
- `risk`: `geological`, `security`, `combined_discount_pct`, `risk_level`.
- `purchase_price`, `purchase_low`, `purchase_high`, `purchase_price_per_local_unit`: precio de compra recomendado.
- `final_purchase_price`: precio final de compra con el que se evalúa el negocio (por defecto coincide con `purchase_price`; se actualiza con `PATCH /api/estimates/{id}/final-price`).
- `sale_price`, `sale_price_per_local_unit`: precio de venta estimado al horizonte (independiente del precio final pagado).
- `investment`: `horizon_years`, `annual_appreciation_pct`, `buy_cost_pct`, `sell_cost_pct`, `recommended_purchase_price`, `purchase_price` (precio final evaluado), `price_vs_recommended_pct`, `renovation_total` (total de adecuaciones registradas), `total_investment`, `sale_costs`, `net_sale_proceeds`, `net_profit`, `total_return_pct`, `annualized_return_pct`, `required_return_pct`, `spread_pp`, `break_even_purchase_price`, `verdict`, `verdict_label`, `recommended_action`, `summary`, `reasons`.
- `breakdown` (incluye `geological_risk` y `security_risk`), `comparables`, `warnings`.

`horizon_years` admite 1–15 (la UI ofrece 1, 3 y 5; por defecto 3).

---

## 7. Multi-inmobiliaria y seguridad

- **Aislamiento por organización**: estimaciones, historial, trabajos de scraping y comparables CSV tienen `org_id`. El catálogo compartido (`org_id NULL`) son datos demo, extracciones de portales y zonas de riesgo.
- **Roles**: `admin` (gestiona miembros y nombre de la organización) y `agent`.
- **Contraseñas**: PBKDF2-HMAC-SHA256 con 240.000 iteraciones y sal aleatoria.
- **Tokens**: JWT HS256 con expiración (7 días por defecto).
- **CORS** configurable; validación Pydantic en todas las entradas; CSV limitado a 2 MB.
- El catálogo de riesgo es compartido entre organizaciones (no contiene datos privados).

Checklist antes de producción: cambiar `JWT_SECRET`, HTTPS, rate limiting, verificación de correo y recuperación de contraseña, invitaciones por correo, backups, migraciones (Alembic), PostgreSQL gestionado, fuentes oficiales de riesgo y revisión legal de portales.

---

## 8. Configuración

`api/.env` (ver `api/.env.example`):

| Variable | Default | Descripción |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./valora.db` (ruta absoluta a `api/valora.db`) | PostgreSQL: `postgresql+psycopg://usuario:clave@host:5432/valora` (instala `psycopg[binary]`) |
| `JWT_SECRET` | secreto de desarrollo | Cámbialo en producción |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | Expiración del token |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Orígenes permitidos, separados por coma |
| `SEED_ON_STARTUP` | `true` | Carga la semilla si la base está vacía |
| `UPLOAD_DIR` | `api/uploads` | Carpeta local para fotos del perfil y documentos jurídicos (ignorada por git) |

`web/.env.local` (ver `web/.env.local.example`): `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).

Mapa: MapLibre GL v6 resuelve su worker con `import.meta.url`, que los bundlers reescriben. `scripts/copy-maplibre-worker.mjs` copia `maplibre-gl-worker.mjs` a `web/public/maplibre/` en cada `npm install` y `MapView` llama a `setWorkerUrl("/maplibre/maplibre-gl-worker.mjs")`.

Para escalar a más publicaciones conviene PostgreSQL + PostGIS (consultas `ST_DWithin`, point-in-polygon en base de datos); hoy el radio y las zonas se evalúan en Python sobre datos de la ciudad.

---

## 9. Pruebas y verificación

```bash
cd api && .venv/bin/python -m pytest -q    # 36 passed
cd web && npx tsc --noEmit && npm run lint && npm run build
```

- **Backend** (`api/tests/`):
  - `test_valuation.py`: unidades, cuantiles, rango, ajustes por atributos, ampliación de radio, ausencia de comparables, Indianápolis ft², descuento por riesgo, fórmula de compra/venta/inversión, veredicto favorable y desfavorable, desglose de lote (solo área + riesgo), re-evaluación con precio final de compra (precio recomendado por defecto, venta y punto de equilibrio invariantes, veredicto que mejora al bajar el precio y empeora al subirlo), adecuaciones sumadas a la inversión (menor utilidad, menor retorno, punto de equilibrio ajustado, conservación al reevaluar el precio final y deterioro del veredicto con obras costosas) y resultado realizado de la venta (utilidad, ROI, anualizado, comparación con el estimado, pérdida y retorno nulo sin días de tenencia).
  - `test_api.py`: auth, registro y conflicto, 4 ciudades, sectores, zonas de riesgo y evaluación de puntos (Cali Siloé riesgo alto vs. Granada seguro; Funza seguridad media), estimaciones en Bogotá, Cali, Funza e Indianápolis (construidos y lotes), validaciones, horizonte configurable, `PATCH /api/estimates/{id}/final-price` con persistencia en detalle e historial, creación con precio final personalizado, CRUD de adecuaciones con recálculo del proyecto y conservación del precio final, perfil público (borrador, publicación, fotos, portada, precio publicado vs. estimado, foto pública solo si está publicado, aislamiento entre organizaciones), documentos jurídicos (carga y descarga de PDF, enlace externo, actualización con reemplazo de archivo, validaciones, eliminación y aislamiento), ciclo de vida completo (comprar, vender con precio real, reabrir venta y compra, bloqueo de precio final y adecuaciones tras vender, validaciones de fechas/precio/transiciones, portafolio con contadores, totales, filtros y búsqueda, aislamiento entre organizaciones), scraping planificado rechazado, CSV + fila inválida + privacidad, plantilla, miembros y permisos.
- **Frontend** (verificado con Playwright sobre Chrome real):
  - Login demo, explorar en las 4 ciudades, activar/desactivar capas de riesgo geológico y seguridad, vista previa de riesgo.
  - Estimaciones de apartamento (Bogotá), casa en zona de riesgo alto (Cali, Siloé), lote (Funza), single family (Indianápolis), con veredicto y desglose.
  - Simulador de precio final de compra: barra deslizable y campo numérico, cambio de veredicto al bajar/subir el precio, retorno al recomendado y persistencia al recargar desde el historial.
  - Proyecto: alta, edición y eliminación de compras de adecuaciones con actualización del veredicto; perfil público con fotos, portada, publicación y vista pública en `/p/{slug}` (galería, precio, contacto y sin datos internos); sección jurídica con documentos, enlace externo, adjunto PDF, cambio de estado, descarga y eliminación.
  - Ciclo de vida y portafolio: proyecto en Cali (Granada) marcado como comprado (fecha y precio final fijados), adecuaciones registradas, venta con precio real superior al estimado (resumen realizado, utilidad, ROI y retorno anualizado, adecuaciones congeladas, sin botones de edición); proyecto en Cali (Siloé) que queda comprado; proyecto en Bogotá (Chapinero) que queda en análisis; portafolio con contadores, totales por moneda, tarjetas de los tres estados, filtros Todas/En análisis/Compradas/Vendidas, búsqueda, apertura del proyecto vendido desde su tarjeta y chips de estado en el historial. Sin errores de consola ni respuestas HTTP ≥ 400.
  - Scraping en vivo desde la UI: Fincaraiz Cali y Estately Indianápolis.
  - Flujos previos: expansión de propiedad, «Estimar una similar», selección de comparables en el mapa, historial entre ciudades, importación CSV, registro de nueva organización con aislamiento, alta de miembro y vista móvil.

---

## 10. Limitaciones y siguientes pasos

1. **Datos de riesgo demo**: reemplazar fallas, inundación y seguridad por fuentes oficiales y idealmente por polígonos detallados (microzonificación sísmica, amenaza por remoción en masa, inundación, estadísticas de criminalidad georreferenciadas).
2. **Supuestos de inversión**: plusvalía por sector, costos de transacción y retorno exigido son parámetros ilustrativos; calibrar con series de precios, costos reales de cada ciudad y, si aplica, ingresos por arriendo. El veredicto no incluye financiación ni impuestos detallados.
3. **Conectores**: Fincaraiz y Estately dependen de la estructura JSON de sus páginas; añadir pruebas de contrato y monitoreo. Metrocuadrado/Habi/Zillow/Realtor requieren Playwright o acuerdos de datos.
4. **Geocodificación**: falta búsqueda por dirección (Nominatim/Google/Mapbox) y polígonos reales de barrios.
5. **Escala geoespacial**: PostGIS + índices; hoy SQLite y cálculo en Python.
6. **Modelo**: fase 2 con regresión hedónica/LightGBM + SHAP y validación temporal.
7. **Producto**: reportes PDF, comparación de escenarios, favoritos, alertas, facturación por plan, auditoría y recuperación de contraseña.
8. **Datos de EE. UU.**: los atributos que Estately no publica (estado, pintura, baños, pisos, parqueaderos) se rellenan con valores neutros; conviene enriquecerlos con el MLS o captura manual.
9. **Archivos y jurídico**: el almacenamiento local (`api/uploads/`) sirve para desarrollo; en producción usar objetos gestionados con cifrado, antivirus y respaldo. La sección jurídica organiza documentos y contratos, pero no genera plantillas legales ni firma electrónica. Las fotos del perfil son ilustrativas en la demo.
10. **Ciclo de vida y resultado realizado**: la venta registra un precio y fecha únicos por proyecto y calcula utilidad sin financiación, impuestos detallados, arriendo ni costos de mantenimiento; no hay historial de múltiples compras/ventas del mismo inmueble ni edición del resultado sin reabrir la venta. Los totales del portafolio se muestran por moneda sin conversión.
11. **Adecuaciones y precio de venta**: las adecuaciones se registran como costo de inversión; el modelo no revaloriza automáticamente el inmueble por las obras. Si las mejoras cambian el estado o las características, se debe volver a estimar el precio de venta con el estado final.
