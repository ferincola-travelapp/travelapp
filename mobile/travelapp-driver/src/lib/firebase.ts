import { initializeApp, getApps, getApp } from 'firebase/app';
// @ts-ignore
import { initializeAuth, getReactNativePersistence as _getReactNativePersistence } from 'firebase/auth/react-native';
import { getAuth } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirestore } from 'firebase/firestore';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBouuxeZhMl3LNyRQOe6BxUnnYc0hVbjIo',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'mvp-travelapp.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'mvp-travelapp',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'mvp-travelapp.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '596622732697',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:596622732697:web:6765f2beee41420c3db708',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

function createReactNativePersistence(storage: any) {
  const PersistenceClass = class {
    type = 'LOCAL';
    async _isAvailable() {
      try {
        if (!storage) return false;
        await storage.setItem('__firebase_test__', '1');
        await storage.removeItem('__firebase_test__');
        return true;
      } catch {
        return false;
      }
    }
    _set(key: string, value: any) {
      return storage.setItem(key, JSON.stringify(value));
    }
    async _get(key: string) {
      const json = await storage.getItem(key);
      return json ? JSON.parse(json) : null;
    }
    _remove(key: string) {
      return storage.removeItem(key);
    }
    _addListener() {}
    _removeListener() {}
  };
  (PersistenceClass as any).type = 'LOCAL';
  return PersistenceClass;
}

let authInstance;
try {
  const persistenceClass = typeof _getReactNativePersistence === 'function'
    ? _getReactNativePersistence(AsyncStorage)
    : createReactNativePersistence(AsyncStorage);

  authInstance = initializeAuth(app, {
    persistence: persistenceClass as any,
  });
} catch (_err) {
  authInstance = getAuth(app);
}

export const auth = authInstance;
export const db = getFirestore(app);
export const storage = getStorage(app);

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToUint8Array(base64: string): Uint8Array {
  const cleaned = String(base64 || '')
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const len = cleaned.length;
  let padding = 0;
  if (len >= 2 && cleaned[len - 1] === '=' && cleaned[len - 2] === '=') padding = 2;
  else if (len >= 1 && cleaned[len - 1] === '=') padding = 1;

  const byteLen = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, byteLen));

  let byteIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = BASE64_CHARS.indexOf(cleaned[i]);
    const c2 = BASE64_CHARS.indexOf(cleaned[i + 1]);
    const c3 = cleaned[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 2]);
    const c4 = cleaned[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 3]);
    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) continue;

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (byteIdx < byteLen) bytes[byteIdx++] = (triple >> 16) & 0xff;
    if (byteIdx < byteLen && cleaned[i + 2] !== '=') bytes[byteIdx++] = (triple >> 8) & 0xff;
    if (byteIdx < byteLen && cleaned[i + 3] !== '=') bytes[byteIdx++] = triple & 0xff;
  }
  return bytes;
}

function uriToBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(xhr.response as Blob);
    xhr.onerror = () => {
      fetch(uri)
        .then((res) => res.blob())
        .then(resolve)
        .catch(() => reject(new TypeError('No se pudo leer la imagen seleccionada.')));
    };
    xhr.responseType = 'blob';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

export function isValidRemoteOrDataPhoto(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return /^(https?:\/\/|data:image\/)/i.test(trimmed);
}

export function resolveProfilePhotoUrl(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    if (isValidRemoteOrDataPhoto(candidate)) {
      return candidate.trim();
    }
  }
  return '';
}

export async function uploadDriverImageToStorage(
  uriOrDataUrl: string,
  storagePath: string,
  base64?: string | null
): Promise<string> {
  if (!uriOrDataUrl && !base64) return '';
  if (uriOrDataUrl && /^https?:\/\//i.test(uriOrDataUrl)) return uriOrDataUrl;

  const cleanBase64 =
    (base64 && base64.trim()) ||
    (uriOrDataUrl.startsWith('data:') ? uriOrDataUrl.split(',')[1] || '' : '');

  try {
    const fileRef = storageRef(storage, storagePath);
    if (cleanBase64) {
      const bytes = base64ToUint8Array(cleanBase64);
      await uploadBytes(fileRef, bytes, { contentType: 'image/jpeg' });
    } else {
      const blob = await uriToBlob(uriOrDataUrl);
      await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
    }
    return await getDownloadURL(fileRef);
  } catch (err) {
    if (cleanBase64 && cleanBase64.length <= 450000) {
      console.warn('[Storage] Fallback a DataURL para foto conductor:', err);
      return `data:image/jpeg;base64,${cleanBase64}`;
    }
    throw err;
  }
}

export default app;
