"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Gift,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  Sparkles,
  User,
  Users,
  X,
} from "lucide-react";
import "./telon-animations.css";
import {
  GooglePlayLogo,
  LiveChatOfficialIcon,
  MessengerOfficialLogo,
  TelonBrandLockup,
  TravelAppArrowMark,
  WhatsAppOfficialLogo,
  type TelonVariant,
} from "./OfficialLogos";
import { TelonBackground } from "./TelonBackgrounds";

const LAUNCH_TIMESTAMP = new Date("2027-01-04T00:00:00-03:00").getTime();
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=ar.travelapp.client";
const WHATSAPP_NUMBER = "5493812000712";
const MESSENGER_URL = "https://m.me/travelapp.ar";

export interface TelonConfig {
  variant: TelonVariant;
  unitKey: "travelapp" | "experience" | "rewards" | "afiliados";
  businessUnitForChat: "OTA" | "Experiences" | "Rewards" | "General";
  headline: string;
  headlineLine2?: string;
  accentSubheadline?: string;
  descriptionLine1?: string;
  descriptionLine2?: string;
  showLaunchDateUnderTitle?: boolean;
  showCountdownCaption?: boolean;
  leadFormHeading: string;
  whatsappText: string;
  travisImage: string;
  travisClassName?: string;
  theme: {
    accentHex: string;
    countdownBorder: string;
    countdownGlow: string;
    dateColor: string;
    submitGradient: string;
    activeTabClass: string;
  };
}

interface TimeLeft {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  launched: boolean;
}

