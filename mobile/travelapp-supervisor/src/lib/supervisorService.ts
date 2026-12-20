import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './firebase';

export interface SupervisorData {
  uid: string;
  name: string;
  email: string;
  phone: string;
  supervisorCode: string;
  downloadUrl: string;
  qrImageUrl: string;
  photoUrl?: string;
  isAdmin: boolean;
}

export interface FleetMetrics {
  totalRecruited: number;
  activeDriversToday: number;
  fleetRevenueMonth: number;
  companyFee: number;
  supervisorCommission: number;
}

export interface DriverItem {
  id: string;
  name: string;
  email?: string;
  phone: string;
  vehicle: string;
  plate: string;
  status: 'Activo' | 'En Ruta' | 'Inactivo' | 'Pendiente';
  cashBalance: number;
  totalEarnings?: number;
  tripsMonth: number;
  isOnline: boolean;
  latitude?: number;
  longitude?: number;
  speed?: number;
  heading?: number;
  supervisorId?: string;
  supervisorCode?: string;
  registrationType?: 'supervisor' | 'direct';
  vehiclePhotoUrl?: string;
  profilePhotoUrl?: string;
  rating?: number;
  isApproved?: boolean;
  isSuspended?: boolean;
  insuranceExpiry?: string;
  licenseExpiry?: string;
  rtoExpiry?: string;
  documents?: Record<string, any>;
  updatedAtMs?: number;
}

export function normalizePhoneForWhatsApp(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('549')) return digits;
  if (digits.startsWith('54')) return `549${digits.slice(2)}`;
  if (digits.startsWith('0')) return `549${digits.slice(1)}`;
  return `549${digits}`;
}

function hasAdminRole(userData: any): boolean {
  if (!userData) return false;
  return Boolean(
    userData.isAdmin === true ||
      ['admin', 'super_admin'].includes(String(userData.role || '')) ||
      userData.rol === 'admin_global' ||
      userData.is_owner === true
  );
}

/**
 * Obtiene o inicializa el perfil y código único del supervisor en Firestore (fail-closed)
 */
