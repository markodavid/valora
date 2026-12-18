// MapLibre GL v6 resuelve su worker con `import.meta.url`; los bundlers lo reescriben y el
// worker deja de encontrarse. Copiamos el worker a /public para servirlo con una URL estable.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
const destination = join(root, "public", "maplibre", "maplibre-gl-worker.mjs");

mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
console.log("MapLibre worker copiado a public/maplibre/maplibre-gl-worker.mjs");
