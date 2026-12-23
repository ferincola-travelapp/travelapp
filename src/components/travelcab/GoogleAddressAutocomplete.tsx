"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, CheckCircle2, Navigation, LocateFixed, Loader2 } from "lucide-react";
import {
  calculateDistanceKm,
  coordsToBounds,
  DEFAULT_BIAS_RADIUS_METERS,
  DEFAULT_REFERENCE_COORDS,
  formatDistanceMeters,
  GeoCoords,
  getDeviceGeoLocation,
  isValidGeoCoords,
  sortGooglePredictionsByProximity,
} from "@/lib/geoBias";

export interface PlaceSuggestion {
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  keywords: string[];
}

// Base geocodificada de puntos clave, hoteles, avenidas y arterias de Tucumán / NOA (respaldo local)
export const TUCUMAN_PLACES_GAZETTEER: PlaceSuggestion[] = [
  {
    label: "Plaza Independencia (Centro, San Miguel de Tucumán)",
    subtitle: "24 de Septiembre 400 · Microcentro",
    lat: -26.8304,
    lng: -65.2039,
    keywords: ["plaza independencia", "centro", "microcentro", "casa historica", "24 de septiembre"],
  },
  {
    label: "Aeropuerto Internacional Teniente Benjamín Matienzo (TUC)",
    subtitle: "Cevil Pozo · Delfín Gallo, Tucumán",
    lat: -26.8409,
    lng: -65.1049,
    keywords: ["aeropuerto", "matienzo", "tuc", "vuelo", "cevil pozo"],
  },
  {
    label: "Terminal de Ómnibus de San Miguel de Tucumán",
    subtitle: "Av. Brígido Terán 250 · San Miguel de Tucumán",
    lat: -26.8358,
    lng: -65.1945,
    keywords: ["terminal", "omnibus", "colectivos", "brigido teran", "teran"],
  },
  {
    label: "Hotel Sheraton Tucumán",
    subtitle: "Av. Soldati 440 · Parque 9 de Julio",
    lat: -26.8282,
    lng: -65.1932,
    keywords: ["sheraton", "soldati 440", "soldati", "parque 9 de julio"],
  },
  {
    label: "Hotel Catalinas Park",
    subtitle: "Av. Soldati 380 · San Miguel de Tucumán",
    lat: -26.8271,
    lng: -65.1935,
    keywords: ["catalinas", "soldati 380", "parque"],
  },
  {
    label: "Hotel Hilton Garden Inn Tucumán",
    subtitle: "Miguel Lillo 365 · Abasto, San Miguel de Tucumán",
    lat: -26.8318,
    lng: -65.2206,
    keywords: ["hilton", "miguel lillo", "abasto", "central tucumano"],
  },
  {
    label: "Barrio Norte · Plaza Urquiza",
    subtitle: "25 de Mayo y Muñecas · San Miguel de Tucumán",
    lat: -26.8195,
    lng: -65.2035,
    keywords: ["plaza urquiza", "barrio norte", "25 de mayo", "munecas", "muñecas", "santa fe"],
  },
  {
    label: "Yerba Buena · Shopping Solar del Cerro",
    subtitle: "Av. Aconquija 1300 · Yerba Buena",
    lat: -26.8135,
    lng: -65.2842,
    keywords: ["yerba buena", "aconquija", "solar del cerro", "shopping", "peron"],
  },
  {
    label: "Av. Mate de Luna 2000 (Parque Avellaneda)",
    subtitle: "Corredor Oeste · San Miguel de Tucumán",
    lat: -26.8258,
    lng: -65.2248,
    keywords: ["mate de luna", "parque avellaneda", "monumento al bicentenario"],
  },
  {
    label: "Cerro San Javier · Cristo Bendicente",
    subtitle: "Ruta Provincial 340 · San Javier",
    lat: -26.7945,
    lng: -65.3585,
    keywords: ["san javier", "cristo", "cerro", "loma bola"],
  },
  {
    label: "Dique Celestino Gelsi (El Cadillal)",
    subtitle: "Ruta Nacional 9 · El Cadillal, Tucumán",
    lat: -26.6258,
    lng: -65.1912,
    keywords: ["cadillal", "dique", "aerosillas"],
  },
  {
    label: "Tafí Viejo · Hostería Atahualpa Yupanqui",
    subtitle: "Paysandú 2400 · Tafí Viejo",
    lat: -26.7314,
    lng: -65.2652,
    keywords: ["tafi viejo", "atahualpa", "alem"],
  },
  {
    label: "Tafí del Valle · Centro",
    subtitle: "Av. Presidente Perón · Ruta 307",
    lat: -26.8528,
    lng: -65.7097,
    keywords: ["tafi del valle", "valles calchaquies", "mollar"],
  },
];

