export interface CityUI {
  propertyTypes: { value: string; label: string }[];
  defaultType: string;
  areaWord: string;
  defaultArea: number;
  lotDefaultArea: number;
  areaMin: number;
  areaMax: number;
  areaStep: number;
  areaPresets: number[];
  lotAreaPresets: number[];
  defaultRadius: number;
  radiusPresets: number[];
  showStratum: boolean;
}

export const CITY_UI: Record<string, CityUI> = {
  bogota: {
    propertyTypes: [
      { value: "apartamento", label: "Apartamento" },
      { value: "casa", label: "Casa" },
      { value: "apartaestudio", label: "Apartaestudio" },
      { value: "lote", label: "Lote" },
    ],
    defaultType: "apartamento",
    areaWord: "m²",
    defaultArea: 90,
    lotDefaultArea: 280,
    areaMin: 20,
    areaMax: 600,
    areaStep: 1,
    areaPresets: [45, 70, 90, 120, 180],
    lotAreaPresets: [150, 250, 400, 600, 1000],
    defaultRadius: 1200,
    radiusPresets: [500, 800, 1200, 2000, 3000],
    showStratum: true,
  },
  cali: {
    propertyTypes: [
      { value: "apartamento", label: "Apartamento" },
      { value: "casa", label: "Casa" },
      { value: "apartaestudio", label: "Apartaestudio" },
      { value: "lote", label: "Lote" },
    ],
    defaultType: "apartamento",
    areaWord: "m²",
    defaultArea: 85,
    lotDefaultArea: 320,
    areaMin: 20,
    areaMax: 600,
    areaStep: 1,
    areaPresets: [45, 65, 85, 110, 160],
    lotAreaPresets: [150, 250, 400, 600, 1000],
    defaultRadius: 1200,
    radiusPresets: [500, 800, 1200, 2000, 3000],
    showStratum: true,
  },
  funza: {
    propertyTypes: [
      { value: "apartamento", label: "Apartamento" },
      { value: "casa", label: "Casa" },
      { value: "lote", label: "Lote" },
    ],
    defaultType: "casa",
    areaWord: "m²",
    defaultArea: 130,
    lotDefaultArea: 350,
    areaMin: 20,
    areaMax: 800,
    areaStep: 1,
    areaPresets: [70, 100, 130, 180, 260],
    lotAreaPresets: [200, 300, 450, 700, 1200],
    defaultRadius: 1500,
    radiusPresets: [600, 1000, 1500, 2500, 3500],
    showStratum: true,
  },
  indianapolis: {
    propertyTypes: [
      { value: "single_family", label: "Single family (casa)" },
      { value: "condo", label: "Condo" },
      { value: "townhouse", label: "Townhouse" },
      { value: "lote", label: "Lot / terreno" },
    ],
    defaultType: "single_family",
    areaWord: "ft²",
    defaultArea: 1600,
    lotDefaultArea: 9000,
    areaMin: 300,
    areaMax: 8000,
    areaStep: 25,
    areaPresets: [900, 1300, 1700, 2400, 3200],
    lotAreaPresets: [5000, 7500, 10000, 15000, 25000],
    defaultRadius: 2000,
    radiusPresets: [800, 1200, 2000, 3200, 5000],
    showStratum: false,
  },
};

export function cityUI(code: string): CityUI {
  return CITY_UI[code] ?? CITY_UI.bogota;
}

export function areaPresetsForType(ui: CityUI, propertyType: string): number[] {
  return propertyType === "lote" ? ui.lotAreaPresets : ui.areaPresets;
}

export function defaultAreaForType(ui: CityUI, propertyType: string): number {
  return propertyType === "lote" ? ui.lotDefaultArea : ui.defaultArea;
}

export const CONDITION_OPTIONS = [
  { value: "excelente", label: "Excelente" },
  { value: "bueno", label: "Bueno" },
  { value: "regular", label: "Regular" },
  { value: "malo", label: "Malo / para remodelar" },
];

export const PAINT_OPTIONS = [
  { value: "recien_pintada", label: "Recién pintada" },
  { value: "buena", label: "Buena" },
  { value: "requiere_pintura", label: "Requiere pintura" },
];

export const BATHROOM_OPTIONS = [
  { value: "remodelados", label: "Remodelados" },
  { value: "buenos", label: "Buenos" },
  { value: "regulares", label: "Regulares" },
];

export const HORIZON_OPTIONS = [
  { value: "1", label: "1 año" },
  { value: "3", label: "3 años" },
  { value: "5", label: "5 años" },
];
