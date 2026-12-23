"use client";

import { useEffect, useState } from "react";
import { GeoCoords, getDeviceGeoLocation } from "@/lib/geoBias";

export type DeviceGeoStatus = "loading" | "ready" | "unavailable";

export function useDeviceGeoLocation(enabled = true): {
  coords: GeoCoords | null;
  status: DeviceGeoStatus;
} {
  const [result, setResult] = useState<{ coords: GeoCoords | null; settled: boolean }>({
    coords: null,
    settled: false,
  });

  useEffect(() => {
    if (!enabled) return;

    let mounted = true;
    getDeviceGeoLocation().then((resolved) => {
      if (!mounted) return;
      setResult({ coords: resolved, settled: true });
    });

    return () => {
      mounted = false;
    };
  }, [enabled]);

  if (!enabled) {
    return { coords: null, status: "unavailable" };
  }
  if (result.coords) {
    return { coords: result.coords, status: "ready" };
  }
  return { coords: null, status: result.settled ? "unavailable" : "loading" };
}
