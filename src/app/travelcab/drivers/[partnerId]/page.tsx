'use client';

import React, { useState, useEffect, use, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, User, Car, FileText, Wallet,
  CheckCircle, XCircle, Clock, AlertCircle,
  Phone, Mail, MapPin, CreditCard, Shield, Star,
  Building2, ShieldCheck, QrCode, Printer,
  Camera, Upload, Save, Loader2, Trash2, Edit2, ExternalLink
} from 'lucide-react';
import { DriverPartner, PartnerStatus } from '@/types/partners';
import { Branch, VehicleCategory } from '@/types/logistics';
import { doc, onSnapshot, updateDoc, setDoc, collection } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';

const statusConfig: Record<PartnerStatus, { color: string; icon: React.ReactNode }> = {
  'Activo': { color: 'bg-emerald-100 text-emerald-700', icon: <CheckCircle className="h-4 w-4" /> },
  'Pendiente Documentación': { color: 'bg-amber-100 text-amber-700', icon: <Clock className="h-4 w-4" /> },
  'Suspendido': { color: 'bg-red-100 text-red-700', icon: <XCircle className="h-4 w-4" /> },
  'En Revisión': { color: 'bg-blue-100 text-blue-700', icon: <AlertCircle className="h-4 w-4" /> },
};

const formatDate = (ts: number) =>
  new Date(ts).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });

const txTypeConfig = {
  credit: { label: 'Ingreso', color: 'text-emerald-600', sign: '+' },
  debit: { label: 'Débito', color: 'text-red-600', sign: '-' },
  withdrawal: { label: 'Retiro', color: 'text-slate-600', sign: '-' },
  bonus: { label: 'Bono', color: 'text-blue-600', sign: '+' },
};

const compressImageFallback = (file: File, maxWidth = 1280, quality = 0.8): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        const ctx = canvas.getContext('2d');
        canvas.height = Math.round(img.height * scale);
        if (!ctx) return reject(new Error('Canvas context unavailable'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('No se pudo procesar la imagen'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });

const uploadDriverFile = async (file: File, folder: string): Promise<string> => {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const fileRef = storageRef(storage, `${folder}/${Date.now()}_${safeName}`);
    await uploadBytes(fileRef, file);
    return await getDownloadURL(fileRef);
  } catch (err) {
    if (file.type.startsWith('image/')) {
      console.warn('[Driver Editor] Storage fallback para imagen:', err);
      return await compressImageFallback(file, 1280, 0.8);
    }
    throw err;
  }
};

const InfoRow = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="flex justify-between py-2 border-b border-slate-50 last:border-0">
    <span className="text-xs text-slate-400 font-medium">{label}</span>
    <span className="text-xs font-semibold text-slate-700 text-right max-w-[60%]">{value || '—'}</span>
  </div>
);

const DocUploadCard = ({
  label,
  url,
  uploading,
  onSelectFile,
  onRemove,
}: {
  label: string;
  url?: string;
  uploading: boolean;
  onSelectFile: (file: File) => void;
  onRemove?: () => void;
}) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
    <div className="flex items-center gap-2.5 min-w-0">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${url ? 'bg-emerald-50' : 'bg-slate-100'}`}>
        <FileText className={`h-4 w-4 ${url ? 'text-emerald-600' : 'text-slate-400'}`} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-800 truncate">{label}</p>
        <p className={`text-[11px] font-semibold ${url ? 'text-emerald-600' : 'text-amber-600'}`}>
          {url ? 'Cargado ✓' : 'Pendiente de carga'}
        </p>
      </div>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-tech-blue hover:bg-slate-100"
        >
          <ExternalLink className="h-3 w-3" /> Ver
        </a>
      )}
      <label className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${uploading ? 'bg-slate-100 text-slate-400 pointer-events-none' : 'bg-tech-blue text-white hover:bg-[#071f45]'}`}>
        {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
        <span>{uploading ? 'Subiendo...' : url ? 'Reemplazar' : 'Subir'}</span>
        <input
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectFile(f);
            e.target.value = '';
          }}
        />
      </label>
      {url && onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
          title="Quitar archivo"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  </div>
);

const TABS = [
  { id: 'logistics', label: 'Sucursales & Tarifas', icon: Building2 },
  { id: 'personal', label: 'Datos Personales', icon: User },
  { id: 'vehicle', label: 'Vehículo', icon: Car },
  { id: 'docs', label: 'Documentación', icon: FileText },
  { id: 'wallet', label: 'Billetera', icon: Wallet },
];