export async function getOrInitSupervisorProfile(): Promise<SupervisorData | null> {
  const currentUser = auth.currentUser;
  if (!currentUser) return null;

  const uid = currentUser.uid;
  const email = (currentUser.email || '').toLowerCase().trim();
  const displayName =
    currentUser.displayName || (email.includes('@') ? email.split('@')[0] : 'Supervisor');

  const userDocRef = doc(db, 'users', uid);
  const supDocRef = doc(db, 'supervisors', uid);
  const [snap, supSnap] = await Promise.all([getDoc(userDocRef), getDoc(supDocRef)]);

  const userData = snap.exists() ? snap.data() : null;
  const supData = supSnap.exists() ? supSnap.data() : null;
  const isAdminUser = hasAdminRole(userData);
  const supStatus = String(supData?.status || '');
  const isSupSuspended = supStatus === 'Suspendido' || supStatus === 'Rechazado';
  const isSupPending =
    supStatus === 'Pendiente' ||
    supStatus === 'Aprobado' ||
    supData?.isApproved === false ||
    supData?.isEnabled === false;

  if (isSupSuspended && !isAdminUser) {
    throw new Error('SUPERVISOR_SUSPENDED');
  }

  if (isSupPending && !isAdminUser) {
    throw new Error('SUPERVISOR_PENDING');
  }

  const isAuthorizedRole =
    isAdminUser ||
    (supSnap.exists() && !isSupSuspended && !isSupPending) ||
    userData?.role === 'supervisor' ||
    userData?.isSupervisor === true;

  if (!isAuthorizedRole) {
    throw new Error('UNAUTHORIZED_ROLE');
  }

  let supervisorCode = '';
  let phone = currentUser.phoneNumber || '';

  if (userData) {
    supervisorCode = userData.supervisorCode || userData.referralCode || '';
    if (userData.phone || userData.phoneNumber) {
      phone = userData.phone || userData.phoneNumber;
    }
  }
  if (!supervisorCode && supData?.supervisorCode) {
    supervisorCode = supData.supervisorCode;
  }

  if (!supervisorCode) {
    let cleanPrefix = (email.split('@')[0] || displayName).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanPrefix.length < 3) cleanPrefix = 'SUP';
    const cleanSuffix = uid.substring(0, 4).toUpperCase();
    supervisorCode = `SUP-${cleanPrefix.slice(0, 8)}-${cleanSuffix}`;

    await setDoc(
      userDocRef,
      {
        supervisorCode,
        email,
        name: displayName,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});

    if (isAdminUser || supSnap.exists()) {
      await setDoc(
        supDocRef,
        {
          uid,
          name: displayName,
          email,
          phone,
          supervisorCode,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
  }

  const photoCandidates = [
    supData?.photoURL,
    supData?.photoUrl,
    supData?.profilePhotoUrl,
    userData?.photoURL,
    userData?.photoUrl,
    userData?.profilePhotoUrl,
    userData?.avatar,
    currentUser.photoURL,
  ];
  const resolvedPhotoUrl =
    photoCandidates.find(
      (c): c is string => typeof c === 'string' && /^(https?:\/\/|data:image\/)/i.test(c.trim())
    )?.trim() || '';

  const downloadUrl = `https://travelapp.ar/descargas/conductores?ref=${supervisorCode}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&margin=12&data=${encodeURIComponent(
    downloadUrl
  )}`;

  return {
    uid,
    name: userData?.name || supData?.name || supData?.fullName || displayName,
    email,
    phone,
    supervisorCode,
    downloadUrl,
    qrImageUrl,
    photoUrl: resolvedPhotoUrl,
    isAdmin: isAdminUser,
  };
}

/**
 * Actualiza vencimientos de documentación y estado operativo de un conductor en tiempo real
 */
export async function updateDriverComplianceAndDocs(
  driverId: string,
  updates: {
    insuranceExpiry?: string;
    licenseExpiry?: string;
    rtoExpiry?: string;
    isApproved?: boolean;
    isSuspended?: boolean;
  }
): Promise<void> {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.insuranceExpiry !== undefined) payload.insuranceExpiry = updates.insuranceExpiry;
  if (updates.licenseExpiry !== undefined) payload.licenseExpiry = updates.licenseExpiry;
  if (updates.rtoExpiry !== undefined) payload.rtoExpiry = updates.rtoExpiry;
  if (updates.isApproved !== undefined) payload.isApproved = updates.isApproved;

  if (updates.isSuspended === true) {
    payload.isSuspended = true;
    payload.isOnline = false;
    payload.status = 'Suspendido';
  } else if (updates.isSuspended === false) {
    payload.isSuspended = false;
    if (updates.isApproved !== false) {
      payload.isApproved = true;
      payload.status = 'Activo';
    }
  } else if (updates.isApproved === true) {
    payload.status = 'Activo';
  }

  await setDoc(doc(db, 'drivers', driverId), payload, { merge: true });

  if (updates.isSuspended === true) {
    await updateDoc(doc(db, 'drivers_public', driverId), {
      isOnline: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  await addDoc(collection(db, 'audit_logs'), {
    action: 'driver_compliance_update',
    supervisorId: auth.currentUser?.uid || 'unknown',
    supervisorEmail: auth.currentUser?.email || '',
    targetDriverId: driverId,
    changes: updates,
    createdAt: serverTimestamp(),
  }).catch(() => {});
}

function mapDocToDriverItem(docId: string, d: any): DriverItem {
  const drvSupId = String(d.supervisorId || '').trim();
  const drvSupCode = String(d.supervisorCode || '').toUpperCase().trim();
  const regType: 'supervisor' | 'direct' =
    d.registrationType === 'direct' || (!drvSupId && !drvSupCode) ? 'direct' : 'supervisor';

  const isOnline = Boolean(d.isOnline) && !Boolean(d.isSuspended);
  const hasActiveTrip = Boolean(d.currentTripId);
  const isApprovedDoc = Boolean(
    d.isApproved === true || ['Activo', 'active', 'approved'].includes(String(d.status || ''))
  );
  let status: 'Activo' | 'En Ruta' | 'Inactivo' | 'Pendiente' = 'Inactivo';
  if (!isApprovedDoc && !Boolean(d.isSuspended)) {
    status = 'Pendiente';
  } else if (isOnline) {
    status = hasActiveTrip ? 'En Ruta' : 'Activo';
  }

  const vehicleObj = d.activeVehicle || d.vehicle || {};
  const vehicleModel = vehicleObj.model
    ? `${vehicleObj.brand || ''} ${vehicleObj.model}`.trim()
    : vehicleObj.brand || d.vehicleModel || 'Vehículo no registrado';
  const plate = String(
    vehicleObj.plate || d.licensePlate || d.plate || 'Sin Patente'
  ).toUpperCase();
  const vehiclePhotoUrl =
    d.vehiclePhotoUrl ||
    d.carPhoto ||
    vehicleObj.photoUrl ||
    vehicleObj.carPhoto ||
    d.documents?.vehiclePhoto ||
    d.docs?.vehiclePhoto ||
    '';
  const profilePhotoUrl = d.profilePhoto || d.photoURL || d.photoUrl || d.avatarUrl || '';
  const loc =
    d.location ||
    (typeof d.latitude === 'number' && typeof d.longitude === 'number'
      ? { latitude: d.latitude, longitude: d.longitude }
      : undefined);

  const cashBalance = Number(
    d.currentCommissionBalance ?? d.walletBalance ?? d.cashBalance ?? 0
  );
  const totalEarnings = Number(d.monthlyEarnings || d.totalEarnings || d.grossEarnings || 0);
  const updatedAtMs = d.updatedAt?.toMillis
    ? d.updatedAt.toMillis()
    : typeof d.updatedAt === 'number'
      ? d.updatedAt
      : undefined;

  return {
    id: docId,
    name:
      d.name ||
      d.displayName ||
      `${d.firstName || 'Conductor'} ${d.lastName || ''}`.trim() ||
      'Conductor Registrado',
    email: d.email || '',
    phone: d.phone || d.phoneNumber || '',
    vehicle: `${vehicleModel} (${plate})`,
    plate,
    status,
    cashBalance,
    totalEarnings,
    tripsMonth: Number(d.tripsCompleted || d.tripsCount || d.tripsMonth || d.totalTrips || 0),
    isOnline,
    latitude: loc?.latitude,
    longitude: loc?.longitude,
    speed: typeof d.speed === 'number' ? d.speed : 0,
    heading: typeof d.heading === 'number' ? d.heading : 0,
    supervisorId: drvSupId,
    supervisorCode: drvSupCode,
    registrationType: regType,
    vehiclePhotoUrl,
    profilePhotoUrl,
    rating: typeof d.rating === 'number' ? d.rating : 5.0,
    isApproved: Boolean(
      d.isApproved === true || ['Activo', 'active', 'approved'].includes(String(d.status || ''))
    ),
    isSuspended: Boolean(d.isSuspended),
    insuranceExpiry: d.insuranceExpiry || d.docs?.insuranceExpiry || '',
    licenseExpiry: d.licenseExpiry || d.docs?.licenseExpiry || '',
    rtoExpiry: d.rtoExpiry || d.docs?.rtoExpiry || '',
    documents: d.documents || {},
    updatedAtMs,
  };
}

/**
 * Escucha conductores reales de Firestore (aislamiento multi-tenant estricto por Supervisor o Admin)
 */
export function subscribeToRealFleet(
  supervisorUid: string,
  onDriversUpdate: (drivers: DriverItem[], metrics: FleetMetrics) => void
) {
  let disposed = false;
  const unsubs: Array<() => void> = [];

  if (!supervisorUid) {
    onDriversUpdate([], {
      totalRecruited: 0,
      activeDriversToday: 0,
      fleetRevenueMonth: 0,
      companyFee: 0,
      supervisorCommission: 0,
    });
    return () => {};
  }

  const emitCombined = (
    buckets: Record<string, Map<string, DriverItem>>,
    _isAdminUser: boolean,
    commissionRatePct: number = 5
  ) => {
    const merged = new Map<string, DriverItem>();
    Object.values(buckets).forEach((bucket) => {
      bucket.forEach((item, id) => merged.set(id, item));
    });

    const allList = Array.from(merged.values());
    const totalRecruited = allList.length;
    const activeDriversToday = allList.filter(
      (x) => x.status === 'Activo' || x.status === 'En Ruta'
    ).length;

    let fleetRevenueMonth = 0;
    allList.forEach((drv) => {
      const rev = drv.totalEarnings && drv.totalEarnings > 0 ? drv.totalEarnings : 0;
      fleetRevenueMonth += rev;
    });

    const companyFee = Math.round(fleetRevenueMonth * 0.15);
    const effectiveRate =
      Number.isFinite(commissionRatePct) && commissionRatePct >= 0 ? commissionRatePct : 5;
    const supervisorCommission = Math.round((companyFee * effectiveRate) / 100);

    onDriversUpdate(allList, {
      totalRecruited,
      activeDriversToday,
      fleetRevenueMonth,
      companyFee,
      supervisorCommission,
    });
  };

  (async () => {
    try {
      const [uSnap, sSnap] = await Promise.all([
        getDoc(doc(db, 'users', supervisorUid)).catch(() => null),
        getDoc(doc(db, 'supervisors', supervisorUid)).catch(() => null),
      ]);
      if (disposed) return;

      const userData = uSnap?.exists() ? uSnap.data() : null;
      const supData = sSnap?.exists() ? sSnap.data() : null;
      const parseRate = (val: unknown): number | null => {
        if (val === undefined || val === null || typeof val === 'boolean') return null;
        if (typeof val === 'string' && val.trim() === '') return null;
        const num = typeof val === 'number' ? val : Number(val);
        return Number.isFinite(num) && num >= 0 && num <= 100 ? num : null;
      };
      const resolveCommissionRate = (supRate: unknown, userRate: unknown): number => {
        return parseRate(supRate) ?? parseRate(userRate) ?? 5;
      };

      const isAdminUser = hasAdminRole(userData);
      let latestSupRate: unknown = supData?.commissionRate;
      let latestUserRate: unknown = userData?.commissionRate;
      let currentCommissionRatePct = resolveCommissionRate(latestSupRate, latestUserRate);
      let hasDriverSnapshot = false;

      const resolvedCode = String(
        supData?.supervisorCode ||
          supData?.referralCode ||
          userData?.supervisorCode ||
          userData?.referralCode ||
          ''
      )
        .toUpperCase()
        .trim();

      const buckets: Record<string, Map<string, DriverItem>> = {};

      // Escuchar cambios de comisión individual en tiempo real desde Firestore
      unsubs.push(
        onSnapshot(
          doc(db, 'supervisors', supervisorUid),
          (snap) => {
            if (!snap.exists()) return;
            latestSupRate = snap.data()?.commissionRate;
            const nextRate = resolveCommissionRate(latestSupRate, latestUserRate);
            if (nextRate !== currentCommissionRatePct) {
              currentCommissionRatePct = nextRate;
              if (hasDriverSnapshot) {
                emitCombined(buckets, isAdminUser, currentCommissionRatePct);
              }
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'users', supervisorUid),
          (snap) => {
            if (!snap.exists()) return;
            latestUserRate = snap.data()?.commissionRate;
            const nextRate = resolveCommissionRate(latestSupRate, latestUserRate);
            if (nextRate !== currentCommissionRatePct) {
              currentCommissionRatePct = nextRate;
              if (hasDriverSnapshot) {
                emitCombined(buckets, isAdminUser, currentCommissionRatePct);
              }
            }
          },
          () => {}
        )
      );

      if (isAdminUser) {
        const unsubAll = onSnapshot(
          collection(db, 'drivers'),
          (snapshot) => {
            const m = new Map<string, DriverItem>();
            snapshot.forEach((docSnap) => {
              m.set(docSnap.id, mapDocToDriverItem(docSnap.id, docSnap.data()));
            });
            buckets.all = m;
            hasDriverSnapshot = true;
            emitCombined(buckets, true, currentCommissionRatePct);
          },
          (err) => {
            console.warn('Error escuchando drivers (admin):', err);
          }
        );
        unsubs.push(unsubAll);
        return;
      }

      const qById = query(
        collection(db, 'drivers'),
        where('supervisorId', '==', supervisorUid)
      );
      unsubs.push(
        onSnapshot(
          qById,
          (snapshot) => {
            const m = new Map<string, DriverItem>();
            snapshot.forEach((docSnap) => {
              m.set(docSnap.id, mapDocToDriverItem(docSnap.id, docSnap.data()));
            });
            buckets.byId = m;
            hasDriverSnapshot = true;
            emitCombined(buckets, false, currentCommissionRatePct);
          },
          (err) => console.warn('Error escuchando drivers por supervisorId:', err)
        )
      );

      if (resolvedCode) {
        const qByCode = query(
          collection(db, 'drivers'),
          where('supervisorCode', '==', resolvedCode)
        );
        unsubs.push(
          onSnapshot(
            qByCode,
            (snapshot) => {
              const m = new Map<string, DriverItem>();
              snapshot.forEach((docSnap) => {
                m.set(docSnap.id, mapDocToDriverItem(docSnap.id, docSnap.data()));
              });
              buckets.byCode = m;
              hasDriverSnapshot = true;
              emitCombined(buckets, false, currentCommissionRatePct);
            },
            (err) => console.warn('Error escuchando drivers por supervisorCode:', err)
          )
        );
      }
    } catch (err) {
      console.warn('Error inicializando suscripción de flota:', err);
    }
  })();

  return () => {
    disposed = true;
    unsubs.forEach((fn) => fn());
  };
}