// Resuelve de inmediato cualquier dirección de texto a coordenadas válidas en Tucumán / NOA (respaldo)
export function resolveTucumanAddressCoords(addressText: string): { lat: number; lng: number } {
  const clean = (addressText || "").toLowerCase().trim();
  if (!clean) {
    return { lat: -26.8304, lng: -65.2039 };
  }

  // 1. Buscar coincidencia directa en el nomenclador local
  for (const place of TUCUMAN_PLACES_GAZETTEER) {
    if (
      clean.includes(place.label.toLowerCase()) ||
      place.keywords.some((kw) => clean.includes(kw))
    ) {
      const numMatch = clean.match(/\b(\d{2,4})\b/);
      if (numMatch) {
        const streetNum = parseInt(numMatch[1], 10);
        const offset = ((streetNum % 2500) - 800) * 0.000012;
        return {
          lat: Number((place.lat + offset * 0.35).toFixed(5)),
          lng: Number((place.lng - offset).toFixed(5)),
        };
      }
      return { lat: place.lat, lng: place.lng };
    }
  }

  // 2. Calles céntricas frecuentes de San Miguel de Tucumán
  const streetOffsets: Record<string, { lat: number; lng: number }> = {
    "san martin": { lat: -26.8295, lng: -65.2055 },
    "san martín": { lat: -26.8295, lng: -65.2055 },
    "congreso": { lat: -26.8325, lng: -65.2035 },
    "laprida": { lat: -26.8285, lng: -65.2028 },
    "crisostomo": { lat: -26.8318, lng: -65.2068 },
    "crisóstomo": { lat: -26.8318, lng: -65.2068 },
    "san lorenzo": { lat: -26.8332, lng: -65.2075 },
    "las piedras": { lat: -26.8345, lng: -65.2082 },
    "chacabuco": { lat: -26.8338, lng: -65.2112 },
    "ayacucho": { lat: -26.8342, lng: -65.2095 },
    "junin": { lat: -26.8265, lng: -65.2085 },
    "junín": { lat: -26.8265, lng: -65.2085 },
    "maipu": { lat: -26.8252, lng: -65.2098 },
    "maipú": { lat: -26.8252, lng: -65.2098 },
    "salta": { lat: -26.8245, lng: -65.2115 },
    "sarmiento": { lat: -26.8182, lng: -65.2088 },
    "belgrano": { lat: -26.8165, lng: -65.2145 },
    "roca": { lat: -26.8412, lng: -65.2085 },
    "independencia": { lat: -26.8385, lng: -65.2125 },
  };

  for (const [street, baseCoord] of Object.entries(streetOffsets)) {
    if (clean.includes(street)) {
      const numMatch = clean.match(/\b(\d{2,4})\b/);
      const streetNum = numMatch ? parseInt(numMatch[1], 10) : 500;
      const delta = (streetNum - 500) * 0.000014;
      return {
        lat: Number((baseCoord.lat - delta * 0.4).toFixed(5)),
        lng: Number((baseCoord.lng - delta).toFixed(5)),
      };
    }
  }

  // 3. Hash determinístico sobre el radio urbano de San Miguel de Tucumán
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 10000;
  }
  const latDelta = ((hash % 100) - 50) * 0.00055;
  const lngDelta = ((Math.floor(hash / 100) % 100) - 50) * 0.00075;

  return {
    lat: Number((-26.8265 + latDelta).toFixed(5)),
    lng: Number((-65.2125 + lngDelta).toFixed(5)),
  };
}

