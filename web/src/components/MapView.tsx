"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { cx } from "@/lib/format";
import type { City, RiskZone } from "@/lib/types";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: "property" | "comp" | "subject" | "origin";
  priceLabel?: string;
  title?: string;
  selected?: boolean;
  onClick?: () => void;
}

interface FlyToTarget {
  lat: number;
  lng: number;
  zoom?: number;
  signal: number;
}

interface MapViewProps {
  city: City;
  center: { lat: number; lng: number };
  zoom?: number;
  radiusM?: number | null;
  markers: MapMarker[];
  onMapClick?: (lat: number, lng: number) => void;
  pickMode?: boolean;
  fitSignal?: number;
  flyTo?: FlyToTarget | null;
  riskZones?: RiskZone[];
  showGeological?: boolean;
  showSecurity?: boolean;
  className?: string;
}

const STYLE_URL = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";
const EMPTY_COLLECTION: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function circleFeature(lat: number, lng: number, radiusM: number): GeoJSON.FeatureCollection {
  const steps = 72;
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const coordinates: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    coordinates.push([lng + dLng * Math.cos(angle), lat + dLat * Math.sin(angle)]);
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [coordinates] },
      },
    ],
  };
}

function createMarkerElement(marker: MapMarker): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "valora-marker";
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", marker.title ?? marker.priceLabel ?? "Marcador");
  if (marker.title) el.title = marker.title;

  if (marker.kind === "origin") {
    const dot = document.createElement("div");
    dot.className = "marker-origin";
    el.appendChild(dot);
    return el;
  }
  if (marker.kind === "subject") {
    const wrap = document.createElement("div");
    wrap.className = "marker-subject";
    const label = document.createElement("span");
    label.className = "marker-subject__label";
    label.textContent = marker.priceLabel ? `A valorar · ${marker.priceLabel}` : "Inmueble a valorar";
    const pin = document.createElement("span");
    pin.className = "marker-subject__pin";
    pin.appendChild(document.createElement("span"));
    wrap.append(label, pin);
    el.appendChild(wrap);
    return el;
  }
  const pill = document.createElement("div");
  pill.className = cx(
    "marker-pill",
    marker.kind === "comp" ? "marker-pill--comp" : "marker-pill--property",
    marker.selected && "marker-pill--selected",
  );
  pill.textContent = marker.priceLabel ?? "";
  el.appendChild(pill);
  return el;
}

function markerSignature(marker: MapMarker): string {
  return [marker.lat, marker.lng, marker.kind, marker.priceLabel ?? "", marker.title ?? "", marker.selected ? "1" : "0"].join("|");
}

function riskFeatureCollection(zones: RiskZone[], kind: "geological" | "security"): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: zones
      .filter((zone) => zone.kind === kind && zone.geometry)
      .map((zone) => ({
        type: "Feature" as const,
        properties: { name: zone.name, risk_level: zone.risk_level, kind: zone.kind, score: zone.risk_score },
        geometry: zone.geometry as unknown as GeoJSON.Geometry,
      })),
  };
}

