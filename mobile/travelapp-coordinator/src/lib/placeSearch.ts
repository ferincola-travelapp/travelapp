export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export const DEFAULT_TUCUMAN_COORDS: GeoPoint = {
  latitude: -26.8326,
  longitude: -65.2038,
};

export const URBAN_BIAS_RADIUS_METERS = 25000;

export function normalizeGeoPoint(input?: any): GeoPoint | null {
  if (!input || typeof input !== 'object') return null;
  const lat = typeof input.latitude === 'number' ? input.latitude : input.lat;
  const lng = typeof input.longitude === 'number' ? input.longitude : input.lng;
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    return { latitude: lat, longitude: lng };
  }
  return null;
}

export function pickBiasCoords(...candidates: any[]): GeoPoint {
  for (const candidate of candidates) {
    const normalized = normalizeGeoPoint(candidate);
    if (normalized) return normalized;
  }
  return DEFAULT_TUCUMAN_COORDS;
}

export function computeGeoBounds(center: GeoPoint, radiusKm = 25) {
  const latDelta = Math.max(0.01, radiusKm / 111.32);
  const cosLat = Math.max(0.15, Math.abs(Math.cos((center.latitude * Math.PI) / 180)));
  const lngDelta = Math.max(0.01, radiusKm / (111.32 * cosLat));
  return {
    north: Math.min(90, Number((center.latitude + latDelta).toFixed(6))),
    south: Math.max(-90, Number((center.latitude - latDelta).toFixed(6))),
    east: Math.min(180, Number((center.longitude + lngDelta).toFixed(6))),
    west: Math.max(-180, Number((center.longitude - lngDelta).toFixed(6))),
  };
}

export function buildPlacesAutocompleteUrl(params: {
  input: string;
  apiKey: string;
  biasCoords?: GeoPoint | null;
  radiusMeters?: number;
  countryCode?: string;
  language?: string;
}): string {
  const bias = pickBiasCoords(params.biasCoords);
  const radius = Math.max(1000, params.radiusMeters ?? URBAN_BIAS_RADIUS_METERS);
  const country = params.countryCode ?? 'ar';
  const lang = params.language ?? 'es';
  const latLng = `${bias.latitude},${bias.longitude}`;

  return (
    `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
    `?input=${encodeURIComponent(params.input)}` +
    `&key=${params.apiKey}` +
    `&language=${lang}` +
    `&components=country:${country}` +
    `&location=${encodeURIComponent(latLng)}` +
    `&radius=${radius}` +
    `&origin=${encodeURIComponent(latLng)}`
  );
}

export function buildGeocodeUrl(params: {
  address: string;
  apiKey: string;
  biasCoords?: GeoPoint | null;
  radiusKm?: number;
  language?: string;
}): string {
  const bias = pickBiasCoords(params.biasCoords);
  const bounds = computeGeoBounds(bias, params.radiusKm ?? 30);
  const boundsParam = `${bounds.south},${bounds.west}|${bounds.north},${bounds.east}`;
  const lang = params.language ?? 'es';

  return (
    `https://maps.googleapis.com/maps/api/geocode/json` +
    `?address=${encodeURIComponent(params.address)}` +
    `&region=ar` +
    `&language=${lang}` +
    `&bounds=${encodeURIComponent(boundsParam)}` +
    `&key=${params.apiKey}`
  );
}

export function sortPredictionsByProximity<T extends { distance_meters?: number }>(
  predictions: T[],
  localRadiusMeters = 35000
): T[] {
  if (!Array.isArray(predictions) || predictions.length <= 1) return predictions;

  return predictions
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const da =
        typeof a.item.distance_meters === 'number'
          ? a.item.distance_meters
          : Number.POSITIVE_INFINITY;
      const db =
        typeof b.item.distance_meters === 'number'
          ? b.item.distance_meters
          : Number.POSITIVE_INFINITY;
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

export function formatDistanceMeters(meters?: number): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km)} km`;
}
