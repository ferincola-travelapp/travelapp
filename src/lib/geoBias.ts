export interface GeoCoords {
  lat: number;
  lng: number;
}

// San Miguel de Tucumán (Plaza Independencia) como centro de respaldo operativo
export const DEFAULT_REFERENCE_COORDS: GeoCoords = {
  lat: -26.8304,
  lng: -65.2039,
};

export const DEFAULT_BIAS_RADIUS_METERS = 25000;
export const GOOGLE_MAPS_LOADER_ID = "google-map-script";
export const GOOGLE_MAPS_LIBRARIES: ("places")[] = ["places"];

const DEVICE_GEO_CACHE_KEY = "travelapp_device_geo_v1";
const DEFAULT_GEO_MAX_AGE_MS = 5 * 60 * 1000;

let memoryCachedCoords: { coords: GeoCoords; timestamp: number } | null = null;
let inFlightGeoPromise: Promise<GeoCoords | null> | null = null;

export function isValidGeoCoords(coords?: GeoCoords | null): coords is GeoCoords {
  return Boolean(
    coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng) &&
      Math.abs(coords.lat) <= 90 &&
      Math.abs(coords.lng) <= 180
  );
}

/**
 * Convierte un centro y radio (en metros) a un rectángulo LatLngBoundsLiteral
 * para sesgar resultados de Places / Geocoder sin restringir rígidamente.
 */
export function coordsToBounds(
  center: GeoCoords,
  radiusMeters = DEFAULT_BIAS_RADIUS_METERS
): { north: number; south: number; east: number; west: number } {
  const safeRadius = Math.max(1000, radiusMeters);
  const latDelta = safeRadius / 111320;
  const cosLat = Math.max(0.15, Math.abs(Math.cos((center.lat * Math.PI) / 180)));
  const lngDelta = safeRadius / (111320 * cosLat);

  return {
    north: Math.min(90, Number((center.lat + latDelta).toFixed(6))),
    south: Math.max(-90, Number((center.lat - latDelta).toFixed(6))),
    east: Math.min(180, Number((center.lng + lngDelta).toFixed(6))),
    west: Math.max(-180, Number((center.lng - lngDelta).toFixed(6))),
  };
}

/**
 * Distancia aproximada en kilómetros (fórmula Haversine).
 */
export function calculateDistanceKm(a: GeoCoords, b: GeoCoords): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return R * (2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function formatDistanceMeters(meters?: number): string {
  if (typeof meters !== "number" || !Number.isFinite(meters) || meters < 0) return "";
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  if (km < 10) return `${km.toFixed(1).replace(".", ",")} km`;
  return `${Math.round(km)} km`;
}

function readCachedCoords(maxAgeMs: number): GeoCoords | null {
  const now = Date.now();
  if (memoryCachedCoords && now - memoryCachedCoords.timestamp <= maxAgeMs) {
    return memoryCachedCoords.coords;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DEVICE_GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: number; lng?: number; timestamp?: number };
    if (
      typeof parsed?.lat === "number" &&
      typeof parsed?.lng === "number" &&
      typeof parsed?.timestamp === "number" &&
      now - parsed.timestamp <= maxAgeMs
    ) {
      const coords = { lat: parsed.lat, lng: parsed.lng };
      if (isValidGeoCoords(coords)) {
        memoryCachedCoords = { coords, timestamp: parsed.timestamp };
        return coords;
      }
    }
  } catch {
    // sessionStorage puede no estar disponible en contextos restringidos
  }
  return null;
}

function writeCachedCoords(coords: GeoCoords): void {
  const timestamp = Date.now();
  memoryCachedCoords = { coords, timestamp };
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      DEVICE_GEO_CACHE_KEY,
      JSON.stringify({ lat: coords.lat, lng: coords.lng, timestamp })
    );
  } catch {
    // Silencioso si sessionStorage está bloqueado
  }
}

/**
 * Obtiene la ubicación aproximada del dispositivo/navegador con caché en sesión
 * y deduplicación de llamadas concurrentes (evita pedir GPS dos veces por Origen y Destino).
 */
export function getDeviceGeoLocation(options?: {
  maxAgeMs?: number;
  timeoutMs?: number;
}): Promise<GeoCoords | null> {
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_GEO_MAX_AGE_MS;
  const timeoutMs = options?.timeoutMs ?? 7000;

  const cached = readCachedCoords(maxAgeMs);
  if (cached) return Promise.resolve(cached);

  if (typeof window === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve(null);
  }

  if (inFlightGeoPromise) return inFlightGeoPromise;

  inFlightGeoPromise = new Promise<GeoCoords | null>((resolve) => {
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (isValidGeoCoords(coords)) {
            writeCachedCoords(coords);
            resolve(coords);
          } else {
            resolve(null);
          }
        },
        () => {
          resolve(null);
        },
        {
          enableHighAccuracy: false,
          timeout: timeoutMs,
          maximumAge: 180000,
        }
      );
    } catch {
      resolve(null);
    }
  }).finally(() => {
    inFlightGeoPromise = null;
  });

  return inFlightGeoPromise;
}

/**
 * Ordena predicciones de autocompletado priorizando las más cercanas al punto de referencia
 * (cuando Google devuelve `distance_meters` gracias al parámetro `origin`).
 */
export function sortGooglePredictionsByProximity<
  T extends { distance_meters?: number }
>(predictions: T[], localRadiusMeters = 35000): T[] {
  if (!Array.isArray(predictions) || predictions.length <= 1) return predictions;

  return predictions
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const da = typeof a.item.distance_meters === "number" ? a.item.distance_meters : Number.POSITIVE_INFINITY;
      const db = typeof b.item.distance_meters === "number" ? b.item.distance_meters : Number.POSITIVE_INFINITY;
      const aLocal = da <= localRadiusMeters;
      const bLocal = db <= localRadiusMeters;

      if (aLocal !== bLocal) return aLocal ? -1 : 1;
      if (aLocal && bLocal) {
        if (da !== db) return da - db;
        return a.idx - b.idx;
      }
      if (Number.isFinite(da) && Number.isFinite(db) && da !== db) {
        return da - db;
      }
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Arma una consulta legible para geocodificar una sucursal (Branch) a partir de sus campos reales.
 */
export function buildBranchReferenceAddress(branch?: {
  name?: string;
  address?: string;
  location?: string;
  city?: string;
  province?: string;
} | null): string {
  if (!branch) return "";
  const parts = [
    branch.address?.trim(),
    branch.location?.trim(),
    branch.city?.trim(),
    branch.province?.trim(),
  ].filter((p): p is string => Boolean(p && p.length > 0));

  const uniqueParts: string[] = [];
  for (const part of parts) {
    if (!uniqueParts.some((u) => u.toLowerCase().includes(part.toLowerCase()))) {
      uniqueParts.push(part);
    }
  }

  if (uniqueParts.length > 0) {
    const joined = uniqueParts.join(", ");
    return joined.toLowerCase().includes("argentina") ? joined : `${joined}, Argentina`;
  }

  const name = branch.name?.trim() || "";
  if (!name) return "";
  return name.toLowerCase().includes("argentina") ? name : `${name}, Argentina`;
}
