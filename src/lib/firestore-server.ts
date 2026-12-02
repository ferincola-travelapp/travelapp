// =============================================================================
// FIRESTORE SERVER — Lightweight Serverless-Safe REST Client
// Bypasses Client Web SDK connection bugs (gRPC timeouts, offline caches)
// when running without Service Account JSON. NEVER falls back to Anonymous Auth.
// =============================================================================

let cachedToken: string | null = null;
let tokenExpiry = 0;

// 1. Get Firebase Auth ID Token via Auth REST API (Backend Admin Account ONLY)
async function getAuthToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiry) {
    return cachedToken;
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    throw new Error('NEXT_PUBLIC_FIREBASE_API_KEY is not defined in environment variables');
  }

  const backendEmail = (process.env.FIREBASE_BACKEND_EMAIL || '').trim();
  const backendPassword = (process.env.FIREBASE_BACKEND_PASSWORD || '').trim();

  if (!backendEmail || !backendPassword) {
    throw new Error(
      'Firebase backend credentials not configured (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_BACKEND_EMAIL/PASSWORD required).'
    );
  }

  const signInUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(signInUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: backendEmail,
      password: backendPassword,
      returnSecureToken: true,
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firebase backend signInWithPassword failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  cachedToken = data.idToken;
  tokenExpiry = now + parseInt(data.expiresIn, 10) * 1000 - 120000;
  return cachedToken!;
}

// 2. Map Firestore REST Value Types to Normal JSON
function mapRestValue(valObj: any): any {
  if (!valObj) return null;
  if ('stringValue' in valObj) return valObj.stringValue;
  if ('integerValue' in valObj) return parseInt(valObj.integerValue, 10);
  if ('doubleValue' in valObj) return parseFloat(valObj.doubleValue);
  if ('booleanValue' in valObj) return valObj.booleanValue;
  if ('timestampValue' in valObj) return valObj.timestampValue;
  if ('geoPointValue' in valObj) return valObj.geoPointValue;
  if ('nullValue' in valObj) return null;
  if ('arrayValue' in valObj) {
    const values = valObj.arrayValue.values || [];
    return values.map(mapRestValue);
  }
  if ('mapValue' in valObj) {
    return mapFirestoreFields(valObj.mapValue.fields);
  }
  return valObj;
}

function mapFirestoreFields(fields: any): any {
  if (!fields) return {};
  const obj: any = {};
  for (const [key, value] of Object.entries(fields)) {
    obj[key] = mapRestValue(value);
  }
  return obj;
}

// 3. Map Normal JSON to Firestore REST Value Types
function convertToRestValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'number') {
    if (Number.isNaN(val) || !Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val) ? { integerValue: val.toString() } : { doubleValue: val };
  }
  if (typeof val === 'boolean') return { booleanValue: val };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map(convertToRestValue),
      },
    };
  }
  if (typeof val === 'object') {
    return {
      mapValue: {
        fields: convertToRestFields(val),
      },
    };
  }
  return { stringValue: String(val) };
}

function convertToRestFields(obj: any): any {
  const fields: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    fields[key] = convertToRestValue(value);
  }
  return fields;
}

function expandDottedPaths(flat: Record<string, any>): {
  fieldPaths: string[];
  nestedBody: Record<string, any>;
} {
  const fieldPaths: string[] = [];
  const nestedBody: Record<string, any> = {};

  for (const [rawKey, value] of Object.entries(flat)) {
    if (value === undefined) continue;
    fieldPaths.push(rawKey);
    const parts = rawKey.split('.').filter(Boolean);
    if (parts.length <= 1) {
      nestedBody[rawKey] = value;
      continue;
    }
    let cursor: Record<string, any> = nestedBody;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!cursor[part] || typeof cursor[part] !== 'object' || Array.isArray(cursor[part])) {
        cursor[part] = {};
      }
      cursor = cursor[part];
    }
    cursor[parts[parts.length - 1]] = value;
  }

  return { fieldPaths, nestedBody };
}

