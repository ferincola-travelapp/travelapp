import { initializeApp, getApps, getApp } from 'firebase/app';
// @ts-ignore
import { initializeAuth, getReactNativePersistence as _getReactNativePersistence } from 'firebase/auth/react-native';
import { getAuth, updateProfile } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirestore, initializeFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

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
let dbInstance;
try {
  dbInstance = initializeFirestore(app, { experimentalForceLongPolling: true });
} catch (_err) {
  dbInstance = getFirestore(app);
}
export const db = dbInstance;
export const storage = getStorage(app);

const UPLOAD_API_URL = 'https://www.travelapp.ar/api/mobile/upload-image';

function uriToBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      if (xhr.response) {
        resolve(xhr.response as Blob);
      } else {
        reject(new TypeError('No se pudo leer la imagen seleccionada.'));
      }
    };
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

async function uploadViaBackendApi(
  cleanBase64: string,
  storagePath: string,
  idToken: string
): Promise<string> {
  const res = await fetch(UPLOAD_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      base64: cleanBase64,
      storagePath,
      contentType: 'image/jpeg',
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url || !/^https?:\/\//i.test(String(data.url))) {
    throw new Error(data?.error || `Error servidor subida (${res.status})`);
  }
  return String(data.url);
}

async function uploadLocalUriViaStorageRest(
  uri: string,
  storagePath: string,
  idToken: string
): Promise<string> {
  let blob: Blob | null = null;
  try {
    blob = await uriToBlob(uri);
    const endpoint = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      firebaseConfig.storageBucket
    )}/o?uploadType=media&name=${encodeURIComponent(storagePath)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Firebase ${idToken}`,
        'Content-Type': 'image/jpeg',
      },
      body: blob as any,
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Storage REST error (${res.status})`);
    }
    const token = String(data?.downloadTokens || '')
      .split(',')[0]
      ?.trim();
    const resBucket = String(data?.bucket || firebaseConfig.storageBucket);
    const resName = String(data?.name || storagePath);
    if (!token) {
      throw new Error('Firebase Storage no devolvió token de descarga.');
    }
    return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      resBucket
    )}/o/${encodeURIComponent(resName)}?alt=media&token=${encodeURIComponent(token)}`;
  } finally {
    try {
      (blob as any)?.close?.();
    } catch {}
  }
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

export function buildProfilePhotoFields(
  uploadedUrl: string,
  extra?: Record<string, any>
): Record<string, any> {
  if (/^https?:\/\//i.test(uploadedUrl)) {
    return {
      photoURL: uploadedUrl,
      photoUrl: uploadedUrl,
      profilePhotoUrl: uploadedUrl,
      ...(extra || {}),
    };
  }
  return {
    photoURL: uploadedUrl,
    ...(extra || {}),
  };
}

export async function syncProfilePhotoAcrossCollections(
  uid: string,
  uploadedUrl: string,
  primary: 'users' | 'drivers',
  extraPrimary?: Record<string, any>
): Promise<void> {
  if (auth.currentUser && /^https?:\/\//i.test(uploadedUrl)) {
    await updateProfile(auth.currentUser, { photoURL: uploadedUrl }).catch(() => {});
  }

  const now = Date.now();
  await setDoc(
    doc(db, primary, uid),
    buildProfilePhotoFields(uploadedUrl, { updatedAt: now, ...(extraPrimary || {}) }),
    { merge: true }
  );

  const secondaries = (['users', 'drivers', 'supervisors'] as const).filter(
    (c) => c !== primary
  );
  await Promise.all(
    secondaries.map(async (col) => {
      try {
        if (col === 'users' && primary === 'drivers') {
          await setDoc(
            doc(db, col, uid),
            buildProfilePhotoFields(uploadedUrl, { updatedAt: now }),
            { merge: true }
          );
          return;
        }
        const snap = await getDoc(doc(db, col, uid)).catch(() => null);
        if (snap?.exists()) {
          await setDoc(
            doc(db, col, uid),
            buildProfilePhotoFields(uploadedUrl, { updatedAt: now }),
            { merge: true }
          );
        }
      } catch {}
    })
  );
}

export async function uploadDriverImageToStorage(
  uriOrDataUrl: string,
  storagePath: string,
  base64?: string | null
): Promise<string> {
  if (!uriOrDataUrl && !base64) return '';
  if (uriOrDataUrl && /^https?:\/\//i.test(uriOrDataUrl)) return uriOrDataUrl;

  const cleanBase64 = (
    (base64 && base64.trim()) ||
    (uriOrDataUrl && uriOrDataUrl.startsWith('data:') ? uriOrDataUrl.split(',')[1] || '' : '')
  ).replace(/\s+/g, '');

  const currentUser = auth.currentUser;
  let idToken: string | null = null;
  if (currentUser) {
    idToken = await currentUser.getIdToken(false).catch(() => null);
    if (!idToken) {
      idToken = await currentUser.getIdToken(true).catch(() => null);
    }
  }

  let lastError: any = null;

  if (idToken && cleanBase64 && cleanBase64.length <= 3_500_000) {
    try {
      const url = await uploadViaBackendApi(cleanBase64, storagePath, idToken);
      if (/^https?:\/\//i.test(url)) return url;
    } catch (err) {
      lastError = err;
    }
  }

  if (idToken && uriOrDataUrl && !uriOrDataUrl.startsWith('data:')) {
    try {
      const url = await uploadLocalUriViaStorageRest(uriOrDataUrl, storagePath, idToken);
      if (/^https?:\/\//i.test(url)) return url;
    } catch (err) {
      lastError = err;
    }
  }

  if (cleanBase64 && cleanBase64.length <= 220_000) {
    console.warn('[Storage] Fallback a DataURL para foto conductor:', lastError);
    return `data:image/jpeg;base64,${cleanBase64}`;
  }

  throw new Error(
    lastError?.message || 'No se pudo subir la imagen seleccionada. Verificá tu conexión.'
  );
}

export default app;