interface UnifiedPredictionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  description: string;
  distanceMeters?: number;
  source: "google" | "local";
  placeId?: string;
  lat?: number;
  lng?: number;
}

interface GoogleAddressAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  onSelect: (address: string, coords: { lat: number; lng: number }) => void;
  placeholder?: string;
  className?: string;
  error?: boolean;
  /** Coordenadas de sesgo explícitas. Si se omite (`undefined`), el componente solicita el GPS del dispositivo automáticamente. */
  biasCoords?: GeoCoords | null;
  /** Radio de priorización en metros (por defecto 25 km, sin restringir búsquedas fuera del radio). */
  biasRadiusMeters?: number;
  /** Etiqueta informativa mostrada en el encabezado del listado desplegable. */
  biasLabel?: string;
}

export const GoogleAddressAutocomplete: React.FC<GoogleAddressAutocompleteProps> = ({
  value,
  onChange,
  onSelect,
  placeholder = "Buscar dirección o lugar...",
  className = "",
  error = false,
  biasCoords,
  biasRadiusMeters = DEFAULT_BIAS_RADIUS_METERS,
  biasLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const placesAttrDivRef = useRef<HTMLDivElement>(null);
  const autocompleteServiceRef = useRef<google.maps.places.AutocompleteService | null>(null);
  const placesServiceRef = useRef<google.maps.places.PlacesService | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const onSelectRef = useRef(onSelect);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const selectedExactRef = useRef<{ text: string; coords: GeoCoords } | null>(null);

  const [showDropdown, setShowDropdown] = useState(false);
  const [googlePredictions, setGooglePredictions] = useState<UnifiedPredictionItem[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [selfDeviceCoords, setSelfDeviceCoords] = useState<GeoCoords | null>(null);
  const [selfDeviceTried, setSelfDeviceTried] = useState(false);
  const [googlePlacesReady, setGooglePlacesReady] = useState(false);

  const usesSelfGeolocation = biasCoords === undefined;
  const hasResolvedCoords = Boolean(value && value.trim().length >= 3);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (
      selectedExactRef.current &&
      value.trim().toLowerCase() !== selectedExactRef.current.text.trim().toLowerCase()
    ) {
      selectedExactRef.current = null;
    }
  }, [value]);

  // Si el padre no pasa biasCoords explícito, obtener ubicación real del dispositivo automáticamente
  useEffect(() => {
    if (!usesSelfGeolocation) return;
    let mounted = true;
    getDeviceGeoLocation().then((coords) => {
      if (!mounted) return;
      if (coords) setSelfDeviceCoords(coords);
      setSelfDeviceTried(true);
    });
    return () => {
      mounted = false;
    };
  }, [usesSelfGeolocation]);

  const activeBiasCoords = useMemo<GeoCoords>(() => {
    if (isValidGeoCoords(biasCoords)) return biasCoords;
    if (usesSelfGeolocation && isValidGeoCoords(selfDeviceCoords)) return selfDeviceCoords;
    return DEFAULT_REFERENCE_COORDS;
  }, [biasCoords, usesSelfGeolocation, selfDeviceCoords]);

  const effectiveBiasLabel = useMemo(() => {
    if (biasLabel) return biasLabel;
    if (usesSelfGeolocation) {
      if (isValidGeoCoords(selfDeviceCoords)) return "Mi ubicación";
      if (selfDeviceTried) return "San Miguel de Tucumán (respaldo)";
      return "Detectando ubicación...";
    }
    return isValidGeoCoords(biasCoords) ? "Referencia activa" : "San Miguel de Tucumán (respaldo)";
  }, [biasLabel, usesSelfGeolocation, selfDeviceCoords, selfDeviceTried, biasCoords]);

  const ensureGoogleServices = (): boolean => {
    if (typeof window === "undefined" || !window.google?.maps?.places?.AutocompleteService) {
      return false;
    }
    if (!autocompleteServiceRef.current) {
      autocompleteServiceRef.current = new window.google.maps.places.AutocompleteService();
    }
    if (!placesServiceRef.current && placesAttrDivRef.current && window.google.maps.places.PlacesService) {
      placesServiceRef.current = new window.google.maps.places.PlacesService(placesAttrDivRef.current);
    }
    if (!sessionTokenRef.current && window.google.maps.places.AutocompleteSessionToken) {
      sessionTokenRef.current = new window.google.maps.places.AutocompleteSessionToken();
    }
    return true;
  };

  // Esperar dinámicamente a que el SDK de Google Maps termine de cargar (sin limitarse a 1 segundo)
  useEffect(() => {
    let mounted = true;
    if (ensureGoogleServices()) {
      const readyTimer = setTimeout(() => {
        if (mounted) setGooglePlacesReady(true);
      }, 0);
      return () => {
        mounted = false;
        clearTimeout(readyTimer);
      };
    }

    let attempts = 0;
    const maxAttempts = 40; // ~20s
    const interval = setInterval(() => {
      attempts += 1;
      if (ensureGoogleServices()) {
        if (mounted) setGooglePlacesReady(true);
        clearInterval(interval);
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
      }
    }, 500);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, []);

  const fetchGooglePredictions = (rawText: string) => {
    const trimmed = rawText.trim();
    if (fetchTimerRef.current) {
      clearTimeout(fetchTimerRef.current);
    }

    if (trimmed.length < 3) {
      requestSeqRef.current += 1;
      setGooglePredictions([]);
      setIsLoadingSuggestions(false);
      return;
    }

    if (!ensureGoogleServices() || !autocompleteServiceRef.current) {
      setGooglePredictions([]);
      setIsLoadingSuggestions(false);
      return;
    }

    const reqId = ++requestSeqRef.current;
    setIsLoadingSuggestions(true);

    fetchTimerRef.current = setTimeout(() => {
      const service = autocompleteServiceRef.current;
      if (!service) {
        if (reqId === requestSeqRef.current) setIsLoadingSuggestions(false);
        return;
      }

      if (!sessionTokenRef.current && window.google?.maps?.places?.AutocompleteSessionToken) {
        sessionTokenRef.current = new window.google.maps.places.AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompletionRequest = {
        input: trimmed,
        componentRestrictions: { country: "ar" },
        language: "es",
        region: "ar",
        locationBias: {
          center: { lat: activeBiasCoords.lat, lng: activeBiasCoords.lng },
          radius: biasRadiusMeters,
        },
        origin: { lat: activeBiasCoords.lat, lng: activeBiasCoords.lng },
        ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
      };

      service.getPlacePredictions(request, (predictions, status) => {
        if (reqId !== requestSeqRef.current) return;
        setIsLoadingSuggestions(false);

        if (
          status === window.google.maps.places.PlacesServiceStatus.OK &&
          Array.isArray(predictions) &&
          predictions.length > 0
        ) {
          const sorted = sortGooglePredictionsByProximity(predictions, 35000);
          const mapped: UnifiedPredictionItem[] = sorted.slice(0, 7).map((p) => ({
            id: p.place_id,
            placeId: p.place_id,
            source: "google",
            description: p.description,
            mainText: p.structured_formatting?.main_text || p.description,
            secondaryText: p.structured_formatting?.secondary_text || "",
            distanceMeters: typeof p.distance_meters === "number" ? p.distance_meters : undefined,
          }));
          setGooglePredictions(mapped);
        } else {
          setGooglePredictions([]);
        }
      });
    }, 260);
  };

  // Re-consultar si el dropdown está abierto y cambió la ubicación de referencia o terminó de cargar Google Maps
  useEffect(() => {
    if (!showDropdown || value.trim().length < 3 || !googlePlacesReady) return;
    const trimmed = value.trim();
    const timer = setTimeout(() => {
      if (!ensureGoogleServices() || !autocompleteServiceRef.current) return;
      const reqId = ++requestSeqRef.current;
      if (!sessionTokenRef.current && window.google?.maps?.places?.AutocompleteSessionToken) {
        sessionTokenRef.current = new window.google.maps.places.AutocompleteSessionToken();
      }
      const request: google.maps.places.AutocompletionRequest = {
        input: trimmed,
        componentRestrictions: { country: "ar" },
        language: "es",
        region: "ar",
        locationBias: {
          center: { lat: activeBiasCoords.lat, lng: activeBiasCoords.lng },
          radius: biasRadiusMeters,
        },
        origin: { lat: activeBiasCoords.lat, lng: activeBiasCoords.lng },
        ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
      };
      autocompleteServiceRef.current.getPlacePredictions(request, (predictions, status) => {
        if (reqId !== requestSeqRef.current) return;
        setIsLoadingSuggestions(false);
        if (
          status === window.google.maps.places.PlacesServiceStatus.OK &&
          Array.isArray(predictions) &&
          predictions.length > 0
        ) {
          const sorted = sortGooglePredictionsByProximity(predictions, 35000);
          setGooglePredictions(
            sorted.slice(0, 7).map((p) => ({
              id: p.place_id,
              placeId: p.place_id,
              source: "google",
              description: p.description,
              mainText: p.structured_formatting?.main_text || p.description,
              secondaryText: p.structured_formatting?.secondary_text || "",
              distanceMeters: typeof p.distance_meters === "number" ? p.distance_meters : undefined,
            }))
          );
        } else {
          setGooglePredictions([]);
        }
      });
    }, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBiasCoords.lat, activeBiasCoords.lng, biasRadiusMeters, googlePlacesReady]);

  // Resolver dirección libre mediante Google Geocoder (con sesgo en `bounds` del dispositivo) o Nomenclador Local
  const resolveAndEmitAddress = (rawText: string, forceGeocode = false) => {
    const trimmed = rawText.trim();
    if (trimmed.length < 3) return;

    // Si ya se seleccionó una sugerencia exacta de Google para este texto, no pisar sus coordenadas
    if (
      !forceGeocode &&
      selectedExactRef.current &&
      selectedExactRef.current.text.trim().toLowerCase() === trimmed.toLowerCase()
    ) {
      return;
    }

    const emitFallback = () => {
      const immediateCoords = resolveTucumanAddressCoords(trimmed);
      onSelectRef.current(trimmed, immediateCoords);
    };

    const isExactPreset = TUCUMAN_PLACES_GAZETTEER.some(
      (p) => p.label.toLowerCase() === trimmed.toLowerCase()
    );

    if (isExactPreset) {
      const exact = TUCUMAN_PLACES_GAZETTEER.find(
        (p) => p.label.toLowerCase() === trimmed.toLowerCase()
      )!;
      selectedExactRef.current = { text: trimmed, coords: { lat: exact.lat, lng: exact.lng } };
      onSelectRef.current(trimmed, { lat: exact.lat, lng: exact.lng });
      return;
    }

    const isNearTucuman =
      calculateDistanceKm(activeBiasCoords, DEFAULT_REFERENCE_COORDS) <= 45;

    if (isNearTucuman) {
      emitFallback();
    }

    if (typeof window !== "undefined" && window.google?.maps?.Geocoder) {
      try {
        const geocoder = new window.google.maps.Geocoder();
        const biasBounds = coordsToBounds(activeBiasCoords, biasRadiusMeters);

        geocoder.geocode(
          {
            address: trimmed,
            region: "AR",
            bounds: biasBounds,
          },
          (results, status) => {
            if (status === "OK" && results && results[0]?.geometry?.location) {
              const lat = results[0].geometry.location.lat();
              const lng = results[0].geometry.location.lng();
              selectedExactRef.current = { text: trimmed, coords: { lat, lng } };
              onSelectRef.current(trimmed, { lat, lng });
            } else if (!isNearTucuman) {
              emitFallback();
            }
          }
        );
      } catch {
        if (!isNearTucuman) emitFallback();
      }
    } else if (!isNearTucuman) {
      emitFallback();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    selectedExactRef.current = null;
    onChange(nextVal);
    setShowDropdown(true);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    fetchGooglePredictions(nextVal);

    if (nextVal.trim().length >= 3) {
      debounceTimerRef.current = setTimeout(() => {
        resolveAndEmitAddress(nextVal);
      }, 600);
    }
  };

  const handleSelectItem = (item: UnifiedPredictionItem) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    requestSeqRef.current += 1;

    setShowDropdown(false);
    setIsLoadingSuggestions(false);
    onChange(item.description);

    if (item.source === "local" && typeof item.lat === "number" && typeof item.lng === "number") {
      const coords = { lat: item.lat, lng: item.lng };
      selectedExactRef.current = { text: item.description, coords };
      onSelectRef.current(item.description, coords);
      return;
    }

    if (item.source === "google" && item.placeId) {
      ensureGoogleServices();
      const service = placesServiceRef.current;

      if (service) {
        const currentToken = sessionTokenRef.current;
        service.getDetails(
          {
            placeId: item.placeId,
            fields: ["geometry", "formatted_address", "name"],
            ...(currentToken ? { sessionToken: currentToken } : {}),
          },
          (place, status) => {
            sessionTokenRef.current = null; // Reinicia sesión para la próxima búsqueda
            if (
              status === window.google.maps.places.PlacesServiceStatus.OK &&
              place?.geometry?.location
            ) {
              const coords = {
                lat: place.geometry.location.lat(),
                lng: place.geometry.location.lng(),
              };
              const finalAddr = place.formatted_address || item.description || place.name || "";
              selectedExactRef.current = { text: finalAddr, coords };
              onChange(finalAddr);
              onSelectRef.current(finalAddr, coords);
            } else {
              resolveAndEmitAddress(item.description, true);
            }
          }
        );
        return;
      }

      resolveAndEmitAddress(item.description, true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
      if (googlePredictions.length > 0 && value.trim().length >= 3) {
        handleSelectItem(googlePredictions[0]);
      } else {
        resolveAndEmitAddress(value);
        setShowDropdown(false);
      }
    } else if (e.key === "Escape") {
      setShowDropdown(false);
    }
  };

  // Sugerencias locales filtradas y ordenadas por cercanía al punto de referencia
  const isNearTucuman = useMemo(
    () => calculateDistanceKm(activeBiasCoords, DEFAULT_REFERENCE_COORDS) <= 60,
    [activeBiasCoords]
  );

  const localSuggestions = useMemo<UnifiedPredictionItem[]>(() => {
    const q = (value || "").toLowerCase().trim();
    const filtered = TUCUMAN_PLACES_GAZETTEER.filter((item) => {
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q) || q.includes(k))
      );
    });

    return filtered
      .map((item) => {
        const distKm = calculateDistanceKm(activeBiasCoords, { lat: item.lat, lng: item.lng });
        return {
          id: `local-${item.label}`,
          source: "local" as const,
          mainText: item.label,
          secondaryText: item.subtitle,
          description: item.label,
          lat: item.lat,
          lng: item.lng,
          distanceMeters: Math.round(distKm * 1000),
        };
      })
      .sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity))
      .slice(0, 6);
  }, [value, activeBiasCoords]);

  const showGoogleResults = googlePredictions.length > 0 && value.trim().length >= 3;
  const visibleLocalFallback =
    !showGoogleResults && (value.trim().length < 3 || isNearTucuman) ? localSuggestions : [];

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Contenedor oculto requerido por google.maps.places.PlacesService */}
      <div ref={placesAttrDivRef} className="hidden" aria-hidden="true" />

      <div className="relative flex items-center">
        <MapPin className="h-4 w-4 text-vial-orange absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            setShowDropdown(true);
            if (value.trim().length >= 3 && googlePredictions.length === 0) {
              fetchGooglePredictions(value);
            }
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (value.trim().length >= 3 && !selectedExactRef.current) {
              resolveAndEmitAddress(value);
            }
          }}
          className={`w-full pl-9 pr-8 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border bg-white text-tech-blue focus:outline-none transition-all duration-200 ${
            error
              ? "border-red-500 focus:ring-2 focus:ring-red-200"
              : "border-slate-200 focus:border-vial-orange focus:ring-2 focus:ring-vial-orange/15"
          } ${className}`}
        />
        {isLoadingSuggestions ? (
          <Loader2 className="h-4 w-4 text-vial-orange animate-spin absolute right-2.5" />
        ) : (
          hasResolvedCoords &&
          value.trim().length >= 3 && (
            <span
              title="Coordenadas ubicadas en el mapa"
              className="absolute right-2.5 text-emerald-600 flex items-center"
            >
              <CheckCircle2 className="h-4 w-4" />
            </span>
          )
        )}
      </div>

      {/* Dropdown unificado (Google Places priorizado por cercanía + respaldo local) */}
      {showDropdown && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-64 overflow-y-auto">
          <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
            <span className="flex items-center gap-1 truncate">
              <LocateFixed className="h-3 w-3 text-vial-orange shrink-0" />
              <span className="truncate">Priorizando: {effectiveBiasLabel}</span>
            </span>
            {showGoogleResults && (
              <span className="uppercase tracking-wider text-[9px] text-slate-400 shrink-0">
                Google Maps
              </span>
            )}
          </div>

          {value.trim().length >= 3 && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                resolveAndEmitAddress(value, true);
                setShowDropdown(false);
              }}
              className="w-full px-3.5 py-2.5 text-left bg-orange-50/70 hover:bg-orange-100/70 border-b border-slate-100 flex items-center justify-between gap-2 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Navigation className="h-3.5 w-3.5 text-vial-orange shrink-0" />
                <span className="text-xs font-black text-tech-blue truncate">
                  Usar dirección: &ldquo;{value.trim()}&rdquo;
                </span>
              </div>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-vial-orange text-gray-950 shrink-0">
                Usar
              </span>
            </button>
          )}

          {showGoogleResults &&
            googlePredictions.map((item) => {
              const distText = formatDistanceMeters(item.distanceMeters);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectItem(item);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start justify-between gap-2 border-b border-slate-100 last:border-b-0 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <MapPin className="h-3.5 w-3.5 text-vial-orange mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{item.mainText}</p>
                      {item.secondaryText && (
                        <p className="text-[10px] text-slate-500 truncate">{item.secondaryText}</p>
                      )}
                    </div>
                  </div>
                  {distText && (
                    <span className="text-[10px] font-bold text-slate-400 shrink-0 mt-0.5">
                      {distText}
                    </span>
                  )}
                </button>
              );
            })}

          {visibleLocalFallback.length > 0 && (
            <>
              <div className="px-3 py-1 bg-slate-50/70 text-[10px] font-black uppercase tracking-wider text-slate-400">
                Puntos Frecuentes &amp; Hoteles (Tucumán / NOA)
              </div>
              {visibleLocalFallback.map((item) => {
                const distText =
                  isNearTucuman && typeof item.distanceMeters === "number"
                    ? formatDistanceMeters(item.distanceMeters)
                    : "";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectItem(item);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start justify-between gap-2 border-b border-slate-100 last:border-b-0 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{item.mainText}</p>
                        <p className="text-[10px] text-slate-500 truncate">{item.secondaryText}</p>
                      </div>
                    </div>
                    {distText && (
                      <span className="text-[10px] font-bold text-slate-400 shrink-0 mt-0.5">
                        {distText}
                      </span>
                    )}
                  </button>
                );
              })}
            </>
          )}

          {!isLoadingSuggestions &&
            !showGoogleResults &&
            visibleLocalFallback.length === 0 &&
            value.trim().length >= 3 && (
              <div className="px-3.5 py-2.5 text-[11px] text-slate-500">
                No se encontraron sugerencias. Podés presionar &ldquo;Usar&rdquo; o Enter para geocodificar la dirección.
              </div>
            )}
        </div>
      )}
    </div>
  );
};