export default function MapView({
  city,
  center,
  zoom,
  radiusM,
  markers,
  onMapClick,
  pickMode = false,
  fitSignal = 0,
  flyTo = null,
  riskZones = [],
  showGeological = false,
  showSecurity = false,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  const markerEntriesRef = useRef<Map<string, { marker: maplibregl.Marker; signature: string }>>(new Map());
  const markerDataRef = useRef(markers);
  const markerClicksRef = useRef<Map<string, () => void>>(new Map());
  const onMapClickRef = useRef(onMapClick);
  const pickModeRef = useRef(pickMode);
  const radiusRef = useRef<{ lat: number; lng: number; radiusM: number | null }>({ lat: center.lat, lng: center.lng, radiusM: radiusM ?? null });
  const centerRef = useRef(center);
  const zoomRef = useRef(zoom);
  const flyRef = useRef(flyTo);
  const lastFlySignalRef = useRef(0);
  const fittedOnceRef = useRef(false);
  const lastFitSignalRef = useRef(fitSignal);
  const riskZonesRef = useRef(riskZones);
  const showGeoRef = useRef(showGeological);
  const showSecRef = useRef(showSecurity);

  // Sincroniza las referencias después de cada render (no durante el render).
  useEffect(() => {
    markerDataRef.current = markers;
    markerClicksRef.current = new Map(markers.filter((item) => item.onClick).map((item) => [item.id, item.onClick as () => void]));
    onMapClickRef.current = onMapClick;
    pickModeRef.current = pickMode;
    centerRef.current = center;
    zoomRef.current = zoom;
    flyRef.current = flyTo;
    riskZonesRef.current = riskZones;
    showGeoRef.current = showGeological;
    showSecRef.current = showSecurity;
  });

  const syncRiskLayers = () => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const geoSource = map.getSource("valora-risk-geo") as maplibregl.GeoJSONSource | undefined;
    const secSource = map.getSource("valora-risk-sec") as maplibregl.GeoJSONSource | undefined;
    if (geoSource) {
      geoSource.setData(showGeoRef.current ? riskFeatureCollection(riskZonesRef.current, "geological") : EMPTY_COLLECTION);
    }
    if (secSource) {
      secSource.setData(showSecRef.current ? riskFeatureCollection(riskZonesRef.current, "security") : EMPTY_COLLECTION);
    }
  };

  const syncRadius = () => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const source = map.getSource("valora-radius") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    const { lat, lng, radiusM: radius } = radiusRef.current;
    source.setData(radius && radius > 0 ? circleFeature(lat, lng, radius) : EMPTY_COLLECTION);
  };

  const fitToContent = () => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const { lat, lng, radiusM: radius } = radiusRef.current;
    const points: [number, number][] = [];
    if (radius && radius > 0) {
      const dLat = radius / 111_320;
      const dLng = radius / (111_320 * Math.cos((lat * Math.PI) / 180));
      points.push([lng - dLng, lat - dLat], [lng + dLng, lat + dLat]);
    } else {
      points.push([lng, lat]);
    }
    markerDataRef.current.forEach((marker) => {
      if (marker.kind !== "subject" && marker.kind !== "origin") points.push([marker.lng, marker.lat]);
    });
    if (points.length === 1) {
      map.flyTo({ center: points[0], zoom: zoomRef.current ?? 12.5, duration: 650, essential: true });
      return;
    }
    const bounds = points.reduce((acc, point) => acc.extend(point), new maplibregl.LngLatBounds(points[0], points[0]));
    map.fitBounds(bounds, { padding: 56, maxZoom: 14.6, duration: 650 });
  };

  const syncMarkers = () => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const entries = markerEntriesRef.current;
    const nextMarkers = markerDataRef.current;
    const nextIds = new Set(nextMarkers.map((marker) => marker.id));
    for (const [id, entry] of Array.from(entries.entries())) {
      if (!nextIds.has(id)) {
        entry.marker.remove();
        entries.delete(id);
      }
    }
    for (const marker of nextMarkers) {
      const signature = markerSignature(marker);
      const existing = entries.get(marker.id);
      if (existing && existing.signature === signature) continue;
      if (existing) existing.marker.remove();
      const element = createMarkerElement(marker);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        markerClicksRef.current.get(marker.id)?.();
      });
      const instance = new maplibregl.Marker({
        element,
        anchor: marker.kind === "subject" ? "bottom" : "center",
      })
        .setLngLat([marker.lng, marker.lat])
        .addTo(map);
      if (marker.selected) element.style.zIndex = "7";
      entries.set(marker.id, { marker: instance, signature });
    }
  };

  const cleanupMarkers = () => {
    markerEntriesRef.current.forEach((entry) => entry.marker.remove());
    markerEntriesRef.current.clear();
  };

  // Inicialización única del mapa
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    // El worker se sirve desde /public para que funcione con Turbopack y en producción.
    maplibregl.setWorkerUrl(WORKER_URL);
    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: [centerRef.current.lng, centerRef.current.lat],
      zoom: zoomRef.current ?? city.default_zoom,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    map.on("load", () => {
      loadedRef.current = true;
      // Capas de riesgo (debajo del círculo de radio)
      if (!map.getSource("valora-risk-geo")) {
        map.addSource("valora-risk-geo", { type: "geojson", data: EMPTY_COLLECTION });
        map.addSource("valora-risk-sec", { type: "geojson", data: EMPTY_COLLECTION });
        const riskColor = ["match", ["get", "risk_level"], "alto", "#dc2626", "medio", "#f59e0b", "bajo", "#10b981", "#64748b"];
        map.addLayer({
          id: "valora-risk-geo-fill",
          type: "fill",
          source: "valora-risk-geo",
          paint: { "fill-color": riskColor, "fill-opacity": 0.22 },
        } as unknown as maplibregl.FillLayerSpecification);
        map.addLayer({
          id: "valora-risk-geo-line",
          type: "line",
          source: "valora-risk-geo",
          paint: { "line-color": riskColor, "line-width": 1.4, "line-opacity": 0.85 },
        } as unknown as maplibregl.LineLayerSpecification);
        map.addLayer({
          id: "valora-risk-sec-fill",
          type: "fill",
          source: "valora-risk-sec",
          paint: { "fill-color": riskColor, "fill-opacity": 0.08 },
        } as unknown as maplibregl.FillLayerSpecification);
        map.addLayer({
          id: "valora-risk-sec-line",
          type: "line",
          source: "valora-risk-sec",
          paint: { "line-color": riskColor, "line-width": 1.1, "line-opacity": 0.5 },
        } as unknown as maplibregl.LineLayerSpecification);
      }
      if (!map.getSource("valora-radius")) {
        map.addSource("valora-radius", { type: "geojson", data: EMPTY_COLLECTION });
        map.addLayer({
          id: "valora-radius-fill",
          type: "fill",
          source: "valora-radius",
          paint: { "fill-color": "#0f766e", "fill-opacity": 0.06 },
        });
        map.addLayer({
          id: "valora-radius-line",
          type: "line",
          source: "valora-radius",
          paint: { "line-color": "#0f766e", "line-width": 1.5, "line-opacity": 0.55, "line-dasharray": [2, 2] },
        });
      }
      syncRiskLayers();
      syncRadius();
      syncMarkers();
      const pendingFly = flyRef.current;
      if (pendingFly && pendingFly.signal !== lastFlySignalRef.current) {
        lastFlySignalRef.current = pendingFly.signal;
        map.flyTo({ center: [pendingFly.lng, pendingFly.lat], zoom: pendingFly.zoom ?? 13, duration: 0 });
      } else if (!fittedOnceRef.current) {
        fittedOnceRef.current = true;
        lastFitSignalRef.current = fitSignal;
        fitToContent();
      }
    });

    map.on("click", (event) => {
      if (pickModeRef.current) onMapClickRef.current?.(event.lngLat.lat, event.lngLat.lng);
    });

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      cleanupMarkers();
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // El mapa se crea una sola vez; los cambios de props se aplican en los efectos siguientes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marcadores
  useEffect(() => {
    syncMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  // Capas de riesgo (polígonos geológicos y de seguridad)
  useEffect(() => {
    syncRiskLayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riskZones, showGeological, showSecurity]);

  // Círculo de radio
  useEffect(() => {
    radiusRef.current = { lat: center.lat, lng: center.lng, radiusM: radiusM ?? null };
    syncRadius();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, radiusM]);

  // Ajustar vista cuando cambia la ciudad o se solicita explícitamente
  useEffect(() => {
    if (fitSignal === lastFitSignalRef.current) return;
    lastFitSignalRef.current = fitSignal;
    if (loadedRef.current) fitToContent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal]);

  // Vuelo a un punto (selección de sector o comparable)
  useEffect(() => {
    if (!flyTo || flyTo.signal === lastFlySignalRef.current) return;
    lastFlySignalRef.current = flyTo.signal;
    if (!loadedRef.current || !mapRef.current) return;
    mapRef.current.flyTo({
      center: [flyTo.lng, flyTo.lat],
      zoom: flyTo.zoom ?? Math.max(mapRef.current.getZoom(), 13.3),
      duration: 750,
      essential: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo]);

  // Cursor en modo selección
  useEffect(() => {
    const container = containerRef.current;
    if (container) container.style.cursor = pickMode ? "crosshair" : "";
  }, [pickMode]);

  return <div ref={containerRef} className={cx("h-full w-full", className)} />;
}