// 4. CRUD Wrapper functions
export async function serverGetDoc(
  collectionName: string,
  docId: string,
  authToken?: string
): Promise<{ exists: boolean; data: () => any; id: string }> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const token = authToken || (await getAuthToken());
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${docId}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  });

  if (res.status === 404) {
    return { exists: false, data: () => null, id: docId };
  }

  if (!res.ok) {
    throw new Error(`Firestore REST getDoc error: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  return {
    exists: true,
    data: () => mapFirestoreFields(data.fields),
    id: docId,
  };
}

export async function serverGetDocs(
  collectionName: string,
  constraints: { where?: [string, any, any][]; orderBy?: [string, any][]; limit?: number } = {},
  authToken?: string
): Promise<{ empty: boolean; docs: any[] }> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const token = authToken || (await getAuthToken());

  const parts = collectionName.split('/').filter(Boolean);
  const collectionId = parts[parts.length - 1] || collectionName;
  const parentPath = parts.length > 1 ? `/${parts.slice(0, -1).join('/')}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents${parentPath}:runQuery`;

  const from = [{ collectionId, allDescendants: false }];
  const structuredQuery: any = { from };

  if (constraints.where && constraints.where.length > 0) {
    const filters = constraints.where.map(([field, op, val]) => {
      let filterOp = 'EQUAL';
      if (op === '!=') filterOp = 'NOT_EQUAL';
      else if (op === '>') filterOp = 'GREATER_THAN';
      else if (op === '>=') filterOp = 'GREATER_THAN_OR_EQUAL';
      else if (op === '<') filterOp = 'LESS_THAN';
      else if (op === '<=') filterOp = 'LESS_THAN_OR_EQUAL';
      else if (op === 'in') filterOp = 'IN';
      else if (op === 'not-in') filterOp = 'NOT_IN';
      else if (op === 'array-contains') filterOp = 'ARRAY_CONTAINS';
      else if (op === 'array-contains-any') filterOp = 'ARRAY_CONTAINS_ANY';

      return {
        fieldFilter: {
          field: { fieldPath: field },
          op: filterOp,
          value: convertToRestValue(val),
        },
      };
    });

    if (filters.length === 1) {
      structuredQuery.where = filters[0];
    } else {
      structuredQuery.where = {
        compositeFilter: {
          op: 'AND',
          filters,
        },
      };
    }
  }

  if (constraints.orderBy && constraints.orderBy.length > 0) {
    structuredQuery.orderBy = constraints.orderBy.map(([field, dir]) => ({
      field: { fieldPath: field },
      direction: String(dir).toUpperCase() === 'DESC' ? 'DESCENDING' : 'ASCENDING',
    }));
  }

  if (constraints.limit) {
    structuredQuery.limit = constraints.limit;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`Firestore REST runQuery error: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const docs = (data || [])
    .filter((item: any) => item.document)
    .map((item: any) => {
      const docNameParts = item.document.name.split('/');
      const id = docNameParts[docNameParts.length - 1];
      return {
        id,
        data: () => mapFirestoreFields(item.document.fields),
      };
    });

  return {
    empty: docs.length === 0,
    docs,
  };
}

export async function serverAddDoc(
  collectionName: string,
  data: any,
  authToken?: string
): Promise<{ id: string }> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const token = authToken || (await getAuthToken());
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: convertToRestFields(data) }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`Firestore REST addDoc error: ${res.status} ${await res.text()}`);
  }

  const resData = await res.json();
  const nameParts = resData.name.split('/');
  const id = nameParts[nameParts.length - 1];
  return { id };
}

export async function serverUpdateDoc(
  collectionName: string,
  docId: string,
  data: any,
  authToken?: string
): Promise<void> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const { fieldPaths, nestedBody } = expandDottedPaths(data || {});
  if (fieldPaths.length === 0) return;

  const token = authToken || (await getAuthToken());
  const updateMask = fieldPaths
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${docId}?${updateMask}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: convertToRestFields(nestedBody) }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`Firestore REST updateDoc error: ${res.status} ${await res.text()}`);
  }
}

export async function serverSetDoc(
  collectionName: string,
  docId: string,
  data: any,
  merge = true,
  authToken?: string
): Promise<void> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const token = authToken || (await getAuthToken());

  const { fieldPaths, nestedBody } = expandDottedPaths(data || {});
  const queryStr =
    merge && fieldPaths.length > 0
      ? '?' + fieldPaths.map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&')
      : '';
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${docId}${queryStr}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: convertToRestFields(nestedBody) }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`Firestore REST setDoc error: ${res.status} ${await res.text()}`);
  }
}

export async function serverDeleteDoc(
  collectionName: string,
  docId: string,
  authToken?: string
): Promise<void> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not defined');

  const token = authToken || (await getAuthToken());
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${docId}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore REST deleteDoc error: ${res.status} ${await res.text()}`);
  }
}
