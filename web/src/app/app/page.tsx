"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Calculator,
  Check,
  History,
  Info,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves,
  X,
} from "lucide-react";
import type { MapMarker } from "@/components/MapView";
import { EstimateForm } from "@/components/EstimateForm";
import { EstimateResult } from "@/components/EstimateResult";
import { PropertyCard } from "@/components/PropertyCard";
import { RiskPreviewStrip } from "@/components/RiskPreview";
import { Button, Field, Input, Select, Skeleton, Spinner } from "@/components/ui";
import { cityUI, defaultAreaForType } from "@/lib/cityConfig";
import { defaultForm, formFromEstimate, formFromProperty, formToRequest, validateForm, type EstimateFormState } from "@/lib/estimateForm";
import { api, ApiError } from "@/lib/api";
import {
  cx,
  formatArea,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatNumber,
  formatRadius,
  haversineMeters,
} from "@/lib/format";
import { verdictTone } from "@/lib/riskUi";
import type {
  City,
  EstimateOut,
  EstimateSummary,
  NearbyResponse,
  Property,
  RiskAssessment,
  RiskZone,
  Sector,
} from "@/lib/types";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#e9ebe6]">
      <div className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-stone-500 shadow-sm">
        <Spinner className="h-4 w-4" /> Cargando mapa…
      </div>
    </div>
  ),
});

const CITY_SHORT: Record<string, string> = { bogota: "Bogotá", cali: "Cali", funza: "Funza", indianapolis: "Indianápolis" };

interface ExploreFilters {
  q: string;
  type: string;
  minRooms: string;
  maxPrice: string;
  minArea: string;
}

const defaultFilters = (): ExploreFilters => ({ q: "", type: "all", minRooms: "0", maxPrice: "", minArea: "" });

