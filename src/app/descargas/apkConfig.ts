export type ApkAudienceId = 'clientes' | 'conductores' | 'supervisores';

export interface ApkHighlight {
  title: string;
  description: string;
}

export interface ApkItem {
  id: ApkAudienceId;
  aliases: string[];
  name: string;
  headline: string;
  headlineAccent: string;
  subtitle: string;
  version: string;
  size: string;
  iconName: 'smartphone' | 'car' | 'shield';
  iconColor: string;
  iconBg: string;
  btnGradient: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  url: string;
  badge: string;
  fileName: string;
  landingPath: string;
  ctaLabel: string;
  highlights: ApkHighlight[];
  shareText: string;
}

export const APKS: ApkItem[] = [
  {
    id: 'clientes',
    aliases: ['clientes', 'cliente', 'usuario', 'usuarios', 'pasajero', 'pasajeros', 'client', 'passenger'],
    name: 'TravelApp Clientes',
    headline: 'Viajá seguro y pagá como quieras con ',
    headlineAccent: 'TravelApp',
    subtitle:
      'Pedí un móvil en segundos en Tucumán con tarifa transparente antes de subir, choferes verificados, PIN de seguridad y seguimiento en vivo.',
    version: '1.0.0 · MVP v9',
    size: 'APK Oficial Android',
    iconName: 'smartphone',
    iconColor: 'text-emerald-600',
    iconBg: 'bg-emerald-50 border-emerald-200',
    btnGradient: 'from-[#0a2a5b] to-[#11428a] hover:from-[#0d3573] hover:to-[#154fa6] shadow-[#0a2a5b]/25',
    accentBg: 'bg-[#0a2a5b]/10',
    accentText: 'text-[#0a2a5b]',
    accentBorder: 'border-[#0a2a5b]/20',
    url: 'https://expo.dev/artifacts/eas/GImJe7ZWdZbHPkqUM-i6E-D3PQx4Tw0g5isj2q89Fok.apk',
    badge: 'Pasajeros & Clientes',
    fileName: 'travelapp-clientes.apk',
    landingPath: '/descargas/clientes',
    ctaLabel: 'Descargar App Clientes (.APK)',
    highlights: [
      {
        title: 'Tarifa clara antes de viajar',
        description: 'Conocé el valor estimado del viaje antes de confirmar y elegí entre TravelCab estándar o ejecutivo.',
      },
      {
        title: 'Efectivo o Mercado Pago',
        description: 'Pagá en efectivo al llegar o aboná online de forma directa con Mercado Pago sin vueltas.',
      },
      {
        title: 'PIN de seguridad de 4 dígitos',
        description: 'Cada viaje cuenta con código de verificación, ficha real del conductor y alerta de desvío de ruta.',
      },
      {
        title: 'Sumá puntos TravelRewards',
        description: 'Completá tu perfil y acumulá puntos en cada traslado para canjear en beneficios y experiencias.',
      },
    ],
    shareText:
      '¡Pedí tu viaje en Tucumán con TravelApp! 🚕✨ Descargá la App Oficial para Clientes acá (instalación en 2 pasos): https://www.travelapp.ar/descargas/clientes',
  },
  {
    id: 'conductores',
    aliases: ['conductores', 'conductor', 'chofer', 'choferes', 'driver'],
    name: 'TravelCab Conductores',
    headline: 'Manejá con la comisión más baja en ',
    headlineAccent: 'TravelCab',
    subtitle:
      'Recibí solicitudes en tiempo real, cobrá en efectivo o directo en tu cuenta de Mercado Pago y trabajá con GPS activo en segundo plano.',
    version: '1.0.0 · MVP v9',
    size: 'APK Oficial Android',
    iconName: 'car',
    iconColor: 'text-[#ff5a19]',
    iconBg: 'bg-[#ff5a19]/10 border-[#ff5a19]/25',
    btnGradient: 'from-[#ff5a19] to-[#e84d10] hover:from-[#ff6b31] hover:to-[#d9460d] shadow-[#ff5a19]/25',
    accentBg: 'bg-[#ff5a19]/10',
    accentText: 'text-[#ff5a19]',
    accentBorder: 'border-[#ff5a19]/25',
    url: 'https://expo.dev/artifacts/eas/MOfkuZ-ZQWW0bc0RASbbktptvIwjy2fiyUcaunGYdVo.apk',
    badge: 'Choferes & Flota',
    fileName: 'travelcab-conductores.apk',
    landingPath: '/descargas/conductores',
    ctaLabel: 'Descargar App Conductores (.APK)',
    highlights: [
      {
        title: 'Comisión justa del 10% al 15%',
        description: 'Maximizá tu ganancia neta por viaje y liquidá comisiones de forma clara desde tu billetera.',
      },
      {
        title: 'Cobro en Efectivo o tu Mercado Pago',
        description: 'El pasajero te paga en efectivo o directo a tu cuenta de Mercado Pago vinculada sin intermediarios.',
      },
      {
        title: 'GPS en segundo plano + Waze/Maps',
        description: 'Podés navegar con Waze o Google Maps sin perder tu ubicación en vivo ni las alertas de viaje.',
      },
      {
        title: 'Botón de Pánico SOS y Soporte 24/7',
        description: 'Conexión prioritaria con tu supervisor de flota y central operativa ante cualquier emergencia.',
      },
    ],
    shareText:
      '¡Sumate como conductor en TravelCab Tucumán! 🚗💸 Descargá la App Oficial para Conductores acá: https://www.travelapp.ar/descargas/conductores',
  },
  {
    id: 'supervisores',
    aliases: ['supervisores', 'supervisor', 'flota', 'fleet'],
    name: 'TravelApp Supervisores',
    headline: 'Monitoreá y liderá tu flota con ',
    headlineAccent: 'TravelApp',
    subtitle:
      'Control operativo en tiempo real, alertas SOS prioritarias, gestión de choferes vinculados con tu código y seguimiento de liquidaciones.',
    version: '1.0.0 · MVP v5',
    size: 'APK Oficial Android',
    iconName: 'shield',
    iconColor: 'text-sky-600',
    iconBg: 'bg-sky-50 border-sky-200',
    btnGradient: 'from-[#0B192C] to-[#0284C7] hover:from-[#132946] hover:to-[#0369A1] shadow-sky-900/25',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    accentBorder: 'border-sky-200',
    url: 'https://expo.dev/artifacts/eas/C6lrXeNuyM6XnioxB3iGObP622GPJL-b29mj5g9bMV0.apk',
    badge: 'Supervisores de Flota',
    fileName: 'travelapp-supervisores.apk',
    landingPath: '/descargas/supervisores',
    ctaLabel: 'Descargar App Supervisores (.APK)',
    highlights: [
      {
        title: 'Alertas SOS en pantalla completa',
        description: 'Recibí avisos inmediatos con sirena, mapa y datos del vehículo cuando un chofer activa pánico o desvío.',
      },
      {
        title: 'Código propio de reclutamiento',
        description: 'Compartí tu enlace de invitación para vincular conductores directamente a tu equipo y flota.',
      },
      {
        title: 'Monitoreo satelital y turnos',
        description: 'Visualizá móviles conectados, viajes en curso y desempeño diario desde tu celular.',
      },
      {
        title: 'Liquidaciones transparentes',
        description: 'Consultá comisiones generadas por tu flota y solicitá retiros directamente desde la app.',
      },
    ],
    shareText:
      'Descargá TravelApp Supervisores para gestionar tu flota y recibir alertas operativas en vivo: https://www.travelapp.ar/descargas/supervisores',
  },
];

export function findApkBySlug(slug: string): ApkItem | undefined {
  const clean = (slug || '').trim().toLowerCase();
  return APKS.find((item) => item.id === clean || item.aliases.includes(clean));
}
