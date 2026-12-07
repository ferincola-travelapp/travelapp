import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

export const DRIVER_BG_LOCATION_TASK = 'travelapp-driver-bg-location';
const BG_CTX_KEY = 'travelapp_driver_bg_ctx_v1';

export interface DriverBgContext {
  uid: string;
  isApprovedDriver: boolean;
  activeTripId?: string | null;
  name?: string;
  category?: string;
  vehicleBrand?: string;
  vehiclePlate?: string;
  vehicleColor?: string;
  rating?: number;
}

TaskManager.defineTask(DRIVER_BG_LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const locations = (data as { locations?: Location.LocationObject[] }).locations;
  if (!Array.isArray(locations) || locations.length === 0) return;

  const latest = locations[locations.length - 1];
  if (
    !latest?.coords ||
    typeof latest.coords.latitude !== 'number' ||
    typeof latest.coords.longitude !== 'number' ||
    isNaN(latest.coords.latitude) ||
    isNaN(latest.coords.longitude)
  ) {
    return;
  }

  try {
    const raw = await AsyncStorage.getItem(BG_CTX_KEY);
    if (!raw) return;
    const ctx = JSON.parse(raw) as DriverBgContext;
    if (!ctx?.uid || auth.currentUser?.uid !== ctx.uid) return;

    const coords = {
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
    };

    await setDoc(
      doc(db, 'drivers', ctx.uid),
      {
        isOnline: true,
        location: coords,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    ).catch(() => {});

    if (ctx.isApprovedDriver) {
      const publicPayload: Record<string, any> = {
        isOnline: true,
        location: coords,
        updatedAt: Timestamp.now(),
      };
      if (ctx.name) publicPayload.name = ctx.name;
      if (ctx.category) publicPayload.category = ctx.category;
      if (ctx.vehicleBrand) publicPayload.vehicleBrand = ctx.vehicleBrand;
      if (ctx.vehiclePlate) publicPayload.vehiclePlate = ctx.vehiclePlate;
      if (ctx.vehicleColor) publicPayload.vehicleColor = ctx.vehicleColor;
      if (typeof ctx.rating === 'number') publicPayload.rating = ctx.rating;

      await setDoc(doc(db, 'drivers_public', ctx.uid), publicPayload, { merge: true }).catch(() => {});
    }

    if (ctx.activeTripId) {
      await setDoc(
        doc(db, 'trips', ctx.activeTripId),
        {
          driverLocation: coords,
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      ).catch(() => {});
    }
  } catch {
    // Background task must never throw unhandled exceptions
  }
});

export async function syncBackgroundDriverContext(ctx: DriverBgContext | null): Promise<void> {
  try {
    if (!ctx) {
      await AsyncStorage.removeItem(BG_CTX_KEY).catch(() => {});
      return;
    }
    await AsyncStorage.setItem(BG_CTX_KEY, JSON.stringify(ctx)).catch(() => {});
  } catch {}
}

export async function startDriverBackgroundLocation(allowSystemPrompt = false): Promise<boolean> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      if (!allowSystemPrompt) return false;
      const reqFg = await Location.requestForegroundPermissionsAsync();
      if (reqFg.status !== 'granted') return false;
    }

    const bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') {
      if (!allowSystemPrompt) return false;
      const reqBg = await Location.requestBackgroundPermissionsAsync();
      if (reqBg.status !== 'granted') return false;
    }

    const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK);
    if (alreadyStarted) return true;

    await Location.startLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10000,
      distanceInterval: 20,
      deferredUpdatesInterval: 10000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'TravelCab Conductor en línea',
        notificationBody: 'Compartiendo tu ubicación para recibir viajes y guiar al pasajero.',
        notificationColor: '#0A2A5B',
      },
    });

    return true;
  } catch (err) {
    console.warn('[BG Location] Could not start background updates:', err);
    return false;
  }
}

export async function stopDriverBackgroundLocation(): Promise<void> {
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK);
    if (started) {
      await Location.stopLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK);
    }
  } catch {}
  await AsyncStorage.removeItem(BG_CTX_KEY).catch(() => {});
}
