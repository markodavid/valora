"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Info,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { Badge, Button, Field, Input, Select, Skeleton, Spinner } from "@/components/ui";
import { api, ApiError, downloadWithAuth } from "@/lib/api";
import {
  cx,
  formatArea,
  formatCurrency,
  formatDate,
  formatNumber,
  formatPricePerArea,
  propertyTypeLabel,
  sourceLabel,
  unitShort,
} from "@/lib/format";
import type { CsvImportResult, Property, PropertyListResponse, ScrapeJob, SourceInfo } from "@/lib/types";

const PAGE_SIZE = 12;
const CITY_NAMES: Record<string, string> = { bogota: "Bogotá", cali: "Cali", funza: "Funza", indianapolis: "Indianápolis" };

const JOB_STATUS: Record<string, { label: string; tone: "slate" | "amber" | "emerald" | "rose" | "brand" }> = {
  queued: { label: "En cola", tone: "slate" },
  running: { label: "Ejecutando", tone: "amber" },
  success: { label: "Completado", tone: "emerald" },
  error: { label: "Error", tone: "rose" },
};

const SOURCE_STATUS: Record<string, { label: string; tone: "emerald" | "amber" | "sky" | "slate" }> = {
  live: { label: "En vivo", tone: "emerald" },
  planned: { label: "Pendiente", tone: "amber" },
  file: { label: "Archivo", tone: "sky" },
  internal: { label: "Demo", tone: "slate" },
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export default function ComparablesPage() {
  const [sources, setSources] = useState<SourceInfo[]>([]);
  const [jobs, setJobs] = useState<ScrapeJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);

  // Catálogo
  const [items, setItems] = useState<Property[]>([]);
  const [total, setTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogCity, setCatalogCity] = useState("all");
  const [catalogSource, setCatalogSource] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);

  // Scraping
  const [scrapeSource, setScrapeSource] = useState("fincaraiz");
  const [scrapeCity, setScrapeCity] = useState("bogota");
  const [scrapeLimit, setScrapeLimit] = useState("30");
  const [scrapePages, setScrapePages] = useState("1");
  const [scraping, setScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapeNotice, setScrapeNotice] = useState<string | null>(null);

  // CSV
  const [importCity, setImportCity] = useState("bogota");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const liveSources = useMemo(() => sources.filter((source) => source.status === "live"), [sources]);
  const selectedSource = liveSources.find((source) => source.code === scrapeSource) ?? liveSources[0] ?? null;
  const scrapeCities = selectedSource?.cities ?? ["bogota"];
  const activeScrapeCity = scrapeCities.includes(scrapeCity) ? scrapeCity : scrapeCities[0];

  const loadJobs = useCallback(async (): Promise<ScrapeJob[]> => {
    try {
      const data = await api<ScrapeJob[]>("/api/scraping/jobs?limit=10");
      setJobs(data);
      return data;
    } catch {
      return [];
    } finally {
      setJobsLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
      if (catalogCity !== "all") params.set("city", catalogCity);
      if (catalogSource !== "all") params.set("source", catalogSource);
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
      const data = await api<PropertyListResponse>(`/api/properties?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (error) {
      setCatalogError(errorMessage(error, "No se pudo cargar el catálogo de comparables."));
    } finally {
      setCatalogLoading(false);
    }
  }, [catalogCity, catalogSource, debouncedSearch, page]);

  useEffect(() => {
    let ignore = false;
    api<SourceInfo[]>("/api/sources")
      .then((data) => {
        if (!ignore) {
          setSources(data);
          const firstLive = data.find((source) => source.status === "live");
          if (firstLive) {
            setScrapeSource(firstLive.code);
            setScrapeCity(firstLive.cities[0] ?? "bogota");
          }
        }
      })
      .catch(() => {
        /* el panel de fuentes queda vacío */
      });
    void loadJobs();
    return () => {
      ignore = true;
    };
  }, [loadJobs]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Polling de trabajos activos
  useEffect(() => {
    const active = jobs.some((job) => job.status === "queued" || job.status === "running");
    if (!active) return;
    const timer = window.setInterval(async () => {
      const data = await loadJobs();
      if (!data.some((job) => job.status === "queued" || job.status === "running")) {
        void loadCatalog();
      }
    }, 1800);
    return () => window.clearInterval(timer);
  }, [jobs, loadJobs, loadCatalog]);

  const handleSourceChange = (code: string) => {
    setScrapeSource(code);
    setScrapeError(null);
    setScrapeNotice(null);
    const source = liveSources.find((item) => item.code === code);
    setScrapePages(code === "estately" ? "2" : "1");
    setScrapeCity(source?.cities[0] ?? "bogota");
  };

  const handleScrape = async () => {
    if (!selectedSource) return;
    const limit = Math.max(1, Math.min(200, Math.round(Number(scrapeLimit) || 30)));
    const pages = Math.max(1, Math.min(10, Math.round(Number(scrapePages) || 1)));
    setScraping(true);
    setScrapeError(null);
    setScrapeNotice(null);
    try {
      const job = await api<ScrapeJob>("/api/scraping/run", {
        method: "POST",
        body: { source: selectedSource.code, city_code: activeScrapeCity, limit, pages },
      });
      setJobs((previous) => [job, ...previous.filter((item) => item.id !== job.id)]);
      setScrapeNotice(`Extracción iniciada para ${selectedSource.name} (${CITY_NAMES[activeScrapeCity] ?? activeScrapeCity}). Puede tardar unos segundos.`);
      void loadJobs();
    } catch (error) {
      setScrapeError(errorMessage(error, "No se pudo iniciar la extracción."));
    } finally {
      setScraping(false);
    }
  };

  const handleDownloadTemplate = async (cityCode: string) => {
    try {
      await downloadWithAuth(`/api/comparables/template?city_code=${cityCode}`, `plantilla_comparables_${cityCode}.csv`);
    } catch (error) {
      setImportError(errorMessage(error, "No se pudo descargar la plantilla."));
    }
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      const result = await api<CsvImportResult>(`/api/comparables/import?city_code=${importCity}`, {
        method: "POST",
        formData,
      });
      setImportResult(result);
      setImportFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setPage(0);
      void loadCatalog();
    } catch (error) {
      setImportError(errorMessage(error, "No se pudo importar el archivo."));
    } finally {
      setImporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeJob = jobs.find((job) => job.status === "queued" || job.status === "running") ?? null;
  const detailSource = selectedSource;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-brand-700">Datos</p>
          <h1 className="mt-1 font-display text-[28px] font-extrabold tracking-tight text-brand-950 sm:text-[32px]">Comparables y fuentes</h1>
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-stone-500">
            Extrae publicaciones en vivo, importa tus propios comparables por CSV y revisa el catálogo que alimenta el motor de valoración.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="brand">{formatNumber(total)} comparables visibles</Badge>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadCatalog()} disabled={catalogLoading}>
            <RefreshCw className={cx("h-3.5 w-3.5", catalogLoading && "animate-spin")} /> Actualizar
          </Button>
        </div>
      </div>

      {/* Scraping + CSV */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-900 text-white">
              <Database className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Extraer datos en vivo</h2>
              <p className="text-[12px] text-stone-500">Ejecuta un conector y guarda las publicaciones en el catálogo compartido.</p>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            <Field label="Fuente" htmlFor="scrape-source">
              <Select id="scrape-source" value={scrapeSource} onChange={(event) => handleSourceChange(event.target.value)}>
                {liveSources.length === 0 && <option value="">Cargando fuentes…</option>}
                {liveSources.map((source) => (
                  <option key={source.code} value={source.code}>
                    {source.name} · {source.cities.map((code) => CITY_NAMES[code] ?? code).join(", ")}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-3 gap-2.5">
              <Field label="Ciudad" htmlFor="scrape-city">
                <Select
                  id="scrape-city"
                  value={activeScrapeCity}
                  onChange={(event) => setScrapeCity(event.target.value)}
                  disabled={scrapeCities.length <= 1}
                  className="px-2.5"
                >
                  {scrapeCities.map((code) => (
                    <option key={code} value={code}>
                      {CITY_NAMES[code] ?? code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Máx. publicaciones" htmlFor="scrape-limit">
                <Input id="scrape-limit" type="number" min={1} max={200} value={scrapeLimit} onChange={(event) => setScrapeLimit(event.target.value)} />
              </Field>
              <Field label="Páginas por tipo" htmlFor="scrape-pages">
                <Input id="scrape-pages" type="number" min={1} max={10} value={scrapePages} onChange={(event) => setScrapePages(event.target.value)} />
              </Field>
            </div>

            {detailSource && (
              <div className="space-y-2 rounded-2xl bg-stone-50 p-3.5">
                <p className="text-[12px] leading-relaxed text-stone-600">{detailSource.description}</p>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-800">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  {detailSource.legal_note}
                </p>
                {detailSource.code === "estately" && (
                  <p className="text-[11px] text-stone-400">Estately devuelve ~15 publicaciones por página: usa 2 páginas para obtener ~30.</p>
                )}
              </div>
            )}

            {scrapeError && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {scrapeError}
              </div>
            )}
            {scrapeNotice && !activeJob && (
              <div className="flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-[12.5px] text-brand-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" /> {scrapeNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => void handleScrape()} loading={scraping} disabled={!selectedSource}>
                {!scraping && <Play className="h-4 w-4" />}
                {scraping ? "Iniciando…" : "Ejecutar extracción"}
              </Button>
              {activeJob && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-amber-700">
                  <Spinner className="h-3.5 w-3.5" /> {activeJob.source} · {JOB_STATUS[activeJob.status]?.label.toLowerCase()}…
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Importar comparables CSV</h2>
              <p className="text-[12px] text-stone-500">Carga cierres, avalúos internos o bases propias. Quedan privados de tu organización.</p>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
              <Field label="Ciudad de los datos" htmlFor="import-city">
                <Select
                  id="import-city"
                  value={importCity}
                  onChange={(event) => {
                    setImportCity(event.target.value);
                    setImportResult(null);
                    setImportError(null);
                  }}
                >
                  <option value="bogota">Bogotá · COP · m²</option>
                  <option value="cali">Cali · COP · m²</option>
                  <option value="funza">Funza · COP · m²</option>
                  <option value="indianapolis">Indianápolis · USD · ft²</option>
                </Select>
              </Field>
              <Button type="button" variant="outline" onClick={() => void handleDownloadTemplate(importCity)} title="Descargar plantilla CSV con encabezados y ejemplo">
                <Download className="h-4 w-4" /> Plantilla
              </Button>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click();
              }}
              role="button"
              tabIndex={0}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50/60 px-4 py-6 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-brand-700 shadow-sm">
                <Upload className="h-5 w-5" />
              </span>
              <p className="mt-2.5 text-[13px] font-semibold text-stone-700">
                {importFile ? importFile.name : "Haz clic para seleccionar un archivo CSV"}
              </p>
              <p className="mt-1 text-[11.5px] text-stone-400">
                {importFile
                  ? `${formatNumber(importFile.size / 1024, 1)} KB · listo para importar`
                  : "Máximo 2 MB. Área en la unidad local (m² en Bogotá, ft² en Indianápolis)."}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(event) => {
                  setImportFile(event.target.files?.[0] ?? null);
                  setImportResult(null);
                  setImportError(null);
                }}
              />
            </div>

            <p className="text-[11.5px] leading-relaxed text-stone-500">
              Columnas reconocidas: <span className="font-medium text-stone-600">titulo, tipo, precio, area, habitaciones, banos, parqueaderos, antiguedad, estado, pintura, estado_banos, pisos, patio, estrato, lat, lng, barrio, direccion, url, imagen</span>. Las filas inválidas se omiten y se reportan.
            </p>

            {importError && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {importError}
              </div>
            )}
            {importResult && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-[12.5px] text-emerald-900">
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Importación completada
                </p>
                <p className="mt-1">
                  {importResult.total_rows} filas leídas · <span className="font-semibold">{importResult.created} nuevas</span> · {importResult.updated} actualizadas ·{" "}
                  {importResult.skipped} omitidas.
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="mt-2 max-h-28 list-disc space-y-1 overflow-y-auto pl-4 text-[11.5px] text-rose-700">
                    {importResult.errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <Button type="button" onClick={() => void handleImport()} loading={importing} disabled={!importFile} className="w-full">
              {!importing && <Upload className="h-4 w-4" />}
              {importing ? "Importando…" : "Importar archivo"}
            </Button>
          </div>
        </section>
      </div>

      {/* Catálogo */}
      <section className="rounded-3xl border border-stone-200 bg-white shadow-card">
        <div className="border-b border-stone-100 p-5">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-tight text-brand-950">Catálogo de comparables</h2>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              Datos demo, extracciones en vivo y comparables privados de tu organización que alimentan las estimaciones.
            </p>
          </div>
          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_190px_210px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar título, barrio, dirección…"
                className="pl-9"
                aria-label="Buscar en el catálogo"
              />
            </div>
            <Select
              value={catalogCity}
              onChange={(event) => {
                setCatalogCity(event.target.value);
                setPage(0);
              }}
              aria-label="Filtrar por ciudad"
            >
              <option value="all">Todas las ciudades</option>
              <option value="bogota">Bogotá</option>
              <option value="cali">Cali</option>
              <option value="funza">Funza</option>
              <option value="indianapolis">Indianápolis</option>
            </Select>
            <Select
              value={catalogSource}
              onChange={(event) => {
                setCatalogSource(event.target.value);
                setPage(0);
              }}
              aria-label="Filtrar por fuente"
            >
              <option value="all">Todas las fuentes</option>
              {sources.map((source) => (
                <option key={source.code} value={source.code}>
                  {source.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {catalogError && (
          <div className="m-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {catalogError}
          </div>
        )}

        <div className="scroll-slim overflow-x-auto">
          {catalogLoading && items.length === 0 ? (
            <div className="space-y-2 p-5">
              {[0, 1, 2, 3, 4].map((item) => (
                <Skeleton key={item} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-[14px] font-semibold text-stone-700">No hay comparables con estos filtros</p>
              <p className="mt-1 text-[12.5px] text-stone-500">Prueba con otra búsqueda, fuente o ciudad.</p>
            </div>
          ) : (
            <table className="w-full min-w-[1080px] border-collapse text-left">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50/60 text-[10.5px] font-semibold uppercase tracking-wide text-stone-400">
                  <th className="px-5 py-2.5">Propiedad</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5">Sector</th>
                  <th className="px-3 py-2.5 text-right">Precio</th>
                  <th className="px-3 py-2.5 text-right">Área</th>
                  <th className="px-3 py-2.5 text-center">Hab / Baños / Parq</th>
                  <th className="px-3 py-2.5 text-right">Precio / unidad</th>
                  <th className="px-3 py-2.5">Publicado</th>
                  <th className="px-5 py-2.5 text-right">Enlace</th>
                </tr>
              </thead>
              <tbody className={cx("divide-y divide-stone-100 transition-opacity", catalogLoading && "opacity-60")}>
                {items.map((item) => (
                  <tr key={item.id} className="align-middle transition-colors hover:bg-stone-50/70">
                    <td className="max-w-[340px] px-5 py-3">
                      <p className="truncate text-[13px] font-semibold text-stone-800" title={item.title}>
                        {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone={item.source === "demo" ? "slate" : item.source === "csv" ? "sky" : "brand"}>{sourceLabel(item.source)}</Badge>
                        {item.is_private && <Badge tone="violet">Privado</Badge>}
                        <span className="truncate text-[11px] text-stone-400">
                          {CITY_NAMES[item.city_code ?? ""] ?? item.city_code} {item.address ? `· ${item.address}` : ""}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px] text-stone-600">{propertyTypeLabel(item.property_type)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px] text-stone-600">{item.sector_name ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-display text-[13px] font-bold text-brand-950">{formatCurrency(item.price, item.currency)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[12.5px] text-stone-600">
                      {formatArea(item.area_local, item.area_unit)}
                      {item.area_unit === "sqft" && <span className="block text-[10.5px] text-stone-400">{formatNumber(item.area_m2, 0)} m²</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-center text-[12.5px] text-stone-600">
                      {item.rooms} · {item.bathrooms} · {item.parking}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[12.5px] text-stone-600">
                      {formatPricePerArea(item.price_per_local_unit, item.currency, unitShort(item.area_unit))}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-stone-500">{formatDate(item.published_at ?? item.scraped_at)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-500 transition-colors hover:border-stone-300 hover:bg-white hover:text-brand-800"
                          title="Abrir publicación original"
                          aria-label="Abrir publicación original"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-[12px] text-stone-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-5 py-3.5 text-[12.5px] text-stone-500">
          <span>
            {total === 0 ? "Sin resultados" : `Mostrando ${page * PAGE_SIZE + 1}–${Math.min(total, (page + 1) * PAGE_SIZE)} de ${formatNumber(total)}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              disabled={page === 0 || catalogLoading}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 text-[12px] font-semibold text-stone-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Anterior
            </button>
            <span className="tabular-nums text-stone-400">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}
              disabled={page >= totalPages - 1 || catalogLoading}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 text-[12px] font-semibold text-stone-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Historial de extracciones + fuentes */}
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Extracciones recientes</h2>
              <p className="text-[12px] text-stone-500">Trabajos ejecutados por tu organización.</p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => void loadJobs()}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="mt-3.5 space-y-2">
            {jobsLoading && jobs.length === 0 && (
              <>
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </>
            )}
            {!jobsLoading && jobs.length === 0 && (
              <p className="rounded-xl bg-stone-50 px-3 py-4 text-[12.5px] text-stone-500">
                Aún no has ejecutado extracciones. Prueba con Fincaraiz (Bogotá) o Estately (Indianápolis); también puedes hacerlo desde la terminal con el CLI.
              </p>
            )}
            {jobs.map((job) => {
              const status = JOB_STATUS[job.status] ?? { label: job.status, tone: "slate" as const };
              return (
                <div key={job.id} className="rounded-xl border border-stone-200 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-stone-800">
                        {sources.find((source) => source.code === job.source)?.name ?? job.source}
                      </span>
                      <span className="text-[11.5px] text-stone-400">
                        {CITY_NAMES[job.city_code] ?? job.city_code} · {formatDate(job.created_at, true)}
                      </span>
                    </div>
                    <Badge tone={status.tone}>
                      {(job.status === "running" || job.status === "queued") && <Spinner className="h-3 w-3" />}
                      {status.label}
                    </Badge>
                  </div>
                  {(job.message || job.error) && (
                    <p className={cx("mt-1.5 text-[12px] leading-snug", job.error ? "text-rose-700" : "text-stone-500")}>{job.error ?? job.message}</p>
                  )}
                  {job.status === "success" && (
                    <p className="mt-1 text-[11.5px] text-stone-400">
                      {job.found_count} procesadas · {job.created_count} nuevas · {job.updated_count} actualizadas
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Registro de fuentes</h2>
            <p className="text-[12px] text-stone-500">Qué está activo, qué es demo y qué falta por construir. Sin datos simulados como si fueran reales.</p>
          </div>
          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
            {sources.map((source) => {
              const status = SOURCE_STATUS[source.status] ?? { label: source.status, tone: "slate" as const };
              return (
                <div key={source.code} className="rounded-2xl border border-stone-200 bg-stone-50/40 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold text-stone-800">{source.name}</p>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-stone-400">{source.cities.map((code) => CITY_NAMES[code] ?? code).join(" · ")}</p>
                  <p className="mt-2 text-[12px] leading-relaxed text-stone-600">{source.description}</p>
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-400">
                    <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" /> {source.legal_note}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
