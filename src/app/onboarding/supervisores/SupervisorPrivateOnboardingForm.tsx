'use client';

import React, { useState } from 'react';
import {
  User,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  Clock,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '@/lib/firebase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SubmittedResult {
  fullName: string;
  email: string;
  phone: string;
  message: string;
  alreadyActive: boolean;
}

export function SupervisorPrivateOnboardingForm() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emailConflict, setEmailConflict] = useState(false);
  const [result, setResult] = useState<SubmittedResult | null>(null);

  // Modo recuperación automática de contraseña
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState('');
  const [recoveryError, setRecoveryError] = useState('');

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const openRecoveryMode = () => {
    setRecoveryEmail(email.trim().toLowerCase());
    setRecoverySuccess('');
    setRecoveryError('');
    setIsRecoveryMode(true);
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    setRecoverySuccess('');

    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setRecoveryError('Ingresá un correo electrónico válido.');
      return;
    }

    setRecoveryLoading(true);
    try {
      auth.languageCode = 'es';
      await sendPasswordResetEmail(auth, cleanEmail);
      setRecoverySuccess(
        `Te enviamos un correo a ${cleanEmail} con el enlace para crear una nueva contraseña. Revisá también tu carpeta de Spam.`
      );
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/user-not-found') {
        setRecoveryError('No encontramos una cuenta registrada con ese correo.');
      } else if (code === 'auth/invalid-email') {
        setRecoveryError('El correo electrónico ingresado no es válido.');
      } else if (code === 'auth/too-many-requests') {
        setRecoveryError(
          'Demasiados intentos. Esperá unos minutos antes de volver a intentarlo.'
        );
      } else {
        setRecoveryError(
          'No se pudo enviar el correo de recuperación. Verificá tu conexión o contactá a RRHH.'
        );
      }
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setEmailConflict(false);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanFirst.length < 2) {
      setErrorMsg('Ingresá tu nombre (mínimo 2 caracteres).');
      return;
    }
    if (cleanLast.length < 2) {
      setErrorMsg('Ingresá tu apellido (mínimo 2 caracteres).');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg('Ingresá un número de teléfono válido.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setErrorMsg('Ingresá un correo electrónico válido.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/hr/supervisor-onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          phone: cleanPhone,
          email: cleanEmail,
          password,
          confirmPassword,
          source: 'landing_onboarding_supervisores',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        if (res.status === 409) {
          setEmailConflict(true);
        }
        setErrorMsg(
          data?.error || 'No pudimos registrar tu solicitud. Intentá nuevamente.'
        );
        return;
      }

      setResult({
        fullName: `${cleanFirst} ${cleanLast}`.trim(),
        email: cleanEmail,
        phone: cleanPhone,
        message:
          data?.message ||
          'Tu solicitud quedó registrada y pendiente de aprobación por RRHH.',
        alreadyActive: Boolean(data?.alreadyActive),
      });
      setFirstName('');
      setLastName('');
      setPhone('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
    } catch {
      setErrorMsg('Error de conexión al enviar tus datos. Verificá tu red.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isRecoveryMode) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-3 text-xs text-sky-900">
          <KeyRound className="w-4 h-4 text-[#0a2a5b] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Ingresá tu correo electrónico registrado y te enviaremos un enlace
            automático para restablecer tu contraseña.
          </p>
        </div>

        {recoveryError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs font-semibold text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{recoveryError}</span>
          </div>
        )}

        {recoverySuccess && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{recoverySuccess}</span>
          </div>
        )}

        <form onSubmit={handleRecoverySubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="sup-recovery-email"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="sup-recovery-email"
                name="recoveryEmail"
                type="email"
                autoComplete="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={recoveryLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#0a2a5b] hover:bg-[#0d3573] text-white font-extrabold text-sm shadow-lg shadow-[#0a2a5b]/20 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
          >
            {recoveryLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Enviando correo...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Enviar correo de recuperación</span>
              </>
            )}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setIsRecoveryMode(false)}
          className="w-full inline-flex items-center justify-center gap-1.5 pt-2 text-xs font-bold text-[#0a2a5b] hover:text-[#0d3573] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver al formulario de alta</span>
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="space-y-5 text-center py-2">
        <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider border ${
              result.alreadyActive
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {result.alreadyActive ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Supervisor Autorizado
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5" />
                Pendiente de autorización
              </>
            )}
          </span>

          <h2 className="text-xl font-black text-[#0a2a5b]">
            {result.alreadyActive
              ? 'Tu cuenta ya está autorizada'
              : '¡Solicitud enviada a RRHH!'}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            {result.alreadyActive
              ? result.message
              : 'Recibimos tus datos correctamente. Cuando el equipo de RRHH apruebe tu solicitud, podrás ingresar con tu correo electrónico y la contraseña que registraste.'}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left text-xs text-slate-600 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-500">Nombre completo</span>
            <strong className="text-[#0a2a5b] text-right">{result.fullName}</strong>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
            <span className="font-semibold text-slate-500">Correo electrónico</span>
            <strong className="text-[#0a2a5b] text-right break-all">{result.email}</strong>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
            <span className="font-semibold text-slate-500">Teléfono</span>
            <strong className="text-[#0a2a5b] text-right">{result.phone}</strong>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
            <span className="font-semibold text-slate-500">Estado</span>
            <strong
              className={
                result.alreadyActive ? 'text-emerald-700' : 'text-amber-700'
              }
            >
              {result.alreadyActive ? 'Autorizado' : 'Pendiente de autorización'}
            </strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs font-semibold text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span>{errorMsg}</span>
            {emailConflict && (
              <div>
                <button
                  type="button"
                  onClick={openRecoveryMode}
                  className="underline font-bold text-[#0a2a5b] hover:text-[#0d3573] cursor-pointer"
                >
                  Recuperar contraseña
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="sup-first-name"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
          >
            Nombre
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="sup-first-name"
              name="firstName"
              type="text"
              autoComplete="given-name"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Ej: Juan"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="sup-last-name"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
          >
            Apellido
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="sup-last-name"
              name="lastName"
              type="text"
              autoComplete="family-name"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Ej: Pérez"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
            />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sup-phone"
          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
        >
          Número de teléfono
        </label>
        <div className="relative">
          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="sup-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+54 9 381 123 4567"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sup-email"
          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
        >
          Correo electrónico
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="sup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="sup-password"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
          >
            Contraseña
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="sup-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mín. 6 caract."
              className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10 text-sm font-semibold text-slate-900 outline-none transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="sup-confirm-password"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
          >
            Repetir contraseña
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="sup-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={6}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repetir clave"
              className={`w-full pl-9 pr-9 py-2.5 rounded-xl border bg-slate-50 focus:bg-white focus:ring-2 text-sm font-semibold text-slate-900 outline-none transition ${
                passwordsMismatch
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                  : 'border-slate-200 focus:border-[#0a2a5b] focus:ring-[#0a2a5b]/10'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((v) => !v)}
              aria-label={
                showConfirmPassword
                  ? 'Ocultar repetición de contraseña'
                  : 'Mostrar repetición de contraseña'
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showConfirmPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p className="text-[11px] font-semibold text-red-600">
              Las contraseñas no coinciden.
            </p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-2 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#0a2a5b] hover:bg-[#0d3573] text-white font-extrabold text-sm shadow-lg shadow-[#0a2a5b]/20 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Enviando solicitud...</span>
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>Enviar solicitud</span>
          </>
        )}
      </button>

      <div className="pt-3 border-t border-slate-100 text-center">
        <button
          type="button"
          onClick={openRecoveryMode}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0a2a5b] hover:text-[#0d3573] hover:underline cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>¿Olvidaste tu contraseña? Recuperar contraseña</span>
        </button>
      </div>
    </form>
  );
}
