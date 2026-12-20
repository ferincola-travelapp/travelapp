'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Car,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  UserPlus,
  Link2,
  Check,
  ExternalLink,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
  X,
  MessageCircle,
  MessageSquare,
  Pencil,
  AlertTriangle,
  Percent,
  Lock,
} from 'lucide-react';
import { collection, onSnapshot, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { calculateFleetSupervisorCommission } from '@/lib/commissions';

interface SupervisorRecord {
  id: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  isDriver?: boolean;
  commissionRate?: number;
  commissionBase?: string;
  commissionConfirmedAt?: number;
  commissionUpdatedAt?: number;
  contractNotes?: string;
  referralCode?: string;
  supervisorCode?: string;
  status?: string;
  isApproved?: boolean;
  hrApproved?: boolean;
  isEnabled?: boolean;
  hasAuthAccount?: boolean;
  authUid?: string;
  createdAt?: number;
}

type SupervisorStage = 'pending' | 'approved_unenabled' | 'enabled' | 'disabled';

interface ConfirmEnableState {
  mode: 'manual_create' | 'enable_existing';
  supervisor?: SupervisorRecord;
  displayName: string;
  email: string;
  originLabel: string;
  commissionInput: string;
}

const SAMPLE_FARE_ARS = 100000;
const SAMPLE_PLATFORM_FEE_PCT = 15;

function getSupervisorStage(s: SupervisorRecord): SupervisorStage {
  if (s.status === 'Suspendido' || s.status === 'Rechazado') {
    return 'disabled';
  }
  if (
    s.status === 'Aprobado' ||
    (s.hrApproved === true && (s.isEnabled === false || s.isApproved === false)) ||
    (s.isApproved === true && s.isEnabled === false)
  ) {
    return 'approved_unenabled';
  }
  if (s.status === 'Pendiente' || s.isApproved === false) {
    return 'pending';
  }
  return 'enabled';
}

function parseOptionalCommission(value: unknown): number | null {
  if (value === undefined || value === null || typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num >= 0 && num <= 100 ? num : null;
}

function getEffectiveCommission(value: unknown): number {
  return parseOptionalCommission(value) ?? 5;
}

function hasExplicitCommission(s: SupervisorRecord): boolean {
  return parseOptionalCommission(s.commissionRate) !== null;
}

function formatPct(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatArs(value: number): string {
  return Math.round(value).toLocaleString('es-AR');
}

function CommissionPreviewBox({
  rateInput,
  compact = false,
}: {
  rateInput: string;
  compact?: boolean;
}) {
  const parsed = Number(rateInput);
  const valid = rateInput.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100;
  const effectiveRate = valid ? parsed : 0;
  const sim = calculateFleetSupervisorCommission(
    SAMPLE_FARE_ARS,
    SAMPLE_PLATFORM_FEE_PCT,
    effectiveRate
  );

  return (
    <div
      className={`rounded-lg border border-sky-200/80 bg-sky-50/70 ${
        compact ? 'px-2.5 py-2 text-[10px]' : 'px-3 py-2.5 text-[11px]'
      } text-slate-700 space-y-0.5`}
    >
      <p className="font-bold text-[#0a2a5b] flex items-center gap-1">
        <Lock className="w-3 h-3 shrink-0" />
        Contrato individual · % sobre la comisión de la plataforma (solo visible en dashboard)
      </p>
      {valid ? (
        <p className="text-slate-600">
          Ej.: viaje <strong>${formatArs(SAMPLE_FARE_ARS)}</strong> → Comisión plataforma{' '}
          <strong>
            {SAMPLE_PLATFORM_FEE_PCT}% (${formatArs(sim.companyFeeAmount)})
          </strong>{' '}
          → Supervisor{' '}
          <strong className="text-emerald-700">
            {formatPct(effectiveRate)}% (${formatArs(sim.supervisorCommissionAmount)})
          </strong>
        </p>
      ) : (
        <p className="text-red-600 font-semibold">Ingresá un porcentaje válido entre 0 y 100.</p>
      )}
    </div>
  );
}

interface PartnerDriverRecord {
  id: string;
  supervisorId?: string;
  supervisorCode?: string;
}

function normalizeWhatsappPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `549${digits}`;
  }
  if (digits.startsWith('54') && !digits.startsWith('549') && digits.length === 12) {
    return `549${digits.slice(2)}`;
  }
  return digits;
}

function normalizeSmsPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

function buildDefaultShareMessage(name: string, url: string): string {
  const cleanName = name.trim();
  const greeting = cleanName ? `Hola ${cleanName}` : 'Hola';
  return `${greeting}, te compartimos el enlace privado de TravelApp / TravelCab para completar tu alta como Supervisor y que RRHH autorice tu cuenta:\n${url}`;
}

async function createManualSupervisorRecord(params: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  isDriver: boolean;
  contractNotes: string;
  mode: 'enable' | 'approve_only';
  confirmedRate: number;
}): Promise<{ id: string; code: string; fullName: string }> {
  const cleanFirst = params.firstName.trim();
  const cleanLast = params.lastName.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPhone = params.phone.trim();
  const cleanAddress = params.address.trim();
  const cleanNotes = params.contractNotes.trim();
  const fullName = `${cleanFirst} ${cleanLast}`;
  const code = `SUP-${cleanLast.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SUP'}-${Math.floor(100 + Math.random() * 900)}`;
  const now = Date.now();

  const supRef = await addDoc(collection(db, 'supervisors'), {
    firstName: cleanFirst,
    lastName: cleanLast,
    fullName,
    name: fullName,
    email: cleanEmail,
    phone: cleanPhone,
    address: cleanAddress,
    isDriver: params.isDriver,
    commissionRate: params.confirmedRate,
    commissionBase: 'platform_commission',
    ...(cleanNotes ? { contractNotes: cleanNotes } : {}),
    referralCode: code,
    supervisorCode: code,
    role: 'supervisor',
    status: params.mode === 'enable' ? 'active' : 'Aprobado',
    isApproved: params.mode === 'enable',
    hrApproved: true,
    isEnabled: params.mode === 'enable',
    source: 'hr_dashboard',
    createdAt: now,
    updatedAt: now,
  });

  if (params.isDriver) {
    await addDoc(collection(db, 'partners'), {
      firstName: cleanFirst,
      lastName: cleanLast,
      email: cleanEmail,
      phone: cleanPhone,
      address: { street: cleanAddress, number: '', city: '', province: '', postalCode: '' },
      supervisorId: supRef.id,
      supervisorCode: code,
      isSupervisorDriver: true,
      status: params.mode === 'enable' ? 'Activo' : 'Pendiente',
      createdAt: now,
      updatedAt: now,
    });
  }

  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    throw new Error('No se pudo obtener el token de autenticación para confirmar la comisión.');
  }
  const statusRes = await fetch('/api/hr/supervisor-status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      supervisorId: supRef.id,
      action: params.mode === 'enable' ? 'approve' : 'approve_only',
      commissionRate: params.confirmedRate,
    }),
  });
  const statusData = await statusRes.json().catch(() => ({}));
  if (!statusRes.ok || !statusData?.ok) {
    throw new Error(
      statusData?.error || 'No se pudo confirmar la comisión del supervisor en el servidor.'
    );
  }
  if (
    typeof statusData.commissionRate !== 'number' ||
    Math.abs(statusData.commissionRate - params.confirmedRate) > 0.001
  ) {
    throw new Error(
      `La comisión persistida (${statusData.commissionRate}%) no coincide con la confirmada (${params.confirmedRate}%).`
    );
  }

  return { id: supRef.id, code, fullName };
}

