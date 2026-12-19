'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Mail,
  Lock,
  AlertCircle,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';

export default function FleetSupervisorLoginPage() {
  const router = useRouter();
  const { login, user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isForgot, setIsForgot] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user && ['super_admin', 'admin', 'operator', 'supervisor'].includes(user.role)) {
      router.replace('/travelcab');
    }
  }, [authLoading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (isForgot) {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setError('Ingresá un correo electrónico válido para recuperar tu contraseña.');
        return;
      }
      setLoading(true);
      try {
        auth.languageCode = 'es';
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetMessage(
          `Te enviamos un correo a ${cleanEmail} con las instrucciones para restablecer tu contraseña.`
        );
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'auth/user-not-found') {
          setError('No encontramos una cuenta registrada con ese correo.');
        } else if (code === 'auth/too-many-requests') {
          setError('Demasiados intentos. Esperá unos minutos y volvé a probar.');
        } else {
          setError('No se pudo enviar el correo de recuperación. Verificá tu correo.');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      await login(cleanEmail, password);
      router.replace('/travelcab');
    } catch {
      setError('Credenciales inválidas o cuenta sin permisos de supervisor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-tech-blue to-amber-500 p-0.5 shadow-md">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
              </div>
            </div>
            <span className="text-lg font-black tracking-tight text-white">
              TravelApp <span className="text-amber-400 text-xs px-2 py-0.5 rounded-full bg-amber-500/20">Supervisor</span>
            </span>
          </Link>
          <h1 className="text-2xl font-black text-white">
            {isForgot ? 'Recuperar Contraseña' : 'Portal de Supervisor de Flota'}
          </h1>
          <p className="text-xs text-slate-400">
            {isForgot
              ? 'Ingresá tu email para recibir un enlace de recuperación de acceso.'
              : 'Acceso exclusivo autenticado para supervisores y operadores de flota.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {resetMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resetMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1">Email Corporativo</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="email"
                required
                placeholder="supervisor@travelapp.ar"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {!isForgot && (
            <div className="space-y-2">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Contraseña</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setResetMessage(null);
                    setIsForgot(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>¿Olvidaste tu contraseña?</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-tech-blue hover:from-amber-400 hover:to-blue-600 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all mt-4 disabled:opacity-60 cursor-pointer"
          >
            {isForgot
              ? loading
                ? 'Enviando correo...'
                : 'Enviar enlace de recuperación'
              : loading
                ? 'Ingresando...'
                : 'Iniciar Sesión'}
            <ArrowRight className="w-4 h-4" />
          </button>

          {isForgot && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setResetMessage(null);
                setIsForgot(false);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al inicio de sesión</span>
            </button>
          )}
        </form>

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-800">
          Supervisión de Flota & Reclutamiento · TravelApp Ecosistema
        </div>
      </div>
    </div>
  );
}