export default function WorkspacePage() {
  const [cities, setCities] = useState<City[]>([]);
  const [cityCode, setCityCode] = useState("bogota");
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [sectorsLoading, setSectorsLoading] = useState(false);
  const [mode, setMode] = useState<"explore" | "estimate">("explore");
  const [center, setCenter] = useState({ lat: 4.6486, lng: -74.085 });
  const [locationSectorId, setLocationSectorId] = useState("");
  const [fitSignal, setFitSignal] = useState(0);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number; signal: number } | null>(null);
  const flySignalRef = useRef(0);

  // Explorar
  const [radius, setRadius] = useState(1200);
  const [filters, setFilters] = useState<ExploreFilters>(defaultFilters);
  const [debouncedFilters, setDebouncedFilters] = useState<ExploreFilters>(defaultFilters);
  const [nearby, setNearby] = useState<Property[]>([]);
  const [nearbyTotal, setNearbyTotal] = useState(0);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState<number | null>(null);

  // Estimar
  const [form, setForm] = useState<EstimateFormState>(() => defaultForm("bogota"));
  const [estimate, setEstimate] = useState<EstimateOut | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [estimateStale, setEstimateStale] = useState(false);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [history, setHistory] = useState<EstimateSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [pendingFinalPrice, setPendingFinalPrice] = useState<number | null>(null);
  const [finalPricePending, setFinalPricePending] = useState(false);
  const [finalPriceError, setFinalPriceError] = useState<string | null>(null);

  // Riesgo y capas del mapa
  const [riskZones, setRiskZones] = useState<RiskZone[]>([]);
  const [showGeoLayer, setShowGeoLayer] = useState(false);
  const [showSecLayer, setShowSecLayer] = useState(false);
  const [riskPreview, setRiskPreview] = useState<RiskAssessment | null>(null);
  const [riskPreviewLoading, setRiskPreviewLoading] = useState(false);

  const pendingLoadRef = useRef<EstimateOut | null>(null);
  const resultAnchorRef = useRef<HTMLDivElement | null>(null);
  const formAnchorRef = useRef<HTMLDivElement | null>(null);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const finalPriceTimerRef = useRef<number | null>(null);
  const finalPriceSeqRef = useRef(0);

  const city = useMemo(() => cities.find((item) => item.code === cityCode) ?? null, [cities, cityCode]);
  const ui = cityUI(city?.code ?? "bogota");

  // ------------------------------------------------------------------ carga inicial
  useEffect(() => {
    let ignore = false;
    api<City[]>("/api/cities", { auth: false })
      .then((data) => {
        if (ignore) return;
        let stored = "bogota";
        try {
          const saved = window.localStorage.getItem("valora_city");
          if (saved && data.some((item) => item.code === saved)) stored = saved;
        } catch {
          /* sin almacenamiento */
        }
        setCityCode(stored);
        setCities(data);
      })
      .catch(() => {
        if (!ignore) setNearbyError("No se pudo cargar la configuración de ciudades.");
      });
    return () => {
      ignore = true;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await api<EstimateSummary[]>("/api/estimates?limit=12"));
    } catch {
      /* silencioso: el historial es complementario */
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const cancelFinalPriceUpdate = useCallback(() => {
    if (finalPriceTimerRef.current !== null) {
      window.clearTimeout(finalPriceTimerRef.current);
      finalPriceTimerRef.current = null;
    }
    finalPriceSeqRef.current += 1;
    setPendingFinalPrice(null);
    setFinalPricePending(false);
    setFinalPriceError(null);
  }, []);

  // Si cambia la estimación activa (nueva, historial, cambio de ciudad), descarta ajustes pendientes.
  useEffect(() => {
    cancelFinalPriceUpdate();
    return () => {
      if (finalPriceTimerRef.current !== null) {
        window.clearTimeout(finalPriceTimerRef.current);
        finalPriceTimerRef.current = null;
      }
    };
  }, [estimate?.id, cancelFinalPriceUpdate]);

  const handleFinalPriceChange = useCallback(
    (price: number) => {
      if (!estimate || (estimate.status ?? "analisis") !== "analisis") return;
      if (!Number.isFinite(price) || price <= 0) return;
      const targetId = estimate.id;
      const seq = finalPriceSeqRef.current + 1;
      finalPriceSeqRef.current = seq;
      setPendingFinalPrice(price);
      setFinalPricePending(true);
      setFinalPriceError(null);
      if (finalPriceTimerRef.current !== null) window.clearTimeout(finalPriceTimerRef.current);
      finalPriceTimerRef.current = window.setTimeout(async () => {
        try {
          const updated = await api<EstimateOut>(`/api/estimates/${targetId}/final-price`, {
            method: "PATCH",
            body: { final_purchase_price: price },
          });
          if (seq !== finalPriceSeqRef.current) return;
          setEstimate((previous) => (previous && previous.id === updated.id ? updated : previous));
          setPendingFinalPrice(null);
          void loadHistory();
        } catch (error) {
          if (seq !== finalPriceSeqRef.current) return;
          setFinalPriceError(
            error instanceof ApiError ? error.message : "No se pudo actualizar el precio final de compra. Intenta de nuevo.",
          );
        } finally {
          if (seq === finalPriceSeqRef.current) setFinalPricePending(false);
        }
      }, 180);
    },
    [estimate, loadHistory],
  );

  const applyEstimateDetail = useCallback((detail: EstimateOut) => {
    cancelFinalPriceUpdate();
    setMode("estimate");
    setCenter({ lat: detail.lat, lng: detail.lng });
    setLocationSectorId(detail.sector_id ? String(detail.sector_id) : detail.input.sector_id ? String(detail.input.sector_id) : "");
    setForm(formFromEstimate(detail));
    setEstimate(detail);
    setEstimateError(null);
    setEstimateStale(false);
    setSelectedCompId(null);
    setFitSignal((value) => value + 1);
  }, [cancelFinalPriceUpdate]);

  // Cambio de ciudad (o carga inicial): resetear o aplicar estimación pendiente del historial
  useEffect(() => {
    const activeCity = cities.find((item) => item.code === cityCode);
    if (!activeCity) return;
    const code = activeCity.code;
    let ignore = false;
    setSectorsLoading(true);
    setSectors([]);
    setRiskZones([]);
    setRiskPreview(null);
    Promise.all([
      api<Sector[]>(`/api/cities/${code}/sectors`),
      api<RiskZone[]>(`/api/cities/${code}/risk-zones`),
    ])
      .then(([sectorData, zoneData]) => {
        if (ignore) return;
        setSectors(sectorData);
        setRiskZones(zoneData);
      })
      .catch(() => {
        if (ignore) return;
        setSectors([]);
        setRiskZones([]);
      })
      .finally(() => {
        if (!ignore) setSectorsLoading(false);
      });

    const pending = pendingLoadRef.current;
    if (pending && pending.city_code === code) {
      pendingLoadRef.current = null;
      applyEstimateDetail(pending);
    } else {
      setCenter({ lat: activeCity.center_lat, lng: activeCity.center_lng });
      setLocationSectorId("");
      setRadius(activeCity.default_radius_m);
      setFilters(defaultFilters());
      setDebouncedFilters(defaultFilters());
      setSelectedPropertyId(null);
      setNearby([]);
      setNearbyTotal(0);
      setNearbyError(null);
      setForm(defaultForm(code, activeCity.default_radius_m));
      setEstimate(null);
      setEstimateError(null);
      setEstimateStale(false);
      setSelectedCompId(null);
      setFlyTo(null);
      setFitSignal((value) => value + 1);
      panelScrollRef.current?.scrollTo({ top: 0 });
    }
    return () => {
      ignore = true;
    };
  }, [cityCode, cities, applyEstimateDetail]);

  // Debounce de filtros de exploración
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedFilters(filters), 280);
    return () => window.clearTimeout(timer);
  }, [filters]);

  // Evaluación de riesgo del punto (vista previa para Explorar y el formulario)
  useEffect(() => {
    if (!city) return;
    let ignore = false;
    setRiskPreviewLoading(true);
    const timer = window.setTimeout(() => {
      api<RiskAssessment>(`/api/risk/assess?city=${city.code}&lat=${center.lat}&lng=${center.lng}`)
        .then((data) => {
          if (!ignore) setRiskPreview(data);
        })
        .catch(() => {
          if (!ignore) setRiskPreview(null);
        })
        .finally(() => {
          if (!ignore) setRiskPreviewLoading(false);
        });
    }, 160);
    return () => {
      ignore = true;
      window.clearTimeout(timer);
    };
  }, [city, center.lat, center.lng]);

  // Búsqueda de propiedades cercanas (modo explorar)
  useEffect(() => {
    if (!city || mode !== "explore") return;
    let ignore = false;
    setNearbyLoading(true);
    setNearbyError(null);
    const params = new URLSearchParams({
      city: city.code,
      lat: String(center.lat),
      lng: String(center.lng),
      radius_m: String(radius),
      limit: "300",
    });
    if (debouncedFilters.type !== "all") params.set("property_type", debouncedFilters.type);
    if (debouncedFilters.q.trim()) params.set("q", debouncedFilters.q.trim());
    if (Number(debouncedFilters.minRooms) > 0) params.set("min_rooms", debouncedFilters.minRooms);
    if (debouncedFilters.maxPrice.trim()) params.set("max_price", debouncedFilters.maxPrice.trim());
    if (debouncedFilters.minArea.trim()) params.set("min_area", debouncedFilters.minArea.trim());
    api<NearbyResponse>(`/api/properties/nearby?${params.toString()}`)
      .then((response) => {
        if (ignore) return;
        setNearby(response.items);
        setNearbyTotal(response.total);
      })
      .catch((error) => {
        if (ignore) return;
        setNearby([]);
        setNearbyTotal(0);
        setNearbyError(error instanceof ApiError ? error.message : "No se pudieron cargar las propiedades cercanas.");
      })
      .finally(() => {
        if (!ignore) setNearbyLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [city, mode, center.lat, center.lng, radius, debouncedFilters]);

  useEffect(() => {
    if (selectedPropertyId !== null && !nearby.some((item) => item.id === selectedPropertyId)) {
      setSelectedPropertyId(null);
    }
  }, [nearby, selectedPropertyId]);

  // ------------------------------------------------------------------ acciones
  const switchCity = (code: string) => {
    if (code === cityCode) return;
    pendingLoadRef.current = null;
    setCityCode(code);
    try {
      window.localStorage.setItem("valora_city", code);
    } catch {
      /* sin almacenamiento */
    }
  };

  const changeMode = (nextMode: "explore" | "estimate") => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setFitSignal((value) => value + 1);
    panelScrollRef.current?.scrollTo({ top: 0 });
  };

  const nearestSectorId = useCallback(
    (lat: number, lng: number): string => {
      if (!sectors.length || !city) return "";
      let best: Sector | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const sector of sectors) {
        const distance = haversineMeters(lat, lng, sector.center_lat, sector.center_lng);
        if (distance < bestDistance) {
          best = sector;
          bestDistance = distance;
        }
      }
      const threshold = city.area_unit === "sqft" ? 9000 : 4500;
      return best && bestDistance <= threshold ? String(best.id) : "";
    },
    [sectors, city],
  );

  const updateForm = useCallback(
    (patch: Partial<EstimateFormState>) => {
      setForm((previous) => {
        const next = { ...previous, ...patch };
        if (patch.propertyType && patch.propertyType !== previous.propertyType) {
          const wasLot = previous.propertyType === "lote";
          const isLot = patch.propertyType === "lote";
          if (wasLot !== isLot) next.area = String(defaultAreaForType(ui, patch.propertyType));
        }
        return next;
      });
      setEstimateStale(true);
      setEstimateError(null);
    },
    [ui],
  );

  const selectSector = (sectorId: string) => {
    setLocationSectorId(sectorId);
    if (estimate) setEstimateStale(true);
    setEstimateError(null);
    if (!sectorId) return;
    const sector = sectors.find((item) => String(item.id) === sectorId);
    if (!sector) return;
    setCenter({ lat: sector.center_lat, lng: sector.center_lng });
    setFlyTo({ lat: sector.center_lat, lng: sector.center_lng, zoom: 13.5, signal: ++flySignalRef.current });
    setSelectedPropertyId(null);
  };

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      setCenter({ lat, lng });
      setSelectedPropertyId(null);
      setLocationSectorId(nearestSectorId(lat, lng));
      setEstimateError(null);
      if (mode === "estimate" && estimate) {
        // El punto cambió: los comparables anteriores ya no corresponden a esta ubicación.
        setEstimate(null);
        setSelectedCompId(null);
        setEstimateStale(false);
      } else if (estimate) {
        setEstimateStale(true);
      }
    },
    [mode, estimate, nearestSectorId],
  );

  const handleEstimate = async () => {
    if (!city) return;
    const validation = validateForm(form, city);
    if (validation) {
      setEstimateError(validation);
      return;
    }
    setEstimating(true);
    setEstimateError(null);
    try {
      const payload = formToRequest(city, form, center, locationSectorId || null);
      const response = await api<EstimateOut>("/api/estimates", { method: "POST", body: payload });
      setEstimate(response);
      setEstimateStale(false);
      setSelectedCompId(null);
      setFitSignal((value) => value + 1);
      void loadHistory();
      window.setTimeout(() => resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (error) {
      setEstimateError(error instanceof ApiError ? error.message : "No se pudo calcular el precio. Intenta de nuevo.");
    } finally {
      setEstimating(false);
    }
  };

  const newEstimate = () => {
    if (!city) return;
    setEstimate(null);
    setEstimateError(null);
    setEstimateStale(false);
    setSelectedCompId(null);
    setForm(defaultForm(city.code, city.default_radius_m));
    window.setTimeout(() => formAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const editEstimate = () => {
    formAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const estimateFromProperty = (property: Property) => {
    if (!city) return;
    setForm(formFromProperty(property, city.code, radius, form.horizonYears));
    setCenter({ lat: property.lat, lng: property.lng });
    setLocationSectorId(property.sector_id ? String(property.sector_id) : nearestSectorId(property.lat, property.lng));
    setEstimate(null);
    setEstimateError(null);
    setEstimateStale(false);
    setSelectedCompId(null);
    setSelectedPropertyId(null);
    setMode("estimate");
    setFitSignal((value) => value + 1);
    setFlyTo({ lat: property.lat, lng: property.lng, zoom: 14, signal: ++flySignalRef.current });
    panelScrollRef.current?.scrollTo({ top: 0 });
  };

  const loadHistoryEstimate = async (id: number) => {
    try {
      const detail = await api<EstimateOut>(`/api/estimates/${id}`);
      if (detail.city_code !== cityCode) {
        pendingLoadRef.current = detail;
        setCityCode(detail.city_code);
        try {
          window.localStorage.setItem("valora_city", detail.city_code);
        } catch {
          /* sin almacenamiento */
        }
        window.setTimeout(() => resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 700);
      } else {
        applyEstimateDetail(detail);
        window.setTimeout(() => resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      }
    } catch {
      /* la estimación pudo ser eliminada */
    }
  };

  const selectComp = (compId: string | null) => {
    setSelectedCompId(compId);
    if (!compId || !estimate) return;
    const numericId = Number(compId.replace("comp-", ""));
    const comp = estimate.result.comparables.find((item) => item.id === numericId);
    if (comp) setFlyTo({ lat: comp.lat, lng: comp.lng, zoom: 14, signal: ++flySignalRef.current });
  };

  const filtersActive =
    filters.q.trim() !== "" || filters.type !== "all" || filters.minRooms !== "0" || filters.maxPrice.trim() !== "" || filters.minArea.trim() !== "";

  // ------------------------------------------------------------------ marcadores y radio
  const markers = useMemo<MapMarker[]>(() => {
    if (mode === "explore") {
      const list: MapMarker[] = nearby.map((property) => ({
        id: `prop-${property.id}`,
        lat: property.lat,
        lng: property.lng,
        kind: "property",
        priceLabel: formatCompactCurrency(property.price, property.currency),
        title: `${property.title} · ${formatCurrency(property.price, property.currency)}`,
        selected: selectedPropertyId === property.id,
        onClick: () => setSelectedPropertyId((current) => (current === property.id ? null : property.id)),
      }));
      list.push({ id: "origin", lat: center.lat, lng: center.lng, kind: "origin", title: "Centro de búsqueda" });
      return list;
    }
    const subject: MapMarker = {
      id: "subject",
      lat: center.lat,
      lng: center.lng,
      kind: "subject",
      priceLabel: estimate ? formatCompactCurrency(estimate.result.purchase_price, estimate.result.currency) : undefined,
      title: "Inmueble a valorar",
    };
    if (!estimate) return [subject];
    const compMarkers: MapMarker[] = estimate.result.comparables.map((comp) => ({
      id: `comp-${comp.id}`,
      lat: comp.lat,
      lng: comp.lng,
      kind: "comp",
      priceLabel: formatCompactCurrency(comp.price, estimate.result.currency),
      title: `${comp.title} · ${formatNumber(comp.distance_m)} m del inmueble`,
      selected: selectedCompId === `comp-${comp.id}`,
      onClick: () => selectComp(selectedCompId === `comp-${comp.id}` ? null : `comp-${comp.id}`),
    }));
    return [subject, ...compMarkers];
  }, [mode, nearby, selectedPropertyId, center.lat, center.lng, estimate, selectedCompId]);

  const formRadius = Math.max(100, Number(form.radiusM) || city?.default_radius_m || 1200);
  const mapRadius =
    mode === "explore" ? radius : estimate && !estimateStale ? estimate.result.effective_radius_m : formRadius;
  if (cities.length === 0 || !city) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-4 text-sm text-stone-500 shadow-card">
          <Spinner /> Preparando el mapa y los comparables…
        </div>
      </div>
    );
  }

  const radiusMin = ui.radiusPresets[0];
  const radiusMax = ui.radiusPresets[ui.radiusPresets.length - 1];

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1680px] flex-col lg:h-[calc(100vh-4rem)] lg:flex-row">
      {/* Panel izquierdo */}
      <aside className="flex w-full flex-col border-b border-stone-200 bg-white lg:h-full lg:w-[466px] lg:shrink-0 lg:border-b-0 lg:border-r xl:w-[500px]">
        <div className="shrink-0 space-y-3 border-b border-stone-100 px-4 pb-3.5 pt-4 sm:px-5">
          <div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-stone-100 p-1">
              {cities.map((item) => {
                const active = item.code === cityCode;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => switchCity(item.code)}
                    aria-pressed={active}
                    className={cx(
                      "inline-flex items-center justify-center rounded-lg px-1.5 py-1.5 text-[11.5px] font-semibold transition-all",
                      active ? "bg-white text-brand-900 shadow-sm" : "text-stone-500 hover:text-stone-800",
                    )}
                  >
                    {CITY_SHORT[item.code] ?? item.name}
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 flex items-center justify-between px-1 text-[10.5px] text-stone-400">
              <span>{city.country} · venta</span>
              <span>{city.currency} · {ui.areaWord}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => changeMode("explore")}
              className={cx(
                "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all",
                mode === "explore" ? "bg-brand-900 text-white shadow-sm" : "text-stone-500 hover:text-stone-800",
              )}
            >
              <MapIcon className="h-4 w-4" /> Explorar zona
            </button>
            <button
              type="button"
              onClick={() => changeMode("estimate")}
              className={cx(
                "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all",
                mode === "estimate" ? "bg-brand-900 text-white shadow-sm" : "text-stone-500 hover:text-stone-800",
              )}
            >
              <Calculator className="h-4 w-4" /> Estimar precio
            </button>
          </div>
        </div>

        <div ref={panelScrollRef} className="scroll-slim px-4 py-4 sm:px-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {mode === "explore" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Sector" htmlFor="explore-sector">
                  <Select id="explore-sector" value={locationSectorId} onChange={(event) => selectSector(event.target.value)}>
                    <option value="">Toda la zona</option>
                    {sectors.map((sector) => (
                      <option key={sector.id} value={String(sector.id)}>
                        {sector.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11.5px] font-semibold tracking-wide text-stone-500">Radio</span>
                    <span className="text-[11.5px] font-bold text-brand-800">{formatRadius(radius)}</span>
                  </div>
                  <input
                    type="range"
                    min={radiusMin}
                    max={radiusMax}
                    step={100}
                    value={Math.min(radiusMax, Math.max(radiusMin, radius))}
                    onChange={(event) => setRadius(Number(event.target.value))}
                    className="mt-2.5 h-1.5 w-full cursor-pointer"
                    aria-label="Radio de búsqueda"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-stone-400">
                    <span>{formatRadius(radiusMin)}</span>
                    <span>{formatRadius(radiusMax)}</span>
                  </div>
                </div>
              </div>

              <RiskPreviewStrip risk={riskPreview} loading={riskPreviewLoading} />

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input
                  value={filters.q}
                  onChange={(event) => setFilters((previous) => ({ ...previous, q: event.target.value }))}
                  placeholder="Buscar por barrio, dirección o título…"
                  className="pl-9 pr-9"
                  aria-label="Buscar propiedades"
                />
                {filters.q && (
                  <button
                    type="button"
                    onClick={() => setFilters((previous) => ({ ...previous, q: "" }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Tipo" htmlFor="explore-type">
                  <Select id="explore-type" value={filters.type} onChange={(event) => setFilters((previous) => ({ ...previous, type: event.target.value }))}>
                    <option value="all">Todos los tipos</option>
                    {ui.propertyTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Habitaciones mín." htmlFor="explore-rooms">
                  <Select id="explore-rooms" value={filters.minRooms} onChange={(event) => setFilters((previous) => ({ ...previous, minRooms: event.target.value }))}>
                    <option value="0">Cualquiera</option>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <option key={value} value={String(value)}>
                        {value}+ habitaciones
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={`Precio máx. (${city.currency})`} htmlFor="explore-max-price">
                  <Input
                    id="explore-max-price"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder={city.currency === "COP" ? "Ej. 800000000" : "Ej. 450000"}
                    value={filters.maxPrice}
                    onChange={(event) => setFilters((previous) => ({ ...previous, maxPrice: event.target.value }))}
                  />
                </Field>
                <Field label={`Área mín. (${ui.areaWord})`} htmlFor="explore-min-area">
                  <Input
                    id="explore-min-area"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder={city.area_unit === "sqft" ? "Ej. 1200" : "Ej. 70"}
                    value={filters.minArea}
                    onChange={(event) => setFilters((previous) => ({ ...previous, minArea: event.target.value }))}
                  />
                </Field>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-3.5">
                <div>
                  <p className="text-[13px] font-bold text-brand-950">
                    {nearbyLoading ? "Buscando propiedades…" : `${formatNumber(nearbyTotal)} ${nearbyTotal === 1 ? "propiedad" : "propiedades"} cerca`}
                  </p>
                  <p className="text-[11.5px] text-stone-400">
                    {locationSectorId ? sectors.find((s) => String(s.id) === locationSectorId)?.name ?? "Sector" : "Zona del punto seleccionado"} · radio {formatRadius(radius)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {filtersActive && (
                    <button
                      type="button"
                      onClick={() => setFilters(defaultFilters())}
                      className="rounded-lg px-2 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      Limpiar
                    </button>
                  )}
                  {nearbyLoading && <Spinner className="h-4 w-4" />}
                </div>
              </div>

              {nearbyError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {nearbyError}
                </div>
              )}

              {nearbyLoading && nearby.length === 0 ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((item) => (
                    <Skeleton key={item} className="h-[92px] w-full rounded-2xl" />
                  ))}
                </div>
              ) : nearby.length === 0 && !nearbyError ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 px-5 py-8 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white text-stone-400 shadow-sm">
                    <Search className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-[14px] font-bold text-brand-950">No hay propiedades en este radio</p>
                  <p className="mx-auto mt-1 max-w-[280px] text-[12.5px] leading-relaxed text-stone-500">
                    Prueba ampliar el radio, mover el punto en el mapa o quitar algunos filtros.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {radius < radiusMax && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setRadius(Math.min(radiusMax, Math.round((radius * 1.6) / 100) * 100))}
                      >
                        Ampliar radio
                      </Button>
                    )}
                    {filtersActive && (
                      <Button type="button" size="sm" variant="outline" onClick={() => setFilters(defaultFilters())}>
                        Quitar filtros
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {nearby.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      currency={property.currency}
                      areaUnit={ui.areaWord}
                      expanded={selectedPropertyId === property.id}
                      selected={selectedPropertyId === property.id}
                      onToggle={() => setSelectedPropertyId((current) => (current === property.id ? null : property.id))}
                      onUseAsBase={() => estimateFromProperty(property)}
                    />
                  ))}
                  {nearby.length < nearbyTotal && (
                    <p className="pt-1 text-center text-[11.5px] text-stone-400">
                      Mostrando {nearby.length} de {nearbyTotal}. Acota el radio o usa filtros para ver el resto.
                    </p>
                  )}
                </div>
              )}

              <p className="flex items-start gap-1.5 rounded-xl bg-stone-50 px-3 py-2.5 text-[11px] leading-relaxed text-stone-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                «Demo» son publicaciones sintéticas; «Fincaraiz» y «Estately» provienen de extracciones en vivo y «CSV propio» de tu organización. Toca una propiedad para expandirla y estimar una similar. Usa «Capas de riesgo» en el mapa para ver riesgo geológico y seguridad.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div ref={formAnchorRef} className="scroll-mt-2">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[17px] font-extrabold tracking-tight text-brand-950">Datos del inmueble</h2>
                    <p className="text-[12px] text-stone-500">
                      {estimate ? "Ajusta los atributos y vuelve a calcular para comparar escenarios." : "Completa los atributos del inmueble que quieres valorar."}
                    </p>
                  </div>
                  {estimate && (
                    <button
                      type="button"
                      onClick={newEstimate}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-[11.5px] font-semibold text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Nueva
                    </button>
                  )}
                </div>
                <EstimateForm
                  city={city}
                  sectors={sectors}
                  form={form}
                  sectorId={locationSectorId}
                  center={center}
                  riskPreview={riskPreview}
                  riskLoading={riskPreviewLoading}
                  onChange={updateForm}
                  onSectorChange={selectSector}
                  onSubmit={() => void handleEstimate()}
                  loading={estimating}
                  error={estimateError}
                />
                {sectorsLoading && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-stone-400">
                    <Spinner className="h-3 w-3" /> Cargando sectores…
                  </p>
                )}
              </div>

              {estimate && estimateStale && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] leading-snug text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  Los datos cambiaron. Pulsa <span className="font-semibold">Calcular precio y negocio</span> para actualizar la estimación.
                </div>
              )}

              <div ref={resultAnchorRef} className="scroll-mt-2" />

              {estimate ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-400">Resultado de la valoración</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/app/proyectos/${estimate.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11.5px] font-bold text-brand-900 transition-colors hover:border-brand-300 hover:bg-brand-100"
                        title="Adecuaciones, perfil público y documentos jurídicos del proyecto"
                      >
                        Adecuaciones, perfil y jurídico <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={editEstimate}
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-700 underline decoration-brand-200 underline-offset-4 hover:text-brand-900"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" /> Editar datos
                      </button>
                    </div>
                  </div>
                  <EstimateResult
                    estimate={estimate}
                    selectedCompId={selectedCompId}
                    onSelectComp={selectComp}
                    finalPrice={pendingFinalPrice ?? estimate.result.investment.purchase_price}
                    onFinalPriceChange={handleFinalPriceChange}
                    finalPricePending={finalPricePending}
                    finalPriceError={finalPriceError}
                    finalPriceLocked={(estimate.status ?? "analisis") !== "analisis"}
                  />
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 p-4">
                  <div className="flex items-start gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-amber-600 shadow-sm">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[13px] font-bold text-brand-950">¿Cómo se calcula?</p>
                      <p className="mt-1 text-[12px] leading-relaxed text-stone-600">
                        Buscamos comparables cerca del punto y obtenemos el valor de mercado. Luego aplicamos el descuento por riesgo geológico y seguridad para fijar el precio de compra recomendado, proyectamos el precio de venta con la plusvalía del sector y comparamos el retorno esperado con el exigido para decirte si es buen negocio.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <section className="border-t border-stone-100 pt-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-stone-700">
                    <History className="h-3.5 w-3.5 text-stone-400" /> Estimaciones recientes
                  </h3>
                  {historyLoading && <Spinner className="h-3.5 w-3.5" />}
                </div>
                {history.length === 0 && !historyLoading ? (
                  <p className="rounded-xl bg-stone-50 px-3 py-3 text-[12px] text-stone-400">
                    Aún no hay estimaciones guardadas en tu organización. La primera que calcules aparecerá aquí.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {history.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void loadHistoryEstimate(item.id)}
                          className={cx(
                            "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                            estimate?.id === item.id ? "border-brand-300 bg-brand-50/60" : "border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50",
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-stone-800">{item.label ?? "Estimación"}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-400">
                              {item.status === "comprado" && (
                                <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Comprada</span>
                              )}
                              {item.status === "vendido" && (
                                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Vendida</span>
                              )}
                              <span>{CITY_SHORT[item.city_code] ?? item.city_name}</span>
                              <span>·</span>
                              <span>{formatArea(item.area_local, item.area_unit)}</span>
                              <span>·</span>
                              <span>{formatDate(item.created_at)}</span>
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-display text-[13.5px] font-extrabold text-brand-950" title="Precio final de compra">
                              {formatCompactCurrency(item.final_purchase_price ?? item.estimate, item.currency)}
                            </span>
                            <span className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-stone-400">
                              <span className={cx("h-1.5 w-1.5 rounded-full", verdictTone(item.verdict).dot)} />
                              {verdictTone(item.verdict).short} · {item.comps_used} comp.
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </aside>

      {/* Mapa */}
      <section className="relative h-[58vh] min-h-[420px] w-full overflow-hidden lg:h-full lg:min-h-0 lg:flex-1">
        <MapView
          city={city}
          center={center}
          zoom={city.default_zoom}
          radiusM={mapRadius}
          markers={markers}
          onMapClick={handleMapClick}
          pickMode
          fitSignal={fitSignal}
          flyTo={flyTo}
          riskZones={riskZones}
          showGeological={showGeoLayer}
          showSecurity={showSecLayer}
          className="h-full w-full"
        />

        <div className="pointer-events-none absolute left-4 top-4 z-10 hidden flex-col gap-1.5 rounded-2xl border border-white/70 bg-white/92 px-3 py-2.5 text-[11.5px] text-stone-600 shadow-card backdrop-blur sm:flex">
          {mode === "explore" ? (
            <>
              <span className="flex items-center gap-2">
                <span className="inline-block h-3 w-7 rounded-full border-[1.5px] border-stone-300 bg-white shadow-sm" /> Propiedades cercanas
              </span>
              <span className="flex items-center gap-2">
                <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-950 shadow-[0_0_0_2px_rgba(15,47,47,0.2)]" /> Centro de búsqueda
              </span>
              <span className="flex items-center gap-2">
                <span className="ml-1 inline-block h-3 w-4 rounded-full border border-dashed border-teal-700/70 bg-teal-700/10" /> Radio de búsqueda
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rotate-[-45deg] rounded-full rounded-br-none border border-brand-950 bg-brand-950" /> Inmueble a valorar
              </span>
              <span className="flex items-center gap-2">
                <span className="inline-block h-3 w-7 rounded-full bg-teal-700 shadow-sm" /> Comparables usados
              </span>
              <span className="flex items-center gap-2">
                <span className="ml-1 inline-block h-3 w-4 rounded-full border border-dashed border-teal-700/70 bg-teal-700/10" /> Radio efectivo
              </span>
            </>
          )}
          {(showGeoLayer || showSecLayer) && (
            <div className="mt-1 space-y-1 border-t border-stone-100 pt-1.5">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" /> {showGeoLayer ? "Riesgo geológico" : "Seguridad"} alto
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" /> Nivel medio
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10b981]" /> Nivel bajo
              </span>
              <span className="block max-w-[178px] text-[10px] leading-snug text-stone-400">
                Zonas demo ilustrativas; reemplazar por datos oficiales (SGC, FEMA, Policía/DANE).
              </span>
            </div>
          )}
        </div>

        <div className="absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setFitSignal((value) => value + 1)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200/80 bg-white/95 px-3 text-[12px] font-semibold text-stone-700 shadow-card backdrop-blur transition-colors hover:bg-white"
            title="Ajustar la vista al contenido"
          >
            <LocateFixed className="h-4 w-4 text-brand-700" /> Centrar
          </button>

          <div className="rounded-2xl border border-stone-200/80 bg-white/95 p-1.5 shadow-card backdrop-blur">
            <p className="flex items-center gap-1.5 px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-stone-400">
              <Layers className="h-3 w-3" /> Capas de riesgo
            </p>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setShowGeoLayer((value) => !value)}
                aria-pressed={showGeoLayer}
                className={cx(
                  "inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-[11.5px] font-semibold transition-colors",
                  showGeoLayer ? "bg-brand-50 text-brand-900 ring-1 ring-brand-200" : "text-stone-600 hover:bg-stone-100",
                )}
              >
                <span className={cx("grid h-4 w-4 shrink-0 place-items-center rounded border", showGeoLayer ? "border-brand-800 bg-brand-800 text-white" : "border-stone-300 bg-white")}>
                  {showGeoLayer && <Check className="h-3 w-3" />}
                </span>
                <Waves className="h-3.5 w-3.5 text-stone-500" /> Riesgo geológico
              </button>
              <button
                type="button"
                onClick={() => setShowSecLayer((value) => !value)}
                aria-pressed={showSecLayer}
                className={cx(
                  "inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-[11.5px] font-semibold transition-colors",
                  showSecLayer ? "bg-brand-50 text-brand-900 ring-1 ring-brand-200" : "text-stone-600 hover:bg-stone-100",
                )}
              >
                <span className={cx("grid h-4 w-4 shrink-0 place-items-center rounded border", showSecLayer ? "border-brand-800 bg-brand-800 text-white" : "border-stone-300 bg-white")}>
                  {showSecLayer && <Check className="h-3 w-3" />}
                </span>
                <ShieldCheck className="h-3.5 w-3.5 text-stone-500" /> Seguridad del sector
              </button>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/70 bg-white/92 px-3.5 py-2 text-[11.5px] font-medium text-stone-600 shadow-card backdrop-blur md:flex">
          <MapPin className="h-3.5 w-3.5 text-brand-700" />
          {mode === "explore"
            ? "Haz clic en el mapa para buscar en otra zona"
            : estimate
              ? "Haz clic en el mapa para valorar otra ubicación"
              : "Haz clic en el mapa para fijar el inmueble"}
          <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-stone-500">
            {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
          </span>
        </div>

      </section>
    </div>
  );
}