export function SupervisorsTab() {
  const [supervisors, setSupervisors] = useState<SupervisorRecord[]>([]);
  const [drivers, setDrivers] = useState<PartnerDriverRecord[]>([]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isDriver, setIsDriver] = useState(false);
  const [commission, setCommission] = useState('5');
  const [contractNotes, setContractNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal de confirmación obligatoria del % de comisión antes de habilitar
  const [confirmEnableState, setConfirmEnableState] = useState<ConfirmEnableState | null>(null);
  const [confirmEnableError, setConfirmEnableError] = useState<string | null>(null);
  const [confirmEnableBusy, setConfirmEnableBusy] = useState(false);

  // Modal de edición en tiempo real (comisión + datos de contrato/perfil)
  const [editModalSup, setEditModalSup] = useState<SupervisorRecord | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editIsDriver, setEditIsDriver] = useState(false);
  const [editCommission, setEditCommission] = useState('5');
  const [editContractNotes, setEditContractNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editCommissionInputRef = React.useRef<HTMLInputElement | null>(null);

  // Modal de compartir enlace privado por WhatsApp o SMS
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareName, setShareName] = useState('');
  const [sharePhone, setSharePhone] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [shareMessageEdited, setShareMessageEdited] = useState(false);
  const [copiedShareMsg, setCopiedShareMsg] = useState(false);
  const [copiedModalLink, setCopiedModalLink] = useState(false);

  const openShareModal = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/onboarding/supervisores`
        : 'https://www.travelapp.ar/onboarding/supervisores';
    setShareUrl(url);
    setShareName('');
    setSharePhone('');
    setShareMessage(buildDefaultShareMessage('', url));
    setShareMessageEdited(false);
    setCopiedShareMsg(false);
    setCopiedModalLink(false);
    setShareModalOpen(true);
  };

  const handleShareNameChange = (value: string) => {
    setShareName(value);
    if (!shareMessageEdited) {
      setShareMessage(buildDefaultShareMessage(value, shareUrl));
    }
  };

  const handleCopyModalLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedModalLink(true);
      setTimeout(() => setCopiedModalLink(false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  };

  const handleCopyShareMessage = async () => {
    if (!shareMessage) return;
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopiedShareMsg(true);
      setTimeout(() => setCopiedShareMsg(false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  };

  const waPhone = normalizeWhatsappPhone(sharePhone);
  const smsPhone = normalizeSmsPhone(sharePhone);
  const whatsappHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(shareMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
  const smsHref = `sms:${smsPhone}?body=${encodeURIComponent(shareMessage)}`;

  // Modal de recuperación / reseteo de contraseña desde RRHH
  const [resetModalSup, setResetModalSup] = useState<SupervisorRecord | null>(null);
  const [resetEmailLoading, setResetEmailLoading] = useState(false);
  const [resetManualLoading, setResetManualLoading] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [copiedTempPwd, setCopiedTempPwd] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openResetModal = (sup: SupervisorRecord) => {
    setResetModalSup(sup);
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setCopiedTempPwd(false);
    setResetFeedback(null);
  };

  const closeResetModal = () => {
    if (resetEmailLoading || resetManualLoading) return;
    setResetModalSup(null);
    setResetFeedback(null);
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const handleGenerateTempPassword = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let generated = '';
    const values = new Uint32Array(10);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(values);
      for (let i = 0; i < values.length; i += 1) {
        generated += alphabet[values[i] % alphabet.length];
      }
    } else {
      for (let i = 0; i < 10; i += 1) {
        generated += alphabet[Math.floor(Math.random() * alphabet.length)];
      }
    }
    setNewPassword(generated);
    setConfirmNewPassword(generated);
    setShowNewPassword(true);
    setCopiedTempPwd(false);
    setResetFeedback(null);
  };

  const handleCopyTempPassword = async () => {
    if (!newPassword) return;
    try {
      await navigator.clipboard.writeText(newPassword);
      setCopiedTempPwd(true);
      setTimeout(() => setCopiedTempPwd(false), 2000);
    } catch {
      setResetFeedback({ type: 'err', text: 'No se pudo copiar la contraseña automáticamente.' });
    }
  };

  const handleSendResetEmail = async () => {
    if (!resetModalSup) return;
    setResetEmailLoading(true);
    setResetFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/hr/supervisor-password-reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          supervisorId: resetModalSup.id,
          email: resetModalSup.email,
          mode: 'email',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setResetFeedback({
          type: 'err',
          text: data?.error || 'No se pudo enviar el correo de recuperación.',
        });
        return;
      }
      setResetFeedback({
        type: 'ok',
        text: data?.message || 'Correo de recuperación enviado correctamente.',
      });
    } catch {
      setResetFeedback({
        type: 'err',
        text: 'Error de conexión al enviar el correo de recuperación.',
      });
    } finally {
      setResetEmailLoading(false);
    }
  };

  const handleManualPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalSup) return;
    setResetFeedback(null);

    if (newPassword.length < 6) {
      setResetFeedback({
        type: 'err',
        text: 'La nueva contraseña debe tener al menos 6 caracteres.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetFeedback({
        type: 'err',
        text: 'Las contraseñas no coinciden.',
      });
      return;
    }

    setResetManualLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/hr/supervisor-password-reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          supervisorId: resetModalSup.id,
          email: resetModalSup.email,
          mode: 'manual',
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setResetFeedback({
          type: 'err',
          text: data?.error || 'No se pudo actualizar la contraseña manualmente.',
        });
        return;
      }
      setResetFeedback({
        type: 'ok',
        text: data?.message || 'Contraseña actualizada correctamente.',
      });
    } catch {
      setResetFeedback({
        type: 'err',
        text: 'Error de conexión al actualizar la contraseña.',
      });
    } finally {
      setResetManualLoading(false);
    }
  };

  const handleCopyOnboardingLink = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/onboarding/supervisores`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedbackMsg({
        type: 'err',
        text: `No se pudo copiar automáticamente. Enlace privado: ${url}`,
      });
    }
  };

  useEffect(() => {
    const unsubSup = onSnapshot(collection(db, 'supervisors'), (snap) => {
      setSupervisors(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupervisorRecord, 'id'>) })));
    });
    const unsubDrv = onSnapshot(collection(db, 'partners'), (snap) => {
      setDrivers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerDriverRecord, 'id'>) })));
    });
    return () => {
      unsubSup();
      unsubDrv();
    };
  }, []);

  const validateCommissionValue = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return Math.round(num * 100) / 100;
  };

  const resetCreateForm = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setAddress('');
    setIsDriver(false);
    setCommission('5');
    setContractNotes('');
  };

  const persistManualSupervisor = async (
    mode: 'enable' | 'approve_only',
    confirmedRate: number
  ) => {
    const { fullName } = await createManualSupervisorRecord({
      firstName,
      lastName,
      email,
      phone,
      address,
      isDriver,
      contractNotes,
      mode,
      confirmedRate,
    });

    resetCreateForm();
    setFeedbackMsg({
      type: 'ok',
      text:
        mode === 'enable'
          ? `Supervisor "${fullName}" dado de alta y habilitado con ${formatPct(confirmedRate)}% sobre la comisión de la plataforma.`
          : `Supervisor "${fullName}" guardado como aprobado (sin habilitar) con ${formatPct(confirmedRate)}% sobre la comisión de la plataforma.`,
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg(null);
    if (!firstName.trim() || !lastName.trim() || !email.trim()) return;
    const validRate = validateCommissionValue(commission);
    if (validRate === null) {
      setFeedbackMsg({
        type: 'err',
        text: 'Ingresá un porcentaje de comisión válido entre 0 y 100.',
      });
      return;
    }

    setConfirmEnableError(null);
    setConfirmEnableState({
      mode: 'manual_create',
      displayName: `${firstName.trim()} ${lastName.trim()}`,
      email: email.trim().toLowerCase(),
      originLabel: 'Alta manual desde RRHH',
      commissionInput: formatPct(validRate),
    });
  };

  const handleCreateApprovedOnly = async () => {
    setFeedbackMsg(null);
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setFeedbackMsg({
        type: 'err',
        text: 'Completá al menos nombre, apellido y correo electrónico para guardar el supervisor aprobado.',
      });
      return;
    }
    const validRate = validateCommissionValue(commission);
    if (validRate === null) {
      setFeedbackMsg({
        type: 'err',
        text: 'Ingresá un porcentaje de comisión válido entre 0 y 100.',
      });
      return;
    }

    setSaving(true);
    try {
      await persistManualSupervisor('approve_only', validRate);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el supervisor como aprobado.';
      setFeedbackMsg({
        type: 'err',
        text: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const openConfirmEnableModal = (sup: SupervisorRecord, originLabel: string) => {
    const supName =
      sup.fullName || `${sup.firstName || ''} ${sup.lastName || ''}`.trim() || sup.email || 'Supervisor';
    const currentRate = getEffectiveCommission(sup.commissionRate);
    setConfirmEnableError(null);
    setConfirmEnableState({
      mode: 'enable_existing',
      supervisor: sup,
      displayName: supName,
      email: sup.email || '',
      originLabel,
      commissionInput: formatPct(currentRate),
    });
  };

  const closeConfirmEnableModal = () => {
    if (confirmEnableBusy) return;
    setConfirmEnableState(null);
    setConfirmEnableError(null);
  };

  const handleConfirmEnableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmEnableState) return;
    const validRate = validateCommissionValue(confirmEnableState.commissionInput);
    if (validRate === null) {
      setConfirmEnableError('Ingresá un porcentaje de comisión válido entre 0 y 100.');
      return;
    }

    setConfirmEnableBusy(true);
    setConfirmEnableError(null);
    try {
      if (confirmEnableState.mode === 'manual_create') {
        await persistManualSupervisor('enable', validRate);
        setConfirmEnableState(null);
        return;
      }

      const target = confirmEnableState.supervisor;
      if (!target) return;
      const ok = await handleSetSupervisorStatus(target, 'approve', validRate);
      if (ok) {
        setConfirmEnableState(null);
      } else {
        setConfirmEnableError('No se pudo habilitar el supervisor. Intentá nuevamente.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error de conexión al habilitar el supervisor.';
      setConfirmEnableError(msg);
    } finally {
      setConfirmEnableBusy(false);
    }
  };

  const openEditModal = (sup: SupervisorRecord, focusCommission = false) => {
    const fallbackFull = String(sup.fullName || sup.name || '').trim();
    const parts = fallbackFull ? fallbackFull.split(/\s+/) : [];
    setEditModalSup(sup);
    setEditFirstName(sup.firstName || parts[0] || '');
    setEditLastName(sup.lastName || parts.slice(1).join(' ') || '');
    setEditEmail(sup.email || '');
    setEditPhone(sup.phone || '');
    setEditAddress(sup.address || '');
    setEditIsDriver(Boolean(sup.isDriver));
    setEditCommission(formatPct(getEffectiveCommission(sup.commissionRate)));
    setEditContractNotes(sup.contractNotes || '');
    setEditError(null);
    if (focusCommission) {
      setTimeout(() => editCommissionInputRef.current?.focus(), 60);
    }
  };

  const closeEditModal = () => {
    if (editSaving) return;
    setEditModalSup(null);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalSup) return;
    setEditError(null);

    const validRate = validateCommissionValue(editCommission);
    if (validRate === null) {
      setEditError('El porcentaje de comisión debe estar entre 0 y 100.');
      return;
    }
    if (!editFirstName.trim() || !editLastName.trim()) {
      setEditError('Nombre y apellido son obligatorios.');
      return;
    }

    setEditSaving(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const hasLinkedAuth = Boolean(editModalSup.hasAuthAccount || editModalSup.authUid);
      const res = await fetch('/api/hr/supervisor-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          supervisorId: editModalSup.id,
          firstName: editFirstName.trim(),
          lastName: editLastName.trim(),
          ...(hasLinkedAuth ? {} : { email: editEmail.trim().toLowerCase() }),
          phone: editPhone.trim(),
          address: editAddress.trim(),
          isDriver: editIsDriver,
          commissionRate: validRate,
          contractNotes: editContractNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setEditError(data?.error || 'No se pudieron guardar los cambios del supervisor.');
        return;
      }

      setFeedbackMsg({
        type: 'ok',
        text: `Cambios guardados en tiempo real para "${editFirstName.trim()} ${editLastName.trim()}" (${formatPct(validRate)}% sobre comisión plataforma).`,
      });
      setEditModalSup(null);
    } catch {
      setEditError('Error de conexión al guardar los cambios.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleSetSupervisorStatus = async (
    sup: SupervisorRecord,
    action: 'approve' | 'approve_only' | 'reject',
    commissionRate?: number
  ): Promise<boolean> => {
    setUpdatingId(sup.id);
    setFeedbackMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/hr/supervisor-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          supervisorId: sup.id,
          action,
          ...(commissionRate !== undefined ? { commissionRate } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setFeedbackMsg({
          type: 'err',
          text: data?.error || 'No se pudo actualizar el estado del supervisor.',
        });
        return false;
      }
      if (
        commissionRate !== undefined &&
        (typeof data?.commissionRate !== 'number' ||
          Math.abs(data.commissionRate - commissionRate) > 0.001)
      ) {
        setFeedbackMsg({
          type: 'err',
          text: `Error de verificación: la comisión guardada (${data?.commissionRate}%) no coincide con la confirmada (${commissionRate}%).`,
        });
        return false;
      }
      const supName = sup.fullName || `${sup.firstName || ''} ${sup.lastName || ''}`.trim() || sup.email;
      const effectivePct =
        typeof data?.commissionRate === 'number'
          ? formatPct(data.commissionRate)
          : formatPct(getEffectiveCommission(sup.commissionRate));
      setFeedbackMsg({
        type: 'ok',
        text:
          action === 'approve'
            ? `Supervisor "${supName}" habilitado correctamente (${effectivePct}% sobre comisión plataforma).`
            : action === 'approve_only'
              ? `Supervisor "${supName}" aprobado sin habilitar. Podés editar su comisión y datos antes de habilitarlo.`
              : `Supervisor "${supName}" deshabilitado / solicitud rechazada.`,
      });
      return true;
    } catch {
      setFeedbackMsg({
        type: 'err',
        text: 'Error de conexión al actualizar el supervisor.',
      });
      return false;
    } finally {
      setUpdatingId(null);
    }
  };

  const sortedSupervisors = [...supervisors].sort(
    (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
  );
  const pendingSupervisors = sortedSupervisors.filter((s) => getSupervisorStage(s) === 'pending');
  const approvedNotEnabledSupervisors = sortedSupervisors.filter(
    (s) => getSupervisorStage(s) === 'approved_unenabled'
  );
  const otherSupervisors = sortedSupervisors.filter((s) => {
    const stage = getSupervisorStage(s);
    return stage === 'enabled' || stage === 'disabled';
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0a2a5b]">Gestión de Supervisores</h2>
          <p className="text-xs text-slate-500">
            Alta, solicitudes de onboarding web y habilitación de supervisores para gestionar flota y comisiones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openShareModal}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-full cursor-pointer transition-colors"
            title="Enviar enlace privado por WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={openShareModal}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0a2a5b] bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-1.5 rounded-full cursor-pointer transition-colors"
            title="Enviar enlace privado por SMS"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            SMS
          </button>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyOnboardingLink}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0a2a5b] bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-full cursor-pointer transition-colors"
              title="Copiar enlace privado de onboarding para supervisores"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-[#0a2a5b]" />
              )}
              {copiedLink ? '¡Enlace copiado!' : 'Copiar enlace'}
            </button>
            <a
              href="/onboarding/supervisores"
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir landing privada de onboarding en nueva pestaña"
              className="inline-flex items-center justify-center p-1.5 rounded-full text-slate-500 hover:text-[#0a2a5b] bg-white hover:bg-slate-50 border border-slate-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          {pendingSupervisors.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 px-3 py-1 rounded-full">
              <Clock className="w-3.5 h-3.5" />
              {pendingSupervisors.length} pendiente{pendingSupervisors.length === 1 ? '' : 's'}
            </span>
          )}
          {approvedNotEnabledSupervisors.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-800 bg-indigo-100 border border-indigo-300 px-3 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              {approvedNotEnabledSupervisors.length} aprobado{approvedNotEnabledSupervisors.length === 1 ? '' : 's'} sin habilitar
            </span>
          )}
          <span className="text-xs font-bold text-[#0a2a5b] bg-[#0a2a5b]/5 px-3 py-1 rounded-full w-fit">
            {supervisors.length} supervisores
          </span>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            feedbackMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedbackMsg.text}
        </div>
      )}

      {/* Solicitudes Pendientes desde Landing privada /onboarding/supervisores */}
      {pendingSupervisors.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-amber-700" />
              <div>
                <h3 className="text-sm font-black text-[#0a2a5b]">
                  Solicitudes Pendientes de Aprobación (Onboarding Privado)
                </h3>
                <p className="text-[11px] text-slate-600">
                  Postulantes registrados desde /onboarding/supervisores aguardando aprobación de RRHH.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {pendingSupervisors.map((s) => {
              const isBusy = updatingId === s.id;
              const reqDate = s.createdAt
                ? new Date(s.createdAt).toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })
                : '';
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-amber-200 bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Pendiente RRHH
                        </span>
                        {(s.hasAuthAccount || s.authUid) && (
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                            Cuenta creada
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-black text-[#0a2a5b]">
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Código prov.: {s.referralCode || s.supervisorCode || s.id.slice(0, 8)}
                        {reqDate ? ` · ${reqDate}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'supervisors', s.id))}
                      title="Eliminar solicitud"
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3 h-3 shrink-0" /> {s.email}
                    </p>
                    {s.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 shrink-0" /> {s.phone}
                      </p>
                    )}
                    {s.address && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 shrink-0" /> {s.address}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5">
                      <span className="text-[11px] font-bold text-[#0a2a5b]">
                        Comisión: {formatPct(getEffectiveCommission(s.commissionRate))}%{' '}
                        <span className="font-normal text-slate-500">
                          {hasExplicitCommission(s) ? 's/ com. plat.' : '(sin configurar · default 5%)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(s, true)}
                        title="Editar comisión individual (solo visible en dashboard)"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0a2a5b] hover:underline cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar %
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openConfirmEnableModal(s, 'Onboarding privado')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? 'Guardando...' : 'Habilitar'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetSupervisorStatus(s, 'approve_only')}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Aprobar s/ hab.
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[#0a2a5b] hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetSupervisorStatus(s, 'reject')}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3 h-3" />
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={() => openResetModal(s)}
                        title="Recuperar o resetear contraseña"
                        className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[#0a2a5b] hover:bg-slate-50 text-xs font-bold cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Supervisores Aprobados pero aún NO Habilitados (editables antes de habilitar) */}
      {approvedNotEnabledSupervisors.length > 0 && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-700" />
              <div>
                <h3 className="text-sm font-black text-[#0a2a5b]">
                  Aprobados Pendientes de Habilitación
                </h3>
                <p className="text-[11px] text-slate-600">
                  Podés editar datos personales y comisión individual antes de habilitar el acceso operativo.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {approvedNotEnabledSupervisors.map((s) => {
              const isBusy = updatingId === s.id;
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-indigo-200 bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          Aprobado · Sin habilitar
                        </span>
                        {(s.hasAuthAccount || s.authUid) && (
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                            Cuenta creada
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-black text-[#0a2a5b]">
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Código: {s.referralCode || s.supervisorCode || s.id.slice(0, 8)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'supervisors', s.id))}
                      title="Eliminar registro"
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3 h-3 shrink-0" /> {s.email}
                    </p>
                    {s.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 shrink-0" /> {s.phone}
                      </p>
                    )}
                    {s.address && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 shrink-0" /> {s.address}
                      </p>
                    )}
                    {s.contractNotes && (
                      <p className="text-[10px] italic text-slate-500 bg-slate-50 border border-slate-100 rounded-md px-2 py-1">
                        {s.contractNotes}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-indigo-50/60 border border-indigo-100 px-2.5 py-1.5">
                      <span className="text-[11px] font-bold text-[#0a2a5b]">
                        Comisión: {formatPct(getEffectiveCommission(s.commissionRate))}%{' '}
                        <span className="font-normal text-slate-500">
                          {hasExplicitCommission(s) ? 's/ com. plat.' : '(sin configurar · default 5%)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(s, true)}
                        title="Editar comisión individual"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar %
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openConfirmEnableModal(s, 'Aprobado sin habilitar')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? 'Guardando...' : 'Habilitar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-indigo-200 bg-white text-[#0a2a5b] hover:bg-indigo-50 text-xs font-bold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openResetModal(s)}
                        title="Recuperar o resetear contraseña"
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[#0a2a5b] hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        Clave
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetSupervisorStatus(s, 'reject')}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3 h-3" />
                        Deshabilitar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Formulario de Alta */}
      <form onSubmit={handleCreate} className="bg-white/80 border border-slate-200/90 rounded-xl p-5 space-y-4">
        <p className="text-xs font-bold text-[#0a2a5b]">Formulario de Alta de Supervisor</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Nombre"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Apellido"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Correo electrónico"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Teléfono"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Domicilio"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              placeholder="Comisión %"
              min="0"
              max="100"
              step="0.01"
              required
              className="w-24 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
            />
            <span className="text-[11px] font-semibold text-slate-600 leading-tight">
              % sobre comisión plataforma <span className="text-slate-400">(solo dashboard)</span>
            </span>
          </div>
          <input
            type="text"
            value={contractNotes}
            onChange={(e) => setContractNotes(e.target.value)}
            placeholder="Notas de contrato individual (opcional)"
            className="sm:col-span-2 lg:col-span-3 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium outline-none focus:border-[#0a2a5b]"
          />
        </div>

        <CommissionPreviewBox rateInput={commission} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {/* Switch ¿Es conductor? SI / NO */}
          <label className="inline-flex items-center gap-3 cursor-pointer select-none">
            <span className="text-xs font-bold text-[#0a2a5b]">¿Es conductor?</span>
            <button
              type="button"
              role="switch"
              aria-checked={isDriver}
              onClick={() => setIsDriver((v) => !v)}
              className={`relative inline-flex h-6 w-12 items-center rounded-full transition-colors cursor-pointer ${
                isDriver ? 'bg-[#0a2a5b]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isDriver ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-xs font-bold text-slate-700">{isDriver ? 'SÍ' : 'NO'}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleCreateApprovedOnly}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              Guardar Aprobado (sin habilitar)
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" /> {saving ? 'Guardando...' : 'Dar de Alta y Habilitar'}
            </button>
          </div>
        </div>
      </form>

      {/* Listado de Supervisores */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {otherSupervisors.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            {pendingSupervisors.length > 0 || approvedNotEnabledSupervisors.length > 0
              ? 'No hay otros supervisores habilitados o suspendidos aún.'
              : 'Sin supervisores registrados.'}
          </div>
        ) : (
          otherSupervisors.map((s) => {
            const linkedCount = drivers.filter(
              (d) => d.supervisorId === s.id || (s.referralCode && d.supervisorCode === s.referralCode)
            ).length;
            const isDisabled = getSupervisorStage(s) === 'disabled';
            const isBusy = updatingId === s.id;
            return (
              <div key={s.id} className="rounded-xl border border-slate-200/90 bg-white/80 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0a2a5b] shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[#0a2a5b]">
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Código: {s.referralCode || s.supervisorCode || s.id.slice(0, 8)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isDisabled
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isDisabled ? 'No habilitado' : 'Habilitado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'supervisors', s.id))}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 space-y-1">
                  <p className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> {s.email}</p>
                  {s.phone && <p className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> {s.phone}</p>}
                  {s.address && <p className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /> {s.address}</p>}
                  {s.contractNotes && (
                    <p className="text-[10px] italic text-slate-500 bg-slate-50 border border-slate-100 rounded-md px-2 py-1">
                      {s.contractNotes}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-[11px] gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#0a2a5b]">
                        Comisión: {formatPct(getEffectiveCommission(s.commissionRate))}%{' '}
                        <span className="font-normal text-slate-500">
                          {hasExplicitCommission(s) ? 's/ com.' : '(sin configurar · default 5%)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(s, true)}
                        title="Editar comisión individual en tiempo real"
                        className="p-1 rounded-md text-[#0a2a5b] hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                      <Car className="w-3.5 h-3.5 text-[#0a2a5b]" />
                      {linkedCount} cond. {s.isDriver ? '· También conduce' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      title="Editar supervisor y comisión individual"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 bg-white text-[#0a2a5b] hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => openResetModal(s)}
                      title="Recuperar o resetear contraseña"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 bg-white text-[#0a2a5b] hover:bg-slate-50 cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      Clave
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        isDisabled
                          ? openConfirmEnableModal(s, 'Supervisor no habilitado')
                          : handleSetSupervisorStatus(s, 'reject')
                      }
                      className={`flex-1 inline-flex items-center justify-center px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-60 ${
                        isDisabled
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      }`}
                    >
                      {isBusy ? '...' : isDisabled ? 'Habilitar' : 'Deshabilitar'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal de Compartir Formulario Privado por WhatsApp o SMS */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="share-modal-title" className="text-sm font-black text-[#0a2a5b]">
                    Compartir formulario de onboarding
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Enviá el enlace privado por WhatsApp o SMS a un supervisor.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                aria-label="Cerrar"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Enlace privado
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-700 outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyModalLink}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-[#0a2a5b] cursor-pointer shrink-0"
                >
                  {copiedModalLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="share-sup-name"
                  className="block text-[11px] font-bold text-slate-600"
                >
                  Nombre (opcional)
                </label>
                <input
                  id="share-sup-name"
                  type="text"
                  value={shareName}
                  onChange={(e) => handleShareNameChange(e.target.value)}
                  placeholder="Ej: Carlos"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="share-sup-phone"
                  className="block text-[11px] font-bold text-slate-600"
                >
                  Teléfono (opcional)
                </label>
                <input
                  id="share-sup-phone"
                  type="tel"
                  value={sharePhone}
                  onChange={(e) => setSharePhone(e.target.value)}
                  placeholder="+54 9 381 123 4567"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500 -mt-2">
              Si dejás el teléfono vacío, vas a poder elegir el contacto al abrir WhatsApp o SMS.
            </p>

            <div className="space-y-1">
              <label
                htmlFor="share-sup-message"
                className="block text-[11px] font-bold text-slate-600"
              >
                Mensaje a enviar
              </label>
              <textarea
                id="share-sup-message"
                rows={4}
                value={shareMessage}
                onChange={(e) => {
                  setShareMessageEdited(true);
                  setShareMessage(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none focus:border-[#0a2a5b] resize-none leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar por WhatsApp
              </a>
              <a
                href={smsHref}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#0d3573] text-white text-xs font-bold transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                Enviar por SMS
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopyShareMessage}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#0a2a5b] cursor-pointer transition-colors"
            >
              {copiedShareMsg ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ¡Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar mensaje completo
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Modal de Confirmación Obligatoria de Comisión antes de Habilitar */}
      {confirmEnableState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-enable-title"
        >
          <form
            onSubmit={handleConfirmEnableSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="confirm-enable-title" className="text-sm font-black text-[#0a2a5b]">
                    Confirmar comisión antes de habilitar
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {confirmEnableState.originLabel} · {confirmEnableState.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeConfirmEnableModal}
                aria-label="Cerrar"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 space-y-1">
              <p className="text-xs font-black text-[#0a2a5b]">
                ¿Estás seguro del porcentaje de comisión para habilitar a {confirmEnableState.displayName}?
              </p>
              <p className="text-[11px] text-amber-900/90 leading-relaxed">
                La comisión corresponde al <strong>porcentaje sobre la comisión de la plataforma</strong> (contrato individual) y <strong>solo se visualiza desde este dashboard</strong>.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="confirm-enable-commission"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                Porcentaje sobre comisión de la plataforma (%)
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="confirm-enable-commission"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    value={confirmEnableState.commissionInput}
                    onChange={(e) =>
                      setConfirmEnableState((prev) =>
                        prev ? { ...prev, commissionInput: e.target.value } : prev
                      )
                    }
                    className="w-full pl-3 pr-9 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-black text-[#0a2a5b] outline-none focus:border-[#0a2a5b]"
                  />
                  <Percent className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>
              <CommissionPreviewBox rateInput={confirmEnableState.commissionInput} compact />
            </div>

            {confirmEnableError && (
              <div className="rounded-xl px-3.5 py-2 text-xs font-semibold border bg-red-50 border-red-200 text-red-700">
                {confirmEnableError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={confirmEnableBusy}
                onClick={closeConfirmEnableModal}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={confirmEnableBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {confirmEnableBusy ? 'Habilitando...' : 'Confirmar y Habilitar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Edición en Tiempo Real de Supervisor y Comisión Individual */}
      {editModalSup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-sup-title"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#0a2a5b]/5 border border-[#0a2a5b]/15 text-[#0a2a5b]">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="edit-sup-title" className="text-sm font-black text-[#0a2a5b]">
                    Editar Supervisor y Comisión Individual
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Estado actual:{' '}
                    <strong className="text-[#0a2a5b]">
                      {(() => {
                        const st = getSupervisorStage(editModalSup);
                        if (st === 'pending') return 'Pendiente de revisión';
                        if (st === 'approved_unenabled') return 'Aprobado (sin habilitar)';
                        if (st === 'disabled') return 'No habilitado / Suspendido';
                        return 'Habilitado';
                      })()}
                    </strong>
                    {' · '}Actualización en tiempo real
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Cerrar"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="rounded-xl px-3.5 py-2.5 text-xs font-semibold border bg-red-50 border-red-200 text-red-700">
                {editError}
              </div>
            )}

            {/* Bloque destacado de Comisión Individual */}
            <div className="rounded-xl border-2 border-[#0a2a5b]/15 bg-slate-50/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="edit-sup-commission"
                  className="text-xs font-black text-[#0a2a5b]"
                >
                  Comisión Individual (% sobre comisión plataforma)
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  <Lock className="w-2.5 h-2.5" />
                  Solo dashboard
                </span>
              </div>
              <div className="relative">
                <input
                  ref={editCommissionInputRef}
                  id="edit-sup-commission"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  required
                  value={editCommission}
                  onChange={(e) => setEditCommission(e.target.value)}
                  className="w-full pl-3 pr-9 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-black text-[#0a2a5b] outline-none focus:border-[#0a2a5b]"
                />
                <Percent className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
              <CommissionPreviewBox rateInput={editCommission} compact />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Nombre</label>
                <input
                  type="text"
                  required
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Apellido</label>
                <input
                  type="text"
                  required
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editModalSup.hasAuthAccount || editModalSup.authUid)}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b] disabled:bg-slate-100 disabled:text-slate-500"
                />
                {(editModalSup.hasAuthAccount || editModalSup.authUid) && (
                  <p className="text-[10px] text-slate-500">
                    El correo no se edita porque ya está vinculado a una cuenta de acceso.
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Teléfono</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Domicilio</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600">
                  Notas de contrato individual (solo dashboard)
                </label>
                <textarea
                  rows={2}
                  value={editContractNotes}
                  onChange={(e) => setEditContractNotes(e.target.value)}
                  placeholder="Ej.: Acuerdo trimestral, condiciones especiales..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium outline-none focus:border-[#0a2a5b] resize-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-3 cursor-pointer select-none">
              <span className="text-xs font-bold text-[#0a2a5b]">¿Es conductor?</span>
              <button
                type="button"
                role="switch"
                aria-checked={editIsDriver}
                onClick={() => setEditIsDriver((v) => !v)}
                className={`relative inline-flex h-6 w-12 items-center rounded-full transition-colors cursor-pointer ${
                  editIsDriver ? 'bg-[#0a2a5b]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    editIsDriver ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
              <span className="text-xs font-bold text-slate-700">{editIsDriver ? 'SÍ' : 'NO'}</span>
            </label>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={editSaving}
                onClick={closeEditModal}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {editSaving ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Recuperación / Reseteo de Contraseña */}
      {resetModalSup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#0a2a5b]/5 border border-[#0a2a5b]/15 text-[#0a2a5b]">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="reset-modal-title" className="text-sm font-black text-[#0a2a5b]">
                    Resetear contraseña
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {resetModalSup.fullName || `${resetModalSup.firstName || ''} ${resetModalSup.lastName || ''}`.trim()}{' '}
                    &middot; {resetModalSup.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeResetModal}
                aria-label="Cerrar"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetFeedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                  resetFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {resetFeedback.text}
              </div>
            )}

            {/* Bloque 1: Automático por correo */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-[#0a2a5b]">
                  1. Recuperación automática por correo
                </p>
                <p className="text-[11px] text-slate-600">
                  Envía un enlace de Firebase al correo del supervisor para que elija su nueva clave.
                </p>
              </div>
              <button
                type="button"
                disabled={resetEmailLoading || resetManualLoading}
                onClick={handleSendResetEmail}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0a2a5b] hover:bg-[#0d3573] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Mail className="w-3.5 h-3.5" />
                {resetEmailLoading ? 'Enviando correo...' : 'Enviar correo de recuperación'}
              </button>
            </div>

            {/* Bloque 2: Manual desde RRHH */}
            <form
              onSubmit={handleManualPasswordReset}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0a2a5b]">
                    2. Reseteo manual (asignar nueva clave)
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Define una contraseña temporal directamente desde RRHH.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateTempPassword}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-bold text-[#0a2a5b] hover:bg-slate-100 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Generar
                </button>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nueva contraseña (mín. 6 caract.)"
                    minLength={6}
                    required
                    className="w-full pl-3 pr-16 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {newPassword && (
                      <button
                        type="button"
                        onClick={handleCopyTempPassword}
                        title="Copiar contraseña"
                        className="p-1 text-slate-400 hover:text-[#0a2a5b] cursor-pointer"
                      >
                        {copiedTempPwd ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      title={showNewPassword ? 'Ocultar' : 'Mostrar'}
                      className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Repetir nueva contraseña"
                  minLength={6}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-[#0a2a5b]"
                />
              </div>

              <button
                type="submit"
                disabled={resetManualLoading || resetEmailLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0a2a5b] text-[#0a2a5b] bg-white hover:bg-[#0a2a5b] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {resetManualLoading ? 'Guardando...' : 'Guardar nueva contraseña'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