export default function TravelCabPartnerProfilePage({ params }: { params: Promise<{ partnerId: string }> }) {
  const unwrappedParams = use(params);
  const partnerId = unwrappedParams.partnerId;

  const [activeTab, setActiveTab] = useState('logistics');
  const [partner, setPartner] = useState<DriverPartner | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<VehicleCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showQrPrintModal, setShowQrPrintModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    branchIds: ['all'] as string[],
    allowedCategories: ['estandar'] as string[],
    allowedServiceModes: ['mu'] as string[],
    planType: 'commission' as 'commission' | 'membership',
    maxNegativeBalance: '-10000',
    status: 'Activo' as PartnerStatus
  });

  const hydratedPartnerRef = useRef<string | null>(null);
  const [supervisorCode, setSupervisorCode] = useState('');
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [personalForm, setPersonalForm] = useState({
    firstName: '',
    lastName: '',
    dob: '',
    phone: '',
    email: '',
    photoUrl: '',
    supervisorCode: '',
    street: '',
    number: '',
    city: '',
    province: 'Tucumán',
    postalCode: '',
    taxIdType: 'CUIL' as 'CUIL' | 'CUIT',
    taxIdNumber: '',
    cbuCvu: '',
    alias: '',
    accountHolder: '',
  });

  const [vehicleForm, setVehicleForm] = useState({
    make: '',
    model: '',
    year: '2020',
    color: '',
    licensePlate: '',
    photoFrontUrl: '',
    photoSideUrl: '',
    photo45Url: '',
    sutrappaActive: false,
    sutrappaLicenseNumber: '',
    sutrappaHolder: '',
  });

  const showSavedToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  useEffect(() => {
    // 1. Escuchar Conductor
    const unsub = onSnapshot(doc(db, 'drivers', partnerId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const fullName = data.name || data.displayName || 'Conductor';
        const parts = fullName.split(' ');
        const fName = data.firstName || parts[0] || 'Conductor';
        const lName = data.lastName || parts.slice(1).join(' ') || '';
        const statusVal = data.status || (data.isOnline ? 'Activo' : 'En Revisión');

        const activeVehicleObj = data.activeVehicle || {};
        const vehicleObj = data.vehicle || {};
        const parsedMake = vehicleObj.make || activeVehicleObj.brand?.split(' ')[0] || '';
        const parsedModel = vehicleObj.model || activeVehicleObj.brand?.split(' ').slice(1).join(' ') || '';
        const parsedPlate = vehicleObj.licensePlate || activeVehicleObj.plate || '';
        const parsedColor = vehicleObj.color || activeVehicleObj.color || '';
        const parsedYear = Number(vehicleObj.year || activeVehicleObj.year) || 2020;
        const parsedSutrappa = vehicleObj.sutrappa || activeVehicleObj.sutrappa || { isActive: false };

        const loadedPartner: DriverPartner = {
          id: snap.id,
          createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt || Date.now()),
          updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : (data.updatedAt || Date.now()),
          firstName: fName,
          lastName: lName,
          dob: data.dob || '',
          email: data.email || 'correo@travelapp.ar',
          phone: data.phone || '',
          photoUrl: data.photoUrl || undefined,
          address: data.address || { street: '', number: '', city: '', province: 'Tucumán', postalCode: '' },
          taxInfo: data.taxInfo || { taxIdType: 'CUIL', taxIdNumber: data.taxIdNumber || '' },
          bankInfo: data.bankInfo || { cbuCvu: data.cbuCvu || '', alias: data.alias || '', accountHolder: fullName },
          branchIds: data.branchIds || (data.branchId ? [data.branchId] : ['all']),
          allowedCategories: data.allowedCategories || (data.category ? [data.category] : ['estandar']),
          allowedServiceModes: data.allowedServiceModes || ['mu'],
          planType: data.planType || 'commission',
          maxNegativeBalance: data.maxNegativeBalance !== undefined ? Number(data.maxNegativeBalance) : -10000,
          driverLicenseUrl: data.driverLicenseUrl || undefined,
          criminalRecordUrl: data.criminalRecordUrl || undefined,
          conductCertificateUrl: data.conductCertificateUrl || undefined,
          healthCertificateUrl: data.healthCertificateUrl || undefined,
          vehicle: (data.activeVehicle || data.vehicle) ? {
            id: vehicleObj.id || activeVehicleObj.id || 'VH-active',
            make: parsedMake || 'Vehículo',
            model: parsedModel,
            year: parsedYear,
            color: parsedColor,
            licensePlate: parsedPlate,
            photoFrontUrl: vehicleObj.photoFrontUrl || activeVehicleObj.photoUrl || '',
            photoSideUrl: vehicleObj.photoSideUrl || '',
            photo45Url: vehicleObj.photo45Url || '',
            cedularFrontUrl: vehicleObj.cedularFrontUrl || '',
            cedularBackUrl: vehicleObj.cedularBackUrl || '',
            insurancePdfUrl: vehicleObj.insurancePdfUrl || '',
            rtoUrl: vehicleObj.rtoUrl || '',
            sutrappa: parsedSutrappa,
          } : {
            id: 'VH-none',
            make: 'Sin Vehículo',
            model: '',
            year: 2020,
            color: '',
            licensePlate: '',
            sutrappa: { isActive: false }
          },
          status: statusVal,
          wallet: data.wallet || {
            cashBalance: data.walletBalance || 0,
            pointsBalance: data.rewardsPoints || 0,
            transactions: []
          }
        };

        setPartner(loadedPartner);
        setSupervisorCode(data.supervisorCode || '');
        setAssignForm({
          branchIds: loadedPartner.branchIds || ['all'],
          allowedCategories: loadedPartner.allowedCategories || ['estandar'],
          allowedServiceModes: loadedPartner.allowedServiceModes || ['mu'],
          planType: loadedPartner.planType || 'commission',
          maxNegativeBalance: String(loadedPartner.maxNegativeBalance !== undefined ? loadedPartner.maxNegativeBalance : -10000),
          status: loadedPartner.status
        });

        if (hydratedPartnerRef.current !== snap.id) {
          hydratedPartnerRef.current = snap.id;
          setPersonalForm({
            firstName: fName,
            lastName: lName,
            dob: data.dob || '',
            phone: data.phone || '',
            email: data.email || '',
            photoUrl: data.photoUrl || '',
            supervisorCode: data.supervisorCode || '',
            street: loadedPartner.address?.street || '',
            number: loadedPartner.address?.number || '',
            city: loadedPartner.address?.city || '',
            province: loadedPartner.address?.province || 'Tucumán',
            postalCode: loadedPartner.address?.postalCode || '',
            taxIdType: (loadedPartner.taxInfo?.taxIdType === 'CUIT' ? 'CUIT' : 'CUIL'),
            taxIdNumber: loadedPartner.taxInfo?.taxIdNumber || '',
            cbuCvu: loadedPartner.bankInfo?.cbuCvu || '',
            alias: loadedPartner.bankInfo?.alias || '',
            accountHolder: loadedPartner.bankInfo?.accountHolder || fullName,
          });
          setVehicleForm({
            make: parsedMake,
            model: parsedModel,
            year: String(parsedYear || 2020),
            color: parsedColor,
            licensePlate: parsedPlate,
            photoFrontUrl: vehicleObj.photoFrontUrl || activeVehicleObj.photoUrl || '',
            photoSideUrl: vehicleObj.photoSideUrl || '',
            photo45Url: vehicleObj.photo45Url || '',
            sutrappaActive: Boolean(parsedSutrappa?.isActive),
            sutrappaLicenseNumber: parsedSutrappa?.licenseNumber || '',
            sutrappaHolder: parsedSutrappa?.holder || '',
          });
        }
      } else {
        setPartner(null);
      }
      setLoading(false);
    }, (error) => {
      console.error("Error loading partner detail:", error);
      setLoading(false);
    });

    // 2. Escuchar Sucursales
    const unsubBranches = onSnapshot(collection(db, 'branches'), (snapshot) => {
      setBranches(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Branch));
    });

    // 3. Escuchar Categorías
    const unsubCats = onSnapshot(collection(db, 'categories'), (snapshot) => {
      setCategories(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as VehicleCategory));
    });

    return () => {
      unsub();
      unsubBranches();
      unsubCats();
    };
  }, [partnerId]);

  const handleUpdateStatus = async (newStatus: string) => {
    try {
      await updateDoc(doc(db, 'drivers', partnerId), { 
        status: newStatus,
        updatedAt: Date.now()
      });
    } catch (err: any) {
      console.error("Error updating status inside profile:", err);
      alert("Error al actualizar estado: " + err.message);
    }
  };

  const handleSaveAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'drivers', partnerId), {
        branchIds: assignForm.branchIds,
        allowedCategories: assignForm.allowedCategories,
        allowedServiceModes: assignForm.allowedServiceModes,
        planType: assignForm.planType,
        maxNegativeBalance: Number(assignForm.maxNegativeBalance) || -10000,
        status: assignForm.status,
        updatedAt: Date.now()
      });
      showSavedToast('¡Asignaciones del conductor actualizadas correctamente!');
      setShowAssignModal(false);
    } catch (err: any) {
      console.error("Error saving assignments:", err);
      alert("Error al guardar asignación: " + err.message);
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPersonal(true);
    try {
      const fullName = `${personalForm.firstName.trim()} ${personalForm.lastName.trim()}`.trim() || 'Conductor';
      const addressObj = {
        street: personalForm.street.trim(),
        number: personalForm.number.trim(),
        city: personalForm.city.trim(),
        province: personalForm.province.trim(),
        postalCode: personalForm.postalCode.trim(),
      };
      const taxInfoObj = {
        taxIdType: personalForm.taxIdType,
        taxIdNumber: personalForm.taxIdNumber.trim(),
      };
      const bankInfoObj = {
        cbuCvu: personalForm.cbuCvu.trim(),
        alias: personalForm.alias.trim(),
        accountHolder: personalForm.accountHolder.trim() || fullName,
      };
      await updateDoc(doc(db, 'drivers', partnerId), {
        name: fullName,
        displayName: fullName,
        firstName: personalForm.firstName.trim(),
        lastName: personalForm.lastName.trim(),
        dob: personalForm.dob.trim(),
        phone: personalForm.phone.trim(),
        email: personalForm.email.trim(),
        photoUrl: personalForm.photoUrl || '',
        supervisorCode: personalForm.supervisorCode.trim(),
        address: addressObj,
        taxInfo: taxInfoObj,
        taxIdNumber: taxInfoObj.taxIdNumber,
        bankInfo: bankInfoObj,
        cbuCvu: bankInfoObj.cbuCvu,
        alias: bankInfoObj.alias,
        updatedAt: Date.now(),
      });
      await setDoc(
        doc(db, 'drivers_public', partnerId),
        { name: fullName, photoUrl: personalForm.photoUrl || '', updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
      showSavedToast('Datos personales del conductor guardados y sincronizados.');
    } catch (err: any) {
      alert('Error al guardar datos personales: ' + err.message);
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleUploadProfilePhoto = async (file: File) => {
    setUploadingKey('profilePhoto');
    try {
      const url = await uploadDriverFile(file, `drivers/${partnerId}/profile`);
      setPersonalForm((p) => ({ ...p, photoUrl: url }));
      await updateDoc(doc(db, 'drivers', partnerId), { photoUrl: url, updatedAt: Date.now() });
      await setDoc(doc(db, 'drivers_public', partnerId), { photoUrl: url, updatedAt: Date.now() }, { merge: true }).catch(() => {});
      showSavedToast('Foto de perfil actualizada.');
    } catch (err: any) {
      alert('No se pudo subir la foto de perfil: ' + err.message);
    } finally {
      setUploadingKey(null);
    }
  };

  const buildVehiclePayloads = (vf: typeof vehicleForm, existingVehicle?: DriverPartner['vehicle']) => {
    const brand = `${vf.make.trim()} ${vf.model.trim()}`.trim() || 'Vehículo Habilitado';
    const plate = vf.licensePlate.trim().toUpperCase();
    const year = Number(vf.year) || 2020;
    const color = vf.color.trim();
    const sutrappa = {
      isActive: Boolean(vf.sutrappaActive),
      licenseNumber: vf.sutrappaLicenseNumber.trim(),
      holder: vf.sutrappaHolder.trim(),
    };
    const vehicle = {
      ...(existingVehicle || {}),
      id: existingVehicle?.id && existingVehicle.id !== 'VH-none' ? existingVehicle.id : 'VH-active',
      make: vf.make.trim(),
      model: vf.model.trim(),
      year,
      color,
      licensePlate: plate,
      photoFrontUrl: vf.photoFrontUrl || '',
      photoSideUrl: vf.photoSideUrl || '',
      photo45Url: vf.photo45Url || '',
      sutrappa,
    };
    const activeVehicle = {
      id: vehicle.id,
      brand,
      plate,
      color,
      year,
      photoUrl: vf.photoFrontUrl || '',
      sutrappa,
      active: true,
    };
    return { vehicle, activeVehicle, brand, plate, color };
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVehicle(true);
    try {
      const { vehicle, activeVehicle, brand, plate, color } = buildVehiclePayloads(vehicleForm, partner?.vehicle);
      await updateDoc(doc(db, 'drivers', partnerId), {
        vehicle,
        activeVehicle,
        updatedAt: Date.now(),
      });
      await setDoc(
        doc(db, 'drivers_public', partnerId),
        {
          vehicleBrand: brand,
          vehiclePlate: plate,
          vehicleColor: color,
          vehiclePhotoUrl: vehicleForm.photoFrontUrl || '',
          updatedAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
      showSavedToast('Datos y fotos del vehículo guardados y sincronizados.');
    } catch (err: any) {
      alert('Error al guardar vehículo: ' + err.message);
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleUploadVehiclePhoto = async (field: 'photoFrontUrl' | 'photoSideUrl' | 'photo45Url', file: File) => {
    setUploadingKey(field);
    try {
      const url = await uploadDriverFile(file, `drivers/${partnerId}/vehicle`);
      const nextForm = { ...vehicleForm, [field]: url };
      setVehicleForm(nextForm);
      const { vehicle, activeVehicle } = buildVehiclePayloads(nextForm, partner?.vehicle);
      await updateDoc(doc(db, 'drivers', partnerId), { vehicle, activeVehicle, updatedAt: Date.now() });
      if (field === 'photoFrontUrl') {
        await setDoc(doc(db, 'drivers_public', partnerId), { vehiclePhotoUrl: url, updatedAt: Date.now() }, { merge: true }).catch(() => {});
      }
      showSavedToast('Foto del vehículo subida y guardada.');
    } catch (err: any) {
      alert('No se pudo subir la foto del vehículo: ' + err.message);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveVehiclePhoto = async (field: 'photoFrontUrl' | 'photoSideUrl' | 'photo45Url') => {
    const nextForm = { ...vehicleForm, [field]: '' };
    setVehicleForm(nextForm);
    const { vehicle, activeVehicle } = buildVehiclePayloads(nextForm, partner?.vehicle);
    await updateDoc(doc(db, 'drivers', partnerId), { vehicle, activeVehicle, updatedAt: Date.now() });
    if (field === 'photoFrontUrl') {
      await setDoc(doc(db, 'drivers_public', partnerId), { vehiclePhotoUrl: '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
    }
    showSavedToast('Foto quitada.');
  };

  const handleUploadDoc = async (docPath: string, file: File) => {
    setUploadingKey(docPath);
    try {
      const url = await uploadDriverFile(file, `drivers/${partnerId}/docs`);
      await updateDoc(doc(db, 'drivers', partnerId), { [docPath]: url, updatedAt: Date.now() });
      showSavedToast('Documento subido correctamente.');
    } catch (err: any) {
      alert('No se pudo subir el documento: ' + err.message);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveDoc = async (docPath: string) => {
    try {
      await updateDoc(doc(db, 'drivers', partnerId), { [docPath]: '', updatedAt: Date.now() });
      showSavedToast('Documento eliminado.');
    } catch (err: any) {
      alert('No se pudo quitar el documento: ' + err.message);
    }
  };

  const getBranchNames = (bIds?: string[]) => {
    if (!bIds || bIds.length === 0 || bIds.includes('all')) return ['🌐 Todas las Sucursales'];
    return bIds.map(id => {
      const found = branches.find(b => b.id === id);
      return found ? `📍 ${found.name}` : `📍 Sucursal #${id}`;
    });
  };

  const getCategoryNames = (catIds?: string[]) => {
    if (!catIds || catIds.length === 0) return ['🚗 Estándar'];
    return catIds.map(id => {
      const found = categories.find(c => c.id === id);
      return found ? found.name : id.toUpperCase();
    });
  };

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-50 p-6 text-sm font-medium text-slate-500">
        Cargando perfil del conductor...
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-50 p-6 gap-4">
        <p className="text-sm font-semibold text-slate-600">No se encontró el conductor ({partnerId}).</p>
        <Link href="/travelcab/drivers" className="text-xs font-bold text-tech-blue hover:underline flex items-center gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Volver a Conductores
        </Link>
      </div>
    );
  }

  const statusCfg = statusConfig[partner.status] ?? { color: 'bg-slate-100 text-slate-700', icon: <AlertCircle className="h-4 w-4" /> };

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 p-6 gap-6 overflow-y-auto">

      {/* Back + Toast */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/travelcab/drivers" className="flex w-fit items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-tech-blue transition-colors">
          <ArrowLeft className="h-4 w-4" /> Volver a Conductores
        </Link>
        {feedbackMsg && (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-700 shadow-2xs">
            <CheckCircle className="h-4 w-4" /> {feedbackMsg}
          </div>
        )}
      </div>

      {/* Profile Header */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
          {/* Avatar + Quick Photo Upload */}
          <div className="relative h-20 w-20 flex-shrink-0">
            <div className="h-20 w-20 rounded-2xl overflow-hidden border-2 border-slate-200 shadow-md">
              {partner.photoUrl
                ? <img src={partner.photoUrl} alt={partner.firstName} className="h-full w-full object-cover" />
                : <div className="flex h-full w-full items-center justify-center bg-slate-100 text-2xl font-bold text-slate-400">
                    {partner.firstName[0]}{partner.lastName[0]}
                  </div>
              }
            </div>
            <label
              title="Cambiar foto de perfil"
              className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-tech-blue text-white border-2 border-white shadow-sm hover:bg-[#071f45] transition-colors"
            >
              {uploadingKey === 'profilePhoto' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingKey === 'profilePhoto'}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadProfilePhoto(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {/* Info */}
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-tech-blue">{partner.firstName} {partner.lastName}</h1>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black ${statusCfg.color}`}>
                {statusCfg.icon} {partner.status}
              </span>
              {supervisorCode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  SUP: {supervisorCode}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400 font-mono">ID: {partner.id}</p>

            <div className="mt-3 flex flex-wrap gap-4">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600"><Phone className="h-3.5 w-3.5 text-slate-400" />{partner.phone || 'Sin teléfono'}</span>
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600"><Mail className="h-3.5 w-3.5 text-slate-400" />{partner.email}</span>
              {partner.address?.province && (
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {partner.address.city ? `${partner.address.city}, ` : ''}{partner.address.province}
                </span>
              )}
            </div>

            {/* Quick Actions (Editar / Fotos / QR / Habilitar / Suspender) */}
            <div className="mt-4 flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setActiveTab('vehicle')}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-tech-blue text-white text-xs font-black hover:bg-[#071f45] shadow-xs transition-all gap-1.5 cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" />
                Editar Datos / Fotos
              </button>

              <button
                onClick={() => setShowQrPrintModal(true)}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-black hover:bg-sky-100 shadow-xs transition-all gap-1.5 cursor-pointer"
              >
                <QrCode className="h-4 w-4 text-sky-600" />
                Imprimir QR de Ventanilla
              </button>

              <button
                onClick={() => setShowAssignModal(true)}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-vial-orange text-gray-950 text-xs font-black hover:bg-[#ff7b1a] shadow-xs transition-all gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {partner.status === 'Activo' ? 'Configurar Sucursales y Tarifas' : 'Habilitar y Asignar Tarifas'}
              </button>

              {partner.status === 'Activo' ? (
                <button
                  onClick={() => handleUpdateStatus('Suspendido')}
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 transition-all cursor-pointer"
                >
                  Suspender Conductor
                </button>
              ) : (
                <button
                  onClick={() => handleUpdateStatus('Activo')}
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-all cursor-pointer"
                >
                  Activar Conductor
                </button>
              )}
            </div>
          </div>

          {/* Quick wallet */}
          <div className="flex gap-3 sm:flex-col sm:items-end">
            <div className="rounded-2xl bg-tech-blue/5 border border-tech-blue/10 px-4 py-3 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Saldo en Billetera</p>
              <p className="text-lg font-black text-tech-blue">
                ${partner.wallet?.cashBalance.toLocaleString('es-AR', { minimumFractionDigits: 2 }) || '0,00'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Puntos Rewards</p>
              <p className="text-lg font-black text-slate-700">{partner.wallet?.pointsBalance.toLocaleString() || '0'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs w-fit">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer
                ${active ? 'bg-tech-blue text-white shadow-xs' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">

        {/* LOGISTICS & TARIFFS TAB */}
        {activeTab === 'logistics' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-black text-tech-blue uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-vial-orange" />
                  Asignación Logística y Habilitación
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Sucursales donde opera el chofer, categorías de vehículos autorizadas y esquema de liquidación.</p>
              </div>
              <button
                onClick={() => setShowAssignModal(true)}
                className="rounded-xl bg-vial-orange text-gray-950 px-4 py-2 text-xs font-black hover:bg-[#ff7b1a] transition-all shadow-xs flex items-center gap-1.5"
              >
                <ShieldCheck className="h-4 w-4" />
                Modificar Asignación
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Sucursales Asignadas */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                <h4 className="text-xs font-black uppercase text-tech-blue">🏢 Sucursal(es) Habilitadas</h4>
                <div className="flex flex-wrap gap-1.5">
                  {getBranchNames(partner.branchIds).map((b, i) => (
                    <span key={i} className="text-xs font-bold bg-white text-tech-blue border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                      {b}
                    </span>
                  ))}
                </div>
              </div>

              {/* Categorías de Servicio */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                <h4 className="text-xs font-black uppercase text-tech-blue">🏷️ Categorías de Servicio Autorizadas</h4>
                <div className="flex flex-wrap gap-1.5">
                  {getCategoryNames(partner.allowedCategories).map((c, i) => (
                    <span key={i} className="text-xs font-black uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-xl shadow-2xs">
                      {c}
                    </span>
                  ))}
                </div>
              </div>

              {/* Modalidades de Transporte */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                <h4 className="text-xs font-black uppercase text-tech-blue">🚗 Modalidades de Transporte</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(partner.allowedServiceModes || ['mu']).map((m, i) => (
                    <span key={i} className="text-xs font-bold bg-white text-slate-700 border border-slate-200 px-3 py-1.5 rounded-xl">
                      {m === 'mu' ? '🏙️ Urbana (MU)' : m === 'arc' ? '🚌 Rural Troncal (ARC)' : '✈️ Traslados Fijos'}
                    </span>
                  ))}
                </div>
              </div>

              {/* Esquema Financiero */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                <h4 className="text-xs font-black uppercase text-tech-blue">💳 Esquema Financiero</h4>
                <InfoRow label="Plan de Trabajo" value={partner.planType === 'membership' ? 'Membresía Semanal' : 'Comisión por Viaje'} />
                <InfoRow label="Límite Saldo Negativo" value={`$${Math.abs(partner.maxNegativeBalance || 10000).toLocaleString('es-AR')}`} />
              </div>

            </div>
          </div>
        )}

        {/* Personal (Editable) */}
        {activeTab === 'personal' && (
          <form onSubmit={handleSavePersonal} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-black text-tech-blue uppercase tracking-wider flex items-center gap-2">
                  <User className="h-4 w-4 text-vial-orange" />
                  Editar Datos Personales, Fiscales y Bancarios
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Se sincroniza al instante con el perfil de la app del conductor y la vista pública del pasajero.</p>
              </div>
              <button
                type="submit"
                disabled={savingPersonal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-tech-blue hover:bg-[#071f45] px-4 py-2 text-xs font-black text-white shadow-xs cursor-pointer disabled:opacity-60"
              >
                {savingPersonal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{savingPersonal ? 'Guardando...' : 'Guardar Datos Personales'}</span>
              </button>
            </div>

            {/* Foto de Perfil */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="h-16 w-16 rounded-2xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center shrink-0">
                {personalForm.photoUrl
                  ? <img src={personalForm.photoUrl} alt="Perfil" className="h-full w-full object-cover" />
                  : <User className="h-7 w-7 text-slate-300" />
                }
              </div>
              <div className="flex-1 min-w-[200px]">
                <p className="text-xs font-bold text-slate-800">Foto de Perfil del Conductor</p>
                <p className="text-[11px] text-slate-500">Se muestra al pasajero al aceptar un viaje.</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs font-bold text-tech-blue hover:bg-slate-50 cursor-pointer">
                  {uploadingKey === 'profilePhoto' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                  <span>{uploadingKey === 'profilePhoto' ? 'Subiendo...' : 'Subir / Cambiar Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingKey === 'profilePhoto'}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadProfilePhoto(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {personalForm.photoUrl && (
                  <button
                    type="button"
                    onClick={async () => {
                      setPersonalForm((p) => ({ ...p, photoUrl: '' }));
                      await updateDoc(doc(db, 'drivers', partnerId), { photoUrl: '', updatedAt: Date.now() });
                      await setDoc(doc(db, 'drivers_public', partnerId), { photoUrl: '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
                      showSavedToast('Foto de perfil quitada.');
                    }}
                    className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Quitar foto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> Identidad y Contacto</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre</label>
                    <input type="text" value={personalForm.firstName} onChange={(e) => setPersonalForm((p) => ({ ...p, firstName: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Apellido</label>
                    <input type="text" value={personalForm.lastName} onChange={(e) => setPersonalForm((p) => ({ ...p, lastName: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Teléfono</label>
                    <input type="text" value={personalForm.phone} onChange={(e) => setPersonalForm((p) => ({ ...p, phone: e.target.value }))} placeholder="+54 9 381 ..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Fecha de Nacimiento</label>
                    <input type="text" value={personalForm.dob} onChange={(e) => setPersonalForm((p) => ({ ...p, dob: e.target.value }))} placeholder="1990-01-01" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Email</label>
                    <input type="email" value={personalForm.email} onChange={(e) => setPersonalForm((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Código de Supervisor Asignado</label>
                    <input type="text" value={personalForm.supervisorCode} onChange={(e) => setPersonalForm((p) => ({ ...p, supervisorCode: e.target.value.toUpperCase() }))} placeholder="Ej: SUP-TRAVIS" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold uppercase outline-none focus:border-tech-blue" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> Domicilio</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Calle</label>
                    <input type="text" value={personalForm.street} onChange={(e) => setPersonalForm((p) => ({ ...p, street: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Altura</label>
                    <input type="text" value={personalForm.number} onChange={(e) => setPersonalForm((p) => ({ ...p, number: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Localidad</label>
                    <input type="text" value={personalForm.city} onChange={(e) => setPersonalForm((p) => ({ ...p, city: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Provincia</label>
                    <input type="text" value={personalForm.province} onChange={(e) => setPersonalForm((p) => ({ ...p, province: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Código Postal</label>
                    <input type="text" value={personalForm.postalCode} onChange={(e) => setPersonalForm((p) => ({ ...p, postalCode: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><Shield className="h-3.5 w-3.5" /> Datos Fiscales</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Tipo ID</label>
                    <select value={personalForm.taxIdType} onChange={(e) => setPersonalForm((p) => ({ ...p, taxIdType: e.target.value as 'CUIL' | 'CUIT' }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue bg-white">
                      <option value="CUIL">CUIL</option>
                      <option value="CUIT">CUIT</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Número DNI / CUIL / CUIT</label>
                    <input type="text" value={personalForm.taxIdNumber} onChange={(e) => setPersonalForm((p) => ({ ...p, taxIdNumber: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" /> Datos Bancarios (Alternativo)</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">CBU / CVU</label>
                    <input type="text" value={personalForm.cbuCvu} onChange={(e) => setPersonalForm((p) => ({ ...p, cbuCvu: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Alias</label>
                    <input type="text" value={personalForm.alias} onChange={(e) => setPersonalForm((p) => ({ ...p, alias: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Titular</label>
                    <input type="text" value={personalForm.accountHolder} onChange={(e) => setPersonalForm((p) => ({ ...p, accountHolder: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Vehicle (Editable + Fotos del Auto) */}
        {activeTab === 'vehicle' && (
          <form onSubmit={handleSaveVehicle} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-black text-tech-blue uppercase tracking-wider flex items-center gap-2">
                  <Car className="h-4 w-4 text-vial-orange" />
                  Vehículo y Fotos Oficiales
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Cargá la foto del auto, patente y datos del vehículo. Se muestran automáticamente en la app del pasajero y conductor.</p>
              </div>
              <button
                type="submit"
                disabled={savingVehicle}
                className="inline-flex items-center gap-1.5 rounded-xl bg-tech-blue hover:bg-[#071f45] px-4 py-2 text-xs font-black text-white shadow-xs cursor-pointer disabled:opacity-60"
              >
                {savingVehicle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{savingVehicle ? 'Guardando...' : 'Guardar Vehículo y Fotos'}</span>
              </button>
            </div>

            {/* Galería de Fotos del Vehículo */}
            <div>
              <h4 className="text-xs font-black uppercase tracking-wide text-slate-500 mb-3">Fotos del Vehículo</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {([
                  { key: 'photoFrontUrl', title: 'Foto Principal / Frontal', hint: 'Se muestra al pasajero al asignar viaje' },
                  { key: 'photoSideUrl', title: 'Foto Lateral', hint: 'Vista de costado / 4 puertas' },
                  { key: 'photo45Url', title: 'Foto 45° / Interior', hint: 'Verificación de estado y confort' },
                ] as const).map((slot) => {
                  const photoUrl = vehicleForm[slot.key];
                  const isBusy = uploadingKey === slot.key;
                  return (
                    <div key={slot.key} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2.5">
                      <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-200/70 border border-slate-200 flex items-center justify-center">
                        {photoUrl ? (
                          <img src={photoUrl} alt={slot.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-400">
                            <Car className="h-7 w-7" />
                            <span className="text-[11px] font-semibold">Sin foto</span>
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{slot.title}</p>
                        <p className="text-[11px] text-slate-500">{slot.hint}</p>
                      </div>
                      <div className="flex items-center gap-2 mt-auto">
                        <label className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${isBusy ? 'bg-slate-200 text-slate-400 pointer-events-none' : 'bg-tech-blue text-white hover:bg-[#071f45]'}`}>
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                          <span>{isBusy ? 'Subiendo...' : photoUrl ? 'Cambiar Foto' : 'Subir Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isBusy}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadVehiclePhoto(slot.key, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {photoUrl && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVehiclePhoto(slot.key)}
                            className="p-1.5 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Quitar foto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Datos del Vehículo & SUTRAPPA */}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><Car className="h-3.5 w-3.5" /> Datos del Vehículo</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Marca</label>
                    <input type="text" value={vehicleForm.make} onChange={(e) => setVehicleForm((p) => ({ ...p, make: e.target.value }))} placeholder="Ej: Fiat" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Modelo</label>
                    <input type="text" value={vehicleForm.model} onChange={(e) => setVehicleForm((p) => ({ ...p, model: e.target.value }))} placeholder="Ej: Cronos" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Año</label>
                    <input type="number" value={vehicleForm.year} onChange={(e) => setVehicleForm((p) => ({ ...p, year: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Color</label>
                    <input type="text" value={vehicleForm.color} onChange={(e) => setVehicleForm((p) => ({ ...p, color: e.target.value }))} placeholder="Ej: Blanco" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Patente (Dominio)</label>
                    <input type="text" value={vehicleForm.licensePlate} onChange={(e) => setVehicleForm((p) => ({ ...p, licensePlate: e.target.value.toUpperCase() }))} placeholder="Ej: AE 123 TR" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold uppercase outline-none focus:border-tech-blue" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><Star className="h-3.5 w-3.5" /> Habilitación SUTRAPPA / Taxi</h4>
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vehicleForm.sutrappaActive}
                    onChange={(e) => setVehicleForm((p) => ({ ...p, sutrappaActive: e.target.checked }))}
                  />
                  <span>Vehículo con licencia municipal SUTRAPPA activa</span>
                </label>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">N° Licencia SUTRAPPA</label>
                    <input type="text" value={vehicleForm.sutrappaLicenseNumber} onChange={(e) => setVehicleForm((p) => ({ ...p, sutrappaLicenseNumber: e.target.value }))} disabled={!vehicleForm.sutrappaActive} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue disabled:bg-slate-50 disabled:text-slate-400" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Titular de Licencia</label>
                    <input type="text" value={vehicleForm.sutrappaHolder} onChange={(e) => setVehicleForm((p) => ({ ...p, sutrappaHolder: e.target.value }))} disabled={!vehicleForm.sutrappaActive} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-tech-blue disabled:bg-slate-50 disabled:text-slate-400" />
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Docs (Subida y Reemplazo de Legajo del Chofer y Vehículo) */}
        {activeTab === 'docs' && (
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 text-xs font-black uppercase tracking-wide text-slate-500">Documentación del Conductor</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([
                  { field: 'driverLicenseUrl', label: 'Licencia de Conducir', url: partner.driverLicenseUrl },
                  { field: 'criminalRecordUrl', label: 'Certificado de Reincidencia', url: partner.criminalRecordUrl },
                  { field: 'conductCertificateUrl', label: 'Buena Conducta', url: partner.conductCertificateUrl },
                  { field: 'healthCertificateUrl', label: 'Certificado de Sanidad', url: partner.healthCertificateUrl },
                ] as const).map((item) => (
                  <DocUploadCard
                    key={item.field}
                    label={item.label}
                    url={item.url}
                    uploading={uploadingKey === item.field}
                    onSelectFile={(file) => handleUploadDoc(item.field, file)}
                    onRemove={() => handleRemoveDoc(item.field)}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-black uppercase tracking-wide text-slate-500">Documentación del Vehículo</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([
                  { field: 'vehicle.cedularFrontUrl', label: 'Cédula Verde / Azul (Frente)', url: partner.vehicle?.cedularFrontUrl },
                  { field: 'vehicle.cedularBackUrl', label: 'Cédula Verde / Azul (Dorso)', url: partner.vehicle?.cedularBackUrl },
                  { field: 'vehicle.insurancePdfUrl', label: 'Póliza de Seguro Comercial', url: partner.vehicle?.insurancePdfUrl },
                  { field: 'vehicle.rtoUrl', label: 'VTV / RTO Vigente', url: partner.vehicle?.rtoUrl },
                ] as const).map((item) => (
                  <DocUploadCard
                    key={item.field}
                    label={item.label}
                    url={item.url}
                    uploading={uploadingKey === item.field}
                    onSelectFile={(file) => handleUploadDoc(item.field, file)}
                    onRemove={() => handleRemoveDoc(item.field)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Wallet */}
        {activeTab === 'wallet' && partner.wallet && (
          <div className="space-y-6">
            {/* Balances */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl p-5 text-center bg-tech-blue shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-blue-200">Saldo Disponible</p>
                <p className="mt-1 text-3xl font-black text-white">
                  ${partner.wallet.cashBalance.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </p>
                <p className="mt-0.5 text-xs text-blue-300">ARS</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Puntos Acumulados</p>
                <p className="mt-1 text-3xl font-black text-tech-blue">{partner.wallet.pointsBalance.toLocaleString()}</p>
                <p className="mt-0.5 text-xs text-slate-400">TravelPoints</p>
              </div>
            </div>

            {/* Transaction history */}
            <div>
              <h3 className="mb-3 text-xs font-black uppercase tracking-wide text-slate-400">Últimas Transacciones</h3>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden bg-white">
                {partner.wallet.transactions?.map(tx => {
                  const cfg = txTypeConfig[tx.type as keyof typeof txTypeConfig] || { label: 'Movimiento', color: 'text-slate-600', sign: '' };
                  return (
                    <div key={tx.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50/50 transition-colors">
                      <div>
                        <p className="text-sm font-bold text-slate-700">{tx.description}</p>
                        <p className="text-xs text-slate-400">{formatDate(tx.date)} · <span className="font-bold">{cfg.label}</span></p>
                      </div>
                      <p className={`text-sm font-black ${cfg.color}`}>
                        {cfg.sign}${Math.abs(tx.amount).toLocaleString('es-AR')}
                      </p>
                    </div>
                  );
                }) || (
                  <div className="p-4 text-center text-slate-400">Sin transacciones registradas.</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Asignación Logística */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-tech-blue text-white p-6 border-b border-white/10 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-vial-orange bg-white/10 px-2.5 py-0.5 rounded-full">
                  Asignación Logística
                </span>
                <h2 className="text-xl font-black mt-1">{partner.firstName} {partner.lastName}</h2>
              </div>
              <button onClick={() => setShowAssignModal(false)} className="text-white/60 hover:text-white text-xl font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAssignments} className="p-6 space-y-5 overflow-y-auto flex-1">
              
              {/* Sucursales */}
              <div>
                <label className="block text-xs font-black uppercase text-tech-blue mb-2">1. Sucursales de Operación</label>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    onClick={() => setAssignForm(p => ({ ...p, branchIds: ['all'] }))}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                      assignForm.branchIds.includes('all') ? 'border-vial-orange bg-vial-orange/10 font-bold' : 'border-slate-200'
                    }`}
                  >
                    <input type="checkbox" checked={assignForm.branchIds.includes('all')} onChange={() => {}} />
                    <span>🌐 Todas las Sucursales</span>
                  </label>
                  {branches.map(b => {
                    const isChecked = !assignForm.branchIds.includes('all') && assignForm.branchIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        onClick={() => {
                          let next = assignForm.branchIds.filter(id => id !== 'all');
                          if (next.includes(b.id)) next = next.filter(id => id !== b.id);
                          else next.push(b.id);
                          setAssignForm(p => ({ ...p, branchIds: next.length === 0 ? ['all'] : next }));
                        }}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                          isChecked ? 'border-vial-orange bg-vial-orange/10 font-bold' : 'border-slate-200'
                        }`}
                      >
                        <input type="checkbox" checked={isChecked} onChange={() => {}} />
                        <span>📍 {b.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Categorías */}
              <div>
                <label className="block text-xs font-black uppercase text-tech-blue mb-2">2. Categorías Autorizadas</label>
                <div className="grid grid-cols-3 gap-2">
                  {categories.map(c => {
                    const isChecked = assignForm.allowedCategories.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        onClick={() => {
                          const next = isChecked
                            ? assignForm.allowedCategories.filter(id => id !== c.id)
                            : [...assignForm.allowedCategories, c.id];
                          setAssignForm(p => ({ ...p, allowedCategories: next }));
                        }}
                        className={`p-2.5 rounded-xl border text-xs cursor-pointer flex flex-col ${
                          isChecked ? 'border-indigo-600 bg-indigo-50/50 font-bold text-indigo-950' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <span>{c.name}</span>
                          <input type="checkbox" checked={isChecked} onChange={() => {}} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Esquema Financiero */}
              <div>
                <label className="block text-xs font-black uppercase text-tech-blue mb-2">3. Esquema Financiero</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignForm(p => ({ ...p, planType: 'commission' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                      assignForm.planType === 'commission' ? 'bg-tech-blue text-white border-tech-blue' : 'border-slate-200'
                    }`}
                  >
                    Comisión por Viaje
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignForm(p => ({ ...p, planType: 'membership' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                      assignForm.planType === 'membership' ? 'bg-tech-blue text-white border-tech-blue' : 'border-slate-200'
                    }`}
                  >
                    Membresía Semanal
                  </button>
                </div>
              </div>

              {/* Botones */}
              <div className="flex gap-2 justify-end pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-vial-orange px-5 py-2 text-xs font-black text-gray-950 hover:bg-[#ff7b1a]"
                >
                  Guardar Asignaciones
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal / Cartel Imprimible de Código QR para Ventanilla */}
      {showQrPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 print:p-0 print:bg-white print:static animate-fadeIn">
          <div className="w-full max-w-xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[95vh] print:max-h-none print:shadow-none print:w-full print:max-w-none print:rounded-none">
            
            {/* Modal Controls (No se imprimen) */}
            <div className="bg-slate-900 text-white p-4 border-b border-slate-800 flex justify-between items-center print:hidden">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-sky-400" />
                <span className="text-sm font-black text-white">Cartel Oficial de Ventanilla para Imprimir</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    window.open(
                      `/imprimir/qr/${encodeURIComponent(partner.id)}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-vial-orange text-gray-950 text-xs font-black hover:bg-[#ff7b1a] shadow-sm transition-all cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir Cartel
                </button>
                <button
                  onClick={() => setShowQrPrintModal(false)}
                  className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Poster Imprimible (Diseño Premium para Ventanilla de Taxi/Auto) */}
            <div className="p-8 overflow-y-auto print:p-0 print:overflow-visible bg-slate-100/60 print:bg-white flex justify-center">
              <div className="w-full max-w-md bg-white border-2 border-slate-300 rounded-3xl p-6 shadow-xl print:shadow-none print:border-4 print:border-slate-800 print:rounded-3xl flex flex-col items-center text-center relative overflow-hidden">
                
                {/* Franja Superior de Marca */}
                <div className="w-full bg-[#0B192C] text-white py-3 px-4 rounded-2xl mb-4 flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black tracking-wider text-white">TRAVEL<span className="text-[#38BDF8]">CAB</span></span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40 px-2 py-0.5 rounded-full">
                    OFICIAL
                  </span>
                </div>

                <h2 className="text-base font-black text-[#0B192C] uppercase tracking-wide">
                  Escaneá con tu celular
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5 mb-4">
                  Iniciá viaje directo con taxímetro o vinculá tu destino al instante
                </p>

                {/* Código QR Generado con Logo TravelCab al centro (ecc=H) */}
                <div className="relative inline-flex items-center justify-center p-3 bg-white border-2 border-slate-200 rounded-2xl shadow-sm mb-4">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=320x320&ecc=H&margin=6&data=${encodeURIComponent(
                      `https://www.travelapp.ar/pagar/${partner.id}`
                    )}`}
                    alt="QR Conductor"
                    className="w-56 h-56 object-contain"
                  />
                  <div className="absolute w-14 h-14 rounded-2xl bg-white p-1 shadow-md border-2 border-white flex items-center justify-center">
                    <img
                      src="/assets/favicom.png"
                      alt="TravelCab"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  </div>
                </div>

                {/* Badge con Patente y Código de Conductor */}
                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-4">
                  <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Patente / Código de Conductor</p>
                  <p className="text-2xl font-black text-[#0284C7] tracking-widest font-mono mt-0.5">
                    {partner.vehicle?.licensePlate || partner.id}
                  </p>
                </div>

                {/* Ficha del Conductor y Vehículo */}
                <div className="w-full border-t border-dashed border-slate-200 pt-3 text-left grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Conductor</span>
                    <span className="font-extrabold text-slate-800">{partner.firstName} {partner.lastName}</span>
                  </div>
                  <div className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Vehículo</span>
                    <span className="font-extrabold text-slate-800">
                      {partner.vehicle?.make || 'Auto'} {partner.vehicle?.model || ''}
                    </span>
                  </div>
                </div>

                {/* Pasos de Uso */}
                <div className="w-full mt-4 bg-sky-50/60 border border-sky-100 rounded-2xl p-3 text-left">
                  <p className="text-[11px] font-black text-sky-950 uppercase tracking-wider mb-1">
                    ¿Cómo funciona?
                  </p>
                  <ol className="text-[11px] text-sky-800 space-y-0.5 list-decimal list-inside font-medium leading-relaxed">
                    <li>Abrí la app <b>TravelApp</b> en tu celular.</li>
                    <li>Presioná el botón <b>"Escanear QR Chofer"</b>.</li>
                    <li>Apuntá tu cámara a este código para vincularte.</li>
                  </ol>
                </div>

                {/* Pie de cartel */}
                <p className="mt-3 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                  TravelApp Ecosystem • Movilidad Confiable
                </p>

              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