function computeTimeLeft(nowMs: number): TimeLeft {
  const diff = Math.max(0, LAUNCH_TIMESTAMP - nowMs);
  if (diff <= 0) {
    return { days: "00", hours: "00", minutes: "00", seconds: "00", launched: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
    launched: false,
  };
}

const NAV_ITEMS: Array<{
  key: TelonVariant;
  label: string;
  prodHref: string;
  localHref: string;
}> = [
  { key: "travelapp", label: "TravelApp", prodHref: "https://travelapp.ar", localHref: "/landing/ecosistema/telon" },
  { key: "experience", label: "Experience", prodHref: "https://experience.travelapp.ar", localHref: "/landing/experience/telon" },
  { key: "rewards", label: "Rewards", prodHref: "https://rewards.travelapp.ar", localHref: "/landing/rewards/telon" },
  { key: "afiliados", label: "Afiliados", prodHref: "https://afiliados.travelapp.ar", localHref: "/landing/afiliados/telon" },
];

export function TelonShell({ config }: { config: TelonConfig }) {
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => computeTimeLeft(Date.now()));
  const [isLocalHost, setIsLocalHost] = useState(false);

  // Lead form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Travis Live WebChat modal state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const initialGreeting = useMemo(() => {
    switch (config.variant) {
      case "experience":
        return "¡Hola! 👋 Soy Travis de TravelApp Experience. Estamos ultimando el lanzamiento oficial del 04 de enero de 2027 para NOA y NEA. ¿Sobre qué destino o excursión querés consultarme?";
      case "rewards":
        return "¡Hola! ✨ Soy Travis de TravelApp Rewards. El 04 de enero de 2027 lanzamos nuestro Club de Beneficios. ¿Querés saber cómo vas a sumar y canjear puntos en tus viajes?";
      case "afiliados":
        return "¡Hola! 🤝 Soy Travis de la Red de Afiliados de TravelApp. Muy pronto (04/01/2027) abrimos el programa oficial de embajadores y partners. ¿Tenés alguna consulta sobre cómo sumarte?";
      default:
        return "¡Hola! ✈️ Soy Travis, asistente 24/7 de TravelApp. El 04 de enero de 2027 lanzamos el ecosistema completo, y hoy ya podés viajar con TravelCab en Tucumán. ¿En qué te puedo ayudar?";
    }
  }, [config.variant]);

  const [messages, setMessages] = useState<Array<{ role: "travis" | "user"; text: string }>>([
    { role: "travis", text: initialGreeting },
  ]);

  useEffect(() => {
    setTimeLeft(computeTimeLeft(Date.now()));
    const interval = window.setInterval(() => {
      setTimeLeft(computeTimeLeft(Date.now()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const h = window.location.hostname.toLowerCase();
      setIsLocalHost(h === "localhost" || h === "127.0.0.1" || h.endsWith(".vercel.app"));
    }
  }, []);

  useEffect(() => {
    if (chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, chatOpen]);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/telon/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          unit: config.unitKey,
          hostname: typeof window !== "undefined" ? window.location.hostname : "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Revisá los datos ingresados e intentá nuevamente.");
        return;
      }
      setSubmitted(true);
      setName("");
      setEmail("");
      setPhone("");
    } catch {
      setFormError("Error de conexión. Intentá nuevamente o escribinos por WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChatSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;

    const historyPayload = messages.slice(-12).map((m) => ({
      role: m.role === "travis" ? "assistant" : "user",
      content: m.text,
    }));

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/travis/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          businessUnit: config.businessUnitForChat,
          conversationId,
          history: historyPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.response) {
        if (data.conversationId) setConversationId(data.conversationId);
        setMessages((prev) => [...prev, { role: "travis", text: data.response }]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "travis",
            text: "En este momento estoy con mucha demanda. Si querés respuesta inmediata, podés escribirme por WhatsApp al +54 9 381 200-0712.",
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "travis",
          text: "Tuve un problema de conexión momentáneo. Podés continuar conmigo por WhatsApp al +54 9 381 200-0712.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(config.whatsappText)}`;

  const countdownDisplay: TimeLeft = timeLeft;

  const renderNavIcon = (key: TelonVariant) => {
    switch (key) {
      case "travelapp":
        return <TravelAppArrowMark color="#FF7A00" className="h-3.5 w-3" />;
      case "experience":
        return <MapPin className="h-3.5 w-3.5 text-[#F6B352]" />;
      case "rewards":
        return <Gift className="h-3.5 w-3.5 text-[#F5C04F]" />;
      case "afiliados":
        return <Users className="h-3.5 w-3.5 text-[#F5C04F]" />;
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col justify-between overflow-x-hidden bg-[#05183C] text-white font-sans">
      {/* Fondo temático animado */}
      <TelonBackground variant={config.variant} />

      {/* ─── HEADER SUPERIOR ─── */}
      <header className="relative z-20 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-4 sm:pt-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          {/* Logo de la unidad */}
          <TelonBrandLockup variant={config.variant} />

          {/* Barra de navegación del ecosistema + Badge Lanzamiento */}
          {config.variant === "travelapp" ? (
            <div className="flex flex-col items-start md:items-end gap-2">
              <nav
                aria-label="Unidades del ecosistema TravelApp"
                className="flex flex-wrap items-center gap-1.5 sm:gap-2"
              >
                {NAV_ITEMS.map((item) => {
                  const isActive = item.key === config.variant;
                  return (
                    <a
                      key={item.key}
                      href={isLocalHost ? item.localHref : item.prodHref}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs sm:text-[13px] font-semibold backdrop-blur-md transition-all ${
                        isActive
                          ? "bg-white/18 text-white border border-white/35 shadow-[0_0_16px_rgba(255,122,0,0.35)]"
                          : "bg-[#0A2557]/65 text-white/85 border border-white/15 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      {renderNavIcon(item.key)}
                      <span>{item.label}</span>
                    </a>
                  );
                })}
              </nav>
              <div className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#FF8C1A] to-[#FF6200] px-3.5 py-1 text-[11px] sm:text-xs font-bold tracking-wider text-white shadow-[0_4px_16px_rgba(255,106,0,0.45)]">
                LANZAMIENTO: 04 / 01 / 2027
              </div>
            </div>
          ) : (
            <nav
              aria-label="Unidades del ecosistema TravelApp"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2 rounded-full bg-[#092352]/70 border border-white/20 px-3 sm:px-4 py-1.5 backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.3)]"
            >
              {NAV_ITEMS.map((item, idx) => {
                const isActive = item.key === config.variant;
                return (
                  <React.Fragment key={item.key}>
                    <a
                      href={isLocalHost ? item.localHref : item.prodHref}
                      className={`relative px-2 py-1 text-xs sm:text-[13px] font-semibold transition-colors ${
                        isActive
                          ? config.theme.activeTabClass
                          : "text-white/85 hover:text-white"
                      }`}
                    >
                      {item.label}
                      {isActive && (
                        <span
                          className="absolute inset-x-1 -bottom-0.5 h-[2px] rounded-full"
                          style={{ backgroundColor: config.theme.accentHex }}
                        />
                      )}
                    </a>
                    {idx < NAV_ITEMS.length - 1 && (
                      <span className="hidden sm:inline-block h-3.5 w-px bg-white/20" aria-hidden="true" />
                    )}
                  </React.Fragment>
                );
              })}
              <span className="ml-1 inline-flex items-center rounded-full bg-gradient-to-r from-[#FF8F1C] to-[#FF6600] px-3 py-1 text-[10.5px] sm:text-[11.5px] font-bold tracking-wider text-white shadow-[0_4px_14px_rgba(255,110,0,0.42)]">
                LANZAMIENTO: 04 / 01 / 2027
              </span>
            </nav>
          )}
        </div>
      </header>

      {/* ─── CONTENIDO CENTRAL ─── */}
      <main className="relative z-20 mx-auto flex w-full max-w-[1220px] flex-1 flex-col items-center justify-center px-4 sm:px-6 py-4 sm:py-5 text-center">
        {/* Títulos principales */}
        <div className="max-w-5xl">
          <h1 className="text-[28px] sm:text-[42px] lg:text-[50px] font-extrabold leading-[1.08] tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
            {config.headline}
            {config.headlineLine2 && (
              <>
                <br />
                {config.headlineLine2}
              </>
            )}
          </h1>

          {config.showLaunchDateUnderTitle && (
            <p
              className="mt-2 text-lg sm:text-2xl lg:text-[26px] font-extrabold tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]"
              style={{ color: config.theme.dateColor }}
            >
              04 DE ENERO DE 2027
            </p>
          )}

          {config.accentSubheadline && (
            <p
              className="mt-2 text-base sm:text-xl lg:text-[21px] font-bold leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
              style={{ color: config.theme.dateColor }}
            >
              {config.accentSubheadline}
            </p>
          )}

          {(config.descriptionLine1 || config.descriptionLine2) && (
            <p className="mt-2 mx-auto max-w-3xl text-xs sm:text-sm lg:text-[15px] font-medium leading-relaxed text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
              {config.descriptionLine1}
              {config.descriptionLine2 && (
                <>
                  <br className="hidden sm:inline" /> {config.descriptionLine2}
                </>
              )}
            </p>
          )}
        </div>

        {/* ─── CUENTA REGRESIVA (04/01/2027 00:00 ARG) ─── */}
        <section
          aria-label="Cuenta regresiva para el lanzamiento oficial"
          className="mt-4 sm:mt-5 w-full max-w-[600px]"
        >
          <div
            className="relative rounded-[22px] bg-[#0B224B]/55 px-3.5 sm:px-6 pt-3.5 sm:pt-4 pb-3 sm:pb-3.5 backdrop-blur-md"
            style={{
              border: `1.5px solid ${config.theme.countdownBorder}`,
              boxShadow: config.theme.countdownGlow,
            }}
          >
            {/* Light flares laterales sutiles */}
            <div
              className="pointer-events-none absolute -left-0.5 top-1/2 h-14 w-1 -translate-y-1/2 rounded-full blur-[2px]"
              style={{ backgroundColor: config.theme.accentHex }}
            />
            <div
              className="pointer-events-none absolute -right-0.5 top-1/2 h-14 w-1 -translate-y-1/2 rounded-full blur-[2px]"
              style={{ backgroundColor: config.theme.accentHex }}
            />

            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-center gap-1 sm:gap-2">
              {[
                { value: countdownDisplay.days, label: "DÍAS" },
                { value: countdownDisplay.hours, label: "HORAS" },
                { value: countdownDisplay.minutes, label: "MINUTOS" },
                { value: countdownDisplay.seconds, label: "SEGUNDOS" },
              ].map((unit, idx) => (
                <React.Fragment key={unit.label}>
                  <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-b from-white/18 via-white/10 to-white/6 px-2 py-2.5 sm:py-3 shadow-inner">
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/20" />
                    <div
                      suppressHydrationWarning
                      className="text-[28px] sm:text-[42px] lg:text-[46px] font-extrabold leading-none tracking-tight tabular-nums text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                    >
                      {unit.value}
                    </div>
                    <div className="mt-1 text-[9px] sm:text-[10.5px] font-bold tracking-[0.14em] text-white/80 uppercase">
                      {unit.label}
                    </div>
                  </div>
                  {idx < 3 && (
                    <span
                      className="text-xl sm:text-3xl font-extrabold text-white/80 pb-3 select-none"
                      aria-hidden="true"
                    >
                      :
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>

            {config.showCountdownCaption && (
              <p className="mt-2.5 text-[11px] sm:text-xs font-medium tracking-wide text-white/85">
                Cuenta regresiva para el lanzamiento oficial · 04 / 01 / 2027
              </p>
            )}
          </div>
        </section>

        {/* ─── CONTACTOS OFICIALES: WHATSAPP · CHAT EN VIVO · MESSENGER ─── */}
        <section aria-label="Canales de contacto en vivo" className="mt-4 sm:mt-5 w-full max-w-[740px]">
          <p className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold tracking-wide text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
            <LiveChatOfficialIcon className="h-4 w-4 shrink-0" />
            <span>
              CHATEÁ CON TRAVIS EN VIVO <span className="font-medium text-white/90">(Asistencia 24/7):</span>
            </span>
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5">
            {/* Botón Oficial WhatsApp */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#2FE06E] to-[#1DB954] px-4 py-2 text-xs sm:text-[13.5px] font-bold text-white shadow-[0_6px_18px_rgba(37,211,102,0.35)] border border-white/25 transition-all hover:scale-[1.03] hover:brightness-105 active:scale-[0.98]"
            >
              <WhatsAppOfficialLogo className="h-5 w-5 shrink-0" />
              <span>WhatsApp: +54 9 381 200-0712</span>
            </a>

            {/* Botón Oficial Chat en Vivo (Web) */}
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="group inline-flex items-center gap-2 rounded-full bg-[#0E2859]/85 hover:bg-[#143775] px-4 py-2 text-xs sm:text-[13.5px] font-bold text-white shadow-[0_6px_18px_rgba(0,0,0,0.32)] border border-white/30 backdrop-blur-md transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
            >
              <LiveChatOfficialIcon className="h-5 w-5 shrink-0" />
              <span>Chat en Vivo (Web)</span>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
            </button>

            {/* Botón Oficial Facebook Messenger */}
            <a
              href={MESSENGER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#169BFF] to-[#006CFF] px-4 py-2 text-xs sm:text-[13.5px] font-bold text-white shadow-[0_6px_18px_rgba(0,132,255,0.38)] border border-white/25 transition-all hover:scale-[1.03] hover:brightness-105 active:scale-[0.98]"
            >
              <MessengerOfficialLogo className="h-5 w-5 shrink-0" />
              <span>Facebook Messenger</span>
            </a>
          </div>
        </section>

        {/* ─── BARRA NARANJA DESCARGA TRAVELCAB CON LOGO ORIGINAL GOOGLE PLAY ─── */}
        <div className="mt-3 sm:mt-3.5">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#FF921C] via-[#FF7308] to-[#FF5A00] px-5 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-[14px] font-bold text-white shadow-[0_8px_24px_rgba(255,102,0,0.48)] border border-white/25 transition-all hover:scale-[1.025] hover:brightness-105 active:scale-[0.98]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#091C3E] shadow-inner shrink-0">
              <GooglePlayLogo className="h-4 w-4" />
            </span>
            <span className="text-left sm:text-center leading-tight">
              YA DISPONIBLE: Descargá la app de TravelCab en{" "}
              <span className="underline decoration-white/70 underline-offset-2">Google Play</span>
            </span>
          </a>
        </div>

        {/* ─── FORMULARIO DE LEADS (EN TODAS LAS WEBS) ─── */}
        <section
          aria-label="Registro anticipado de novedades"
          className="mt-4 w-full max-w-[680px] rounded-2xl border border-white/20 bg-[#071D46]/72 px-4 py-3.5 sm:px-5 sm:py-4 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-center gap-1.5 text-xs sm:text-[13.5px] font-bold text-white">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: config.theme.accentHex }} />
            <span>{config.leadFormHeading}</span>
          </div>

          {submitted ? (
            <div className="mt-2.5 flex items-center justify-center gap-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-100">
              <CheckCircle2 className="h-5 w-5 text-emerald-300 shrink-0" />
              <span>¡Gracias! Guardamos tus datos. Te avisaremos antes del lanzamiento oficial del 04/01.</span>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="mt-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="relative block">
                  <span className="sr-only">Nombre</span>
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/55" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nombre"
                    autoComplete="name"
                    className="w-full rounded-xl border border-white/20 bg-white/10 pl-9 pr-3 py-2 text-xs sm:text-[13px] font-medium text-white placeholder:text-white/60 focus:border-white/55 focus:bg-white/15 focus:outline-none transition-colors"
                  />
                </label>

                <label className="relative block">
                  <span className="sr-only">Correo electrónico</span>
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/55" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Correo"
                    autoComplete="email"
                    className="w-full rounded-xl border border-white/20 bg-white/10 pl-9 pr-3 py-2 text-xs sm:text-[13px] font-medium text-white placeholder:text-white/60 focus:border-white/55 focus:bg-white/15 focus:outline-none transition-colors"
                  />
                </label>

                <label className="relative block">
                  <span className="sr-only">Teléfono</span>
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/55" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Teléfono"
                    autoComplete="tel"
                    className="w-full rounded-xl border border-white/20 bg-white/10 pl-9 pr-3 py-2 text-xs sm:text-[13px] font-medium text-white placeholder:text-white/60 focus:border-white/55 focus:bg-white/15 focus:outline-none transition-colors"
                  />
                </label>
              </div>

              <div className="mt-2.5 flex flex-col sm:flex-row items-center justify-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-6 py-2 text-xs sm:text-[13px] font-extrabold text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60 cursor-pointer ${config.theme.submitGradient}`}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <span>Quiero enterarme antes</span>
                      <Send className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>

                {formError && (
                  <p className="text-xs font-semibold text-rose-300" role="alert">
                    {formError}
                  </p>
                )}
              </div>
            </form>
          )}
        </section>
      </main>

      {/* ─── TRAVIS 3D MASCOTA (MOBILE & TABLET CHICO < 768px) ─── */}
      <div
        className="pointer-events-none relative z-10 mx-auto -mb-2 mt-2 flex md:hidden h-[200px] w-[180px] items-start justify-center overflow-hidden select-none"
        aria-hidden="true"
      >
        <img
          src={config.travisImage}
          alt="Travis asistente virtual de TravelApp"
          className="telon-travis-float h-[310px] w-auto max-w-none object-contain object-top drop-shadow-[0_14px_28px_rgba(0,0,0,0.55)]"
        />
      </div>

      {/* ─── TRAVIS 3D MASCOTA (ESQUINA INFERIOR DERECHA, DESDE 768px EN ADELANTE) ─── */}
      <div
        className="pointer-events-none fixed bottom-[40px] right-0 z-10 hidden md:flex items-start justify-end overflow-hidden select-none md:h-[240px] lg:h-[310px] xl:h-[370px] 2xl:h-[420px]"
        aria-hidden="true"
      >
        <img
          src={config.travisImage}
          alt="Travis asistente virtual de TravelApp"
          className={`telon-travis-float w-auto max-w-none object-contain object-top drop-shadow-[0_18px_36px_rgba(0,0,0,0.55)] ${
            config.travisClassName ||
            "md:h-[370px] lg:h-[470px] xl:h-[560px] 2xl:h-[630px]"
          }`}
        />
      </div>

      {/* ─── FOOTER ÚNICO SOLICITADO ─── */}
      <footer className="relative z-20 w-full border-t border-white/15 bg-[#041434]/85 px-4 py-3 text-center backdrop-blur-md">
        <p className="text-[11px] sm:text-xs font-semibold tracking-wide text-white/88">
          TravelApp s.a.s. - CUIT 30-71922034-3 - Tucumán Argentina (Todos los derechos reservados)
        </p>
      </footer>

      {/* ─── MODAL DE CHAT EN VIVO CON TRAVIS IA ─── */}
      {chatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end bg-black/50 backdrop-blur-xs p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Chat en Vivo con Travis"
        >
          <div className="flex h-[520px] max-h-[85dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl border border-white/20 bg-white text-slate-900 shadow-2xl">
            {/* Chat header */}
            <div className="flex items-center justify-between bg-[#0A2A5B] px-4 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <div className="relative h-10 w-10 rounded-full bg-white overflow-hidden border border-white/30 shrink-0">
                  <img
                    src="/assets/travis_perfil.svg"
                    alt="Travis IA"
                    className="h-full w-full object-cover scale-110"
                  />
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-[#0A2A5B]" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-extrabold leading-tight">Travis · Chat en Vivo</p>
                  <p className="text-[11px] font-semibold text-orange-300">Asistencia 24/7 en línea</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Cerrar chat"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4 text-white" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto bg-slate-50 px-4 py-3 space-y-3 text-left">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-xs ${
                      msg.role === "user"
                        ? "bg-[#0A2A5B] text-white rounded-br-sm"
                        : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl bg-white border border-slate-200 px-3.5 py-2 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF6B00]" />
                    <span>Travis está escribiendo...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={handleChatSend}
              className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Escribile tu consulta a Travis..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A2A5B] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Enviar mensaje"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF6B00] text-white hover:bg-[#E55E00] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
