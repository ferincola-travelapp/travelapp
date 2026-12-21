import {
  COMPANY_LEGAL_INFO,
  getDefaultPrivacyText,
  getDefaultTermsText,
} from "./legal-content";

export interface TravelCabCustomLink {
  id: string;
  label: string;
  url: string;
  openInNewTab?: boolean;
}

export const DEFAULT_TRAVELCAB_CMS = {
  // ─── 0. HEADER, BOTONES & SECCIONES ─────────────────────────────────────────
  header: {
    logoUrl: "/assets/travelcab_blanco.svg",
    logoAlt: "TravelCab",
    logoHref: "/landing/travelcab",
    // Enlaces de navegación central
    showNosotros: true,
    nosotrosLabel: "Nosotros",
    nosotrosMobileLabel: "Nosotros (Visión, Misión y Valores)",
    showUsuarios: true,
    usuariosLabel: "Usuarios",
    showConductores: true,
    conductoresLabel: "Conductores",
    showCategorias: true,
    categoriasLabel: "Categorías",
    categoriasMobileLabel: "Categorías de Transporte",
    showRewards: true,
    rewardsLabel: "Rewards",
    rewardsMobileLabel: "Programa Rewards",
    showEcosistema: true,
    ecosistemaLabel: "Ecosistema",
    ecosistemaUrl: "/landing/ecosistema",
    showDescargarApp: true,
    descargarAppLabel: "Descargar App",
    descargarAppMobileLabel: "Descargar App (.APK)",
    descargarAppUrl: "/descargas",
    // Botones acción zona derecha
    showPhone: true,
    showIngresar: true,
    ingresarLabel: "Ingresar",
    ingresarUrl: "/ingresar",
    showCrearPerfil: true,
    crearPerfilLabel: "Crear Perfil",
    crearPerfilUrl: "/mi-perfil",
    showRegistrarse: true,
    registrarseLabel: "Registrarse",
    showRegistroPasajero: true,
    registroPasajeroLabel: "Soy Pasajero",
    registroPasajeroMobileLabel: "Registro Usuario",
    showRegistroConductor: true,
    registroConductorLabel: "Soy Conductor",
    registroConductorMobileLabel: "Registro Conductor",
    // Widget flotante Travis
    showTravisWidget: true,
    travisPrimaryColor: "#ff7b1a",
  },

  sections: {
    showHeroSwitcher: true,
    showHeroStats: true,
    showServiceModalities: true,
    showCategorias: true,
    showBeneficiosPasajero: true,
    showModeloHibrido: true,
    showDriverBenefits: true,
    showDriverSplitPayments: true,
    showDriverRequirements: true,
    showRewardsSection: true,
    showFaqSection: true,
    showFooter: true,
  },

  nosotros: {
    visionTabLabel: "Visión",
    visionTitle: "Nuestra Visión",
    visionText:
      "Consolidar la red de movilidad urbana y corporativa más confiable, segura y tecnológica de Argentina, integrando traslados urbanos con todo el ecosistema TravelApp.",
    misionTabLabel: "Misión",
    misionTitle: "Nuestra Misión",
    misionText:
      "Conectar pasajeros y empresas con conductores profesionales certificados mediante tarifas transparentes, monitoreo satelital 24/7 y un modelo justo para quien conduce.",
    valoresTabLabel: "Valores",
    valoresTitle: "Nuestros Valores",
    valoresText:
      "Seguridad verificada, puntualidad, transparencia tarifaria, respeto por el conductor y excelencia en cada trayecto.",
  },

  // ─── 1. HERO, DESPACHADOR & MÉTRICAS ────────────────────────────────────────
  hero: {
    badge: "✓ EL ESTÁNDAR MÁS ALTO EN MOVILIDAD URBANA",
    title: "La Ciudad a tu Ritmo",
    subtitle:
      "Viajes urbanos premium con el soporte local más confiable. Disfruta de seguridad monitoreada 24/7, choferes profesionales certificados y la tarifa más justa del mercado.",
    backgroundImage:
      "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1920&q=80",
    stats: [
      { value: "4.9/5", label: "Calificación Promedio" },
      { value: "< 5 min", label: "Tiempo de Espera" },
      { value: "100%", label: "Viajes Monitoreados" },
    ],
  },

  pasajeroHero: {
    badge: "✓ EL ESTÁNDAR MÁS ALTO EN MOVILIDAD URBANA",
    title: "La Ciudad a tu Ritmo",
    subtitle:
      "Viajes urbanos premium con el soporte local más confiable. Disfruta de seguridad monitoreada 24/7, choferes profesionales certificados y la tarifa más justa del mercado.",
    backgroundImage:
      "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1920&q=80",
    opacity: 55,
  },

  conductorHero: {
    badge: "✓ ÚNETE A LA RED DE MOVILIDAD MÁS GRANDE DE TUCUMÁN",
    title: "Conduce y Gana Bajo tus Propios Términos",
    subtitle:
      "Sé tu propio jefe y maximiza tus ingresos reales con el modelo híbrido único. Retén el 100% de tus viajes con una membresía fija o paga una baja comisión por viaje.",
    backgroundImage:
      "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1920&q=80",
    ctaText: "Registrarme como Conductor",
    whatsappHeroBtnText: "Pedir información",
    showWhatsappHeroBtn: true,
    opacity: 55,
    cardBadge: "Portal Exclusivo Conductores",
    cardTitle: "Empezá a generar ingresos con TravelCab",
    cardSubtitle:
      "Elegí membresía fija mensual (100% de tus viajes para vos) o comisión baja del 15%, con soporte operativo 24/7.",
    cardItem1Title: "100% Tuyo o 15% Comisión",
    cardItem1Desc: "Cambiá de esquema según tu ritmo de trabajo.",
    cardItem2Title: "Requisitos Claros",
    cardItem2Desc: "Vehículo 2018+, 4 puertas, A/C y seguro comercial al día.",
    cardItem3Title: "Asistencia 24/7 con Travis",
    cardItem3Desc: "Acompañamiento real de nuestra central local.",
    whatsappCtaText: "Pedir información por WhatsApp",
    whatsappMessage:
      "Hola Travis! Quiero pedir información para sumarme como conductor en TravelCab.",
  },

  dispatcher: {
    badge: "DESPACHADOR WEB INTELIGENTE",
    title: "¿A dónde vamos hoy?",
    pickupLabel: "Punto de Partida (Origen)",
    pickupPlaceholder: "Ej: Plaza Independencia, Tucumán",
    dropoffLabel: "Destino Final",
    dropoffPlaceholder: "Ej: Aeropuerto Benjamín Matienzo",
    paymentMethodLabel: "Forma de Pago",
    ctaButtonText: "Calcular tarifa aproximada",
    requestTripButtonText: "Pedir Viaje",
    showModalityMU: true,
    modalityMULabel: "Movilidad Urbana",
    showModalityARC: true,
    modalityARCLabel: "Compartido",
    showModalityTRANSFER: true,
    modalityTRANSFERLabel: "Traslados",
    showPayEfectivo: true,
    payEfectivoLabel: "Efectivo",
    showPayMercadoPago: true,
    payMercadoPagoLabel: "Mercado Pago / Tarjeta",
    showPayRewards: true,
    payRewardsLabel: "Puntos Rewards",
    legalText:
      "* El valor estimado se calcula mediante la ruta de distancia oficial de TravelCab. El precio final puede variar mínimamente por desvíos o paradas adicionales.",
    whatsappConfig: {
      phone: "5493812000712",
      baseMessage:
        "¡Hola Travis! Solicito un vehículo TravelCab desde el Despachador Web:",
    },
  },

  // ─── 2. SERVICIOS, CATEGORÍAS & BENEFICIOS PASAJERO ─────────────────────────
  serviceModalitiesSection: {
    badge: "Servicios TravelCab",
    title: "Elegí cómo querés viajar",
    showCriteriaButton: true,
    criteriaButtonText: "Ver criterios de selección",
  },

  serviceModalities: [
    {
      id: "MU",
      modality: "MU",
      tag: "Ciudad 24/7",
      title: "Movilidad Urbana",
      subtitle:
        "Viajes inmediatos puerta a puerta en la ciudad con tarifa estimada antes de subir y monitoreo satelital.",
      ctaText: "Cotizar Urbano",
      imageUrl:
        "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80",
      criteriaTitle: "Criterios de Selección · Movilidad Urbana",
      criteriaText:
        "• Cobertura: Radio urbano y área metropolitana habilitada.\n• Pasajeros: Hasta 4 pasajeros con equipaje de mano estándar.\n• Vehículos habilitados: Sedán o Hatchback 4/5 puertas 2018+, A/C y seguro comercial.\n• Tarifación: Cálculo automático por distancia y tiempo estimado.",
    },
    {
      id: "ARC",
      modality: "ARC",
      tag: "Ahorrá en Ruta",
      title: "Compartido",
      subtitle:
        "Reservá por asiento en rutas frecuentes y dividí costos viajando con pasajeros verificados.",
      ctaText: "Ver Compartido",
      imageUrl:
        "https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80",
      criteriaTitle: "Criterios de Selección · Viaje Compartido",
      criteriaText:
        "• Modalidad: Reserva por asiento (1 a 4 lugares disponibles).\n• Equipaje: 1 bolso o mochila de cabina por pasajero.\n• Puntualidad: Tolerancia máxima de espera de 3 minutos en punto de encuentro.\n• Verificación: Pasajeros y conductores validados en el ecosistema TravelApp.",
    },
    {
      id: "TRANSFER",
      modality: "TRANSFER",
      tag: "Aeropuerto & Mundo",
      title: "Traslados",
      subtitle:
        "Transfers privados a aeropuertos, terminales y destinos turísticos con tarifa fija programada.",
      ctaText: "Programar Traslado",
      imageUrl:
        "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80",
      criteriaTitle: "Criterios de Selección · Traslados & Transfers",
      criteriaText:
        "• Alcance: Aeropuertos, terminales, hoteles y traslados turísticos (próximamente red global Civitatis).\n• Equipaje: Capacidad para valijas grandes según categoría seleccionada.\n• Reserva: Programación anticipada con tarifa cerrada y seguimiento de vuelo.\n• Conductores: Unidades ejecutivas / Plus / Premium con habilitación turística o comercial.",
    },
  ],

  categoriasSection: {
    badge: "CATEGORÍAS DE TRANSPORTE",
    title: "Movilidad a la Medida de tus Necesidades",
    subtitle:
      "Conoce nuestra gama de traslados urbanos premium. Cada una de nuestras categorías cuenta con vehículos de alta gama, aire acondicionado y la seguridad del soporte satelital.",
  },

  servicios: [
    {
      id: "standard",
      name: "TravelCab Standard",
      description:
        "Sedán moderno, climatizado, ideal para tus traslados diarios de forma rápida.",
      subTag: "Servicio Urbano",
      ctaText: "Cotizar Standard",
      eta: "3 - 5 min",
      imageUrl:
        "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: "premium",
      name: "TravelCab Premium",
      description:
        "Auto de gama alta, máximo confort, chofer corporativo bilingüe y espacio extra.",
      subTag: "Servicio Corporativo",
      ctaText: "Cotizar Premium",
      eta: "2 - 4 min",
      imageUrl:
        "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=600&q=80",
    },
  ],

  passengers: {
    badge: "EXPERIENCIA SUPERIOR",
    title: "¿Por qué viajar con TravelCab?",
    subtitle:
      "Diseñamos un ecosistema enfocado en la excelencia, transparencia y la seguridad total en cada trayecto urbano y rural.",
    showCta: true,
    ctaText: "Crear Cuenta TravelCab",
    benefits: [
      {
        id: "b1",
        icon: "ShieldCheck",
        title: "Seguridad Satelital 24/7",
        description:
          "Todos los viajes son seguidos en tiempo real desde nuestra central operativa con botones de pánico integrados.",
      },
      {
        id: "b2",
        icon: "UserCheck",
        title: "Conductores Certificados",
        description:
          "Cada chofer pasa rigurosas validaciones de antecedentes, entrevistas presenciales y controles técnicos vehiculares.",
      },
      {
        id: "b3",
        icon: "CreditCard",
        title: "Flexibilidad de Pagos",
        description:
          "Abona con efectivo, transferencias instantáneas o billeteras digitales con facturación electrónica transparente.",
      },
      {
        id: "b4",
        icon: "Gift",
        title: "Puntos Rewards",
        description:
          "Cada kilómetro recorrido te otorga puntos exclusivos dentro de nuestro ecosistema. Canjéalos por viajes bonificados o beneficios corporativos.",
      },
    ],
  },

  // ─── 3. CONDUCTORES (MODELO HÍBRIDO, SPLIT & REQUISITOS) ────────────────────
  tiposTrabajo: {
    badge: "SISTEMA PREMIUM HÍBRIDO",
    title: "Elige tu Esquema de Trabajo",
    subtitle:
      "Un modelo adaptado a cada ritmo de vida, garantizando transparencia total.",
    comisionTitulo: "Esquema por Comisión",
    comisionTexto:
      "Paga únicamente un 15% de comisión por viaje realizado. Ideal para conductores eventuales que buscan ingresos complementarios.",
    comisionFooterLabel: "Comisión por viaje",
    comisionFooterValue: "15% Fijo",
    membresiaTitulo: "Membresía Fija",
    membresiaTexto:
      "Retén el 100% del valor de tus viajes pagando una suscripción mensual plana. Excelente para choferes de dedicación completa.",
    membresiaFooterLabel: "Ingresos retenidos",
    membresiaFooterValue: "100% tuyos",
    showBottomCta: true,
    bottomCtaText: "Iniciar Registro de Conductor",
  },

  drivers: {
    badge: "SISTEMA PREMIUM HÍBRIDO",
    title: "Modelo Híbrido: Membresía Fija o Comisión",
    subtitle:
      "Elige el esquema financiero que mejor se adapte a tu estilo de vida. Puedes abonar una membresía mensual fija y retener el 100% del valor de tus viajes, o trabajar bajo nuestro esquema tradicional de baja comisión por viaje.",
    benefits: [
      {
        icon: "Award",
        title: "Membresía Fija",
        description:
          "Retén el 100% de la facturación de tus viajes pagando una membresía plana mensual. Ideal para choferes de dedicación completa.",
      },
      {
        icon: "Zap",
        title: "Esquema por Comisión",
        description:
          "Si prefieres trabajar de forma eventual, abona únicamente una comisión baja y transparente del 15% por cada viaje completado.",
      },
      {
        icon: "Phone",
        title: "Soporte de la IA 'Travis'",
        description:
          "Soporte telefónico local y asistencia automatizada inteligente en WhatsApp a través de nuestra IA 'Travis' las 24 horas del día.",
      },
    ],
  },

  driverSplitPayments: {
    badge: "COBRANZAS Y LIQUIDACIONES",
    title: "Cómo funciona el Split de Pagos",
    subtitle:
      "Elegí cobrar tus viajes digitales de forma automática vinculando tu cuenta de Mercado Pago o mediante transferencia a tu CBU / CVU.",
    mpTitle: "Split Automático con Mercado Pago",
    mpDescription:
      "Al enlazar tu cuenta de Mercado Pago desde tu perfil de conductor, cada viaje abonado con tarjeta o dinero en cuenta se divide automáticamente en el momento: recibís tu parte al instante y se descuenta solo la comisión correspondiente (o 0% si estás en Membresía Fija).",
    cbuTitle: "Cobros por Otro CBU / CVU",
    cbuDescription:
      "Si preferís operar con otro banco o billetera virtual, podés cargar tu CBU o CVU alternativo para recibir las liquidaciones acumuladas de tus viajes digitales según el cronograma semanal.",
    bindxNoteLabel: "Nota de infraestructura:",
    bindxNote:
      "Actualización programada: Una vez finalizados los trámites e integración con bindX, todo el esquema de split y acreditaciones se unificará automáticamente bajo la nueva infraestructura bancaria.",
  },

  driverRequirements: {
    badge: "REQUISITOS DE ACEPTACIÓN",
    title: "Requisitos para Conductores y Vehículos",
    subtitle:
      "Conocé los criterios obligatorios para postularte y mantener tu cuenta activa en TravelCab.",
    buttonText: "Ver Requisitos de Aceptación",
    driverColTitle: "Requisitos del Conductor",
    vehicleColTitle: "Requisitos del Vehículo",
    modalCtaText: "Registrarme como Conductor",
    driverReqs:
      "• Licencia de conducir profesional vigente (Clase D1 o equivalente local).\n• DNI argentino vigente y CUIL/CUIT activo.\n• Certificado de antecedentes penales actualizado.\n• Teléfono smartphone con GPS y datos móviles.\n• Cuenta de Mercado Pago o CBU/CVU para liquidaciones.",
    vehicleReqs:
      "• Modelo 2018 o superior en excelente estado estético y mecánico.\n• 4 o 5 puertas, aire acondicionado y calefacción funcionando.\n• Seguro automotor vigente con cobertura para transporte de pasajeros / comercial.\n• VTV / RTO técnica al día y cédula verde/azul habilitante.",
  },

  // ─── 4. REWARDS & PUSHPOP ───────────────────────────────────────────────────
  resumenRewards: {
    title: "Tus Viajes Tienen Premio",
    subtitle:
      "Acumula puntos automáticamente en cada trayecto que realizas. Canjéalos por viajes gratis, prioridades y beneficios en todo el ecosistema de TravelApp.",
    pointsText: "Sumá Puntos en Cada Viaje",
    badgeText: "PROGRAMA REWARDS",
    overlayTitle: "Fidelización Inteligente",
    overlaySubtitle:
      "Cada traslado en nuestra red te acerca a viajes sin costo y atenciones VIP.",
    showCta: true,
    ctaText: "Unirme al Programa Rewards",
    imageUrl:
      "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=800&q=80",
  },

  promoPushPop: {
    enabled: false,
    badge: "NOVEDAD TRAVELCAB",
    title: "Traslados Programados y Aeropuerto con Tarifa Fija",
    subtitle:
      "Cotizá en segundos tu traslado en la ciudad o al aeropuerto y sumá puntos TravelApp Rewards.",
    showDiscountCode: false,
    discountCode: "",
    discountBadge: "",
    imageUrl:
      "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80",
    ctaText: "Cotizar Ahora",
    ctaUrl: "#web-dispatcher-card",
    delaySeconds: 4,
  },

  // ─── 5. FAQ ─────────────────────────────────────────────────────────────────
  faq: {
    badge: "SOPORTE LOCAL Y RESPUESTAS",
    title: "Preguntas Frecuentes",
    subtitle:
      "Todo lo que necesitas saber sobre el servicio de movilidad premium",
    items: [
      {
        audience: "passenger",
        question: "¿Cómo funciona el Despachador Web Inteligente?",
        answer:
          "El despachador te permite ingresar origen y destino, calcular una tarifa estimada instantáneamente y ver tu ruta en el mapa. Al pedir el viaje podés continuar como invitado (efectivo) o ingresar con tu cuenta para abonar con Mercado Pago o Puntos Rewards.",
      },
      {
        audience: "driver",
        question:
          "¿Qué es el 'Modelo Híbrido' para conductores (Membresía vs. Comisión)?",
        answer:
          "Es un esquema flexible único. Como conductor, puedes optar por pagar una membresía mensual fija (retienes el 100% del valor de tus viajes) o bien operar bajo el esquema tradicional de comisión baja (15%) por cada traslado realizado.",
      },
      {
        audience: "passenger",
        question: "¿Qué métodos de pago puedo utilizar?",
        answer:
          "Ofrecemos flexibilidad total. Como invitado podés abonar en efectivo directo al chofer; iniciando sesión con tu cuenta TravelApp también podés pagar con Mercado Pago / Tarjeta o canjear Puntos Rewards.",
      },
      {
        audience: "passenger",
        question: "¿Cómo se garantiza la seguridad de mi viaje?",
        answer:
          "Todos nuestros traslados son monitoreados satelitalmente las 24 horas. Además, nuestros choferes pasan por rigurosas pruebas de antecedentes penales, análisis psicofísicos y validación de vehículos de forma presencial.",
      },
      {
        audience: "driver",
        question:
          "¿Qué requisitos debe cumplir un vehículo para ser aceptado?",
        answer:
          "El vehículo debe ser modelo 2018 o posterior, contar con 4 puertas, aire acondicionado en óptimas condiciones, seguro comercial al día y pasar una revisión técnica e higiénica presencial en nuestras oficinas locales.",
      },
      {
        audience: "passenger",
        question:
          "¿Ofrecen soluciones de movilidad corporativa para empresas?",
        answer:
          "Sí, contamos con un área dedicada para cuentas corporativas. Ofrecemos facturación mensual unificada, paneles de control para administrar traslados del personal y tarifas corporativas especiales.",
      },
      {
        audience: "passenger",
        question: "¿Cómo funciona el sistema de Puntos Rewards?",
        answer:
          "Cada kilómetro recorrido en TravelCab acumula puntos automáticamente en tu perfil del ecosistema. Estos puntos pueden ser canjeados por descuentos en tus próximos viajes o beneficios exclusivos con partners.",
      },
      {
        audience: "passenger",
        question: "¿Qué es el servicio de Auto Rural Compartido (ARC)?",
        answer:
          "ARC es una alternativa económica diseñada para viajes interurbanos o rurales. Permite a varios pasajeros compartir un mismo trayecto planificado, reduciendo el costo del viaje hasta en un 35% por persona.",
      },
      {
        audience: "all",
        question: "¿Quién es la IA 'Travis' y cómo me ayuda?",
        answer:
          "Travis es nuestro asistente virtual inteligente disponible las 24 horas en WhatsApp. Está capacitado para cotizar tarifas, responder dudas sobre los servicios y guiar de forma rápida a los conductores en su proceso de registro.",
      },
      {
        audience: "driver",
        question:
          "¿Los conductores reciben capacitación antes de empezar?",
        answer:
          "Absolutamente. Todos los choferes de la red completan de manera obligatoria una inducción integral en servicio de atención premium al cliente, normas de seguridad vial, conducción defensiva y uso del despachador digital.",
      },
    ],
  },

  // ─── 6. CONTACTO, FOOTER 100% EDITABLE, REDES & LEGALES ─────────────────────
  contact: {
    phone: "0810-220-0018",
    whatsapp: "https://wa.me/5493812000712",
    whatsappDisplay: "+54 9 381 200-0712",
  },

  footer: {
    showLogo: true,
    logoUrl: "/assets/travelcab_blanco.svg",
    logoAlt: "TravelCab",
    brand: "TravelCab",
    description: "",
    // Links del footer (todos editables y ocultables)
    showQuienesSomos: true,
    quienesSomosLabel: "Quiénes Somos",
    showTerminos: true,
    terminosLabel: "Términos y Condiciones",
    showPrivacidad: true,
    privacidadLabel: "Políticas de Privacidad",
    showCookies: true,
    cookiesLabel: "Cookies",
    cookiesUrl: "/politica-de-cookies",
    showEliminacionDatos: true,
    eliminacionDatosLabel: "Eliminación de Datos",
    eliminacionDatosUrl: "/eliminacion-de-datos",
    showTrabajaConNosotros: true,
    trabajaConNosotrosLabel: "Trabajá con Nosotros",
    trabajaConNosotrosUrl: "https://travelapp.ar/#trabaja-con-nosotros",
    customLinks: [] as TravelCabCustomLink[],
    // Bloques visibles en footer
    showContactRow: true,
    showPhone: true,
    showWhatsapp: true,
    showSocials: true,
    showLegalSeals: true,
    showLegalLine: true,
    // Datos comerciales y fiscales (100% editables, domicilio comercial separado del fiscal)
    copyright:
      "© 2026 TravelCab. Todos los derechos reservados. Una marca de TravelApp s.a.s.",
    razonSocial: COMPANY_LEGAL_INFO.razonSocial,
    cuit: COMPANY_LEGAL_INFO.cuit,
    domicilioComercial: "San Miguel de Tucumán, Tucumán, Argentina",
    emailOficial: COMPANY_LEGAL_INFO.emailOficial,
    legalLineOverride: "",
  },

  redesSociales: {
    facebook: "https://www.facebook.com/travelcab.ar",
    instagram: "https://www.instagram.com/travelcab.ar",
    messenger: "https://m.me/travelcab.ar",
    whatsapp: "https://wa.me/5493812000712",
    youtube: "",
    tiktok: "https://www.tiktok.com/@travis.ia.travelapp",
  },

  sellosLegales: {
    arcaQr: "",
    baseDatosSello: "",
    arcaQrUrl: "",
    baseDatosSelloUrl: "",
  },

  legales: {
    quienesSomos:
      "### Quiénes Somos en TravelCab\n\nSomos una unidad de negocios de movilidad y transporte premium operada por TravelApp S.A.S. (CUIT 30-71922034-3), nacida con la misión de conectar a personas con choferes altamente calificados de forma segura, puntual y transparente.\n\nContamos con soporte local dedicado las 24 horas y asistencia inteligente de IA a través de Travis en WhatsApp. Creemos en esquemas justos para nuestros conductores asociados mediante nuestro modelo híbrido de comisión o membresía fija y en premiar la fidelidad de nuestros usuarios con el sistema TravelApp Rewards.",
    terminosCondiciones: getDefaultTermsText("travelcab"),
    politicasPrivacidad: getDefaultPrivacyText("travelcab"),
  },
};

export type TravelCabCmsData = typeof DEFAULT_TRAVELCAB_CMS;

function mergeSection<T extends Record<string, any>>(base: T, override: any): T {
  if (!override || typeof override !== "object") return { ...base };
  const result: Record<string, any> = { ...base };
  for (const key of Object.keys(override)) {
    if (override[key] !== undefined && override[key] !== null) {
      result[key] = override[key];
    }
  }
  return result as T;
}

export function mergeTravelCabCms(raw: any): TravelCabCmsData {
  if (!raw || typeof raw !== "object") return DEFAULT_TRAVELCAB_CMS;
  return {
    ...DEFAULT_TRAVELCAB_CMS,
    ...raw,
    header: mergeSection(DEFAULT_TRAVELCAB_CMS.header, raw.header),
    sections: mergeSection(DEFAULT_TRAVELCAB_CMS.sections, raw.sections),
    nosotros: mergeSection(DEFAULT_TRAVELCAB_CMS.nosotros, raw.nosotros),
    hero: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.hero, raw.hero),
      stats: Array.isArray(raw.hero?.stats)
        ? raw.hero.stats
        : DEFAULT_TRAVELCAB_CMS.hero.stats,
    },
    pasajeroHero: mergeSection(DEFAULT_TRAVELCAB_CMS.pasajeroHero, raw.pasajeroHero),
    conductorHero: mergeSection(DEFAULT_TRAVELCAB_CMS.conductorHero, raw.conductorHero),
    dispatcher: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.dispatcher, raw.dispatcher),
      whatsappConfig: mergeSection(
        DEFAULT_TRAVELCAB_CMS.dispatcher.whatsappConfig,
        raw.dispatcher?.whatsappConfig
      ),
    },
    serviceModalitiesSection: mergeSection(
      DEFAULT_TRAVELCAB_CMS.serviceModalitiesSection,
      raw.serviceModalitiesSection
    ),
    serviceModalities: Array.isArray(raw.serviceModalities)
      ? raw.serviceModalities
      : DEFAULT_TRAVELCAB_CMS.serviceModalities,
    categoriasSection: mergeSection(
      DEFAULT_TRAVELCAB_CMS.categoriasSection,
      raw.categoriasSection
    ),
    servicios: Array.isArray(raw.servicios)
      ? raw.servicios
      : DEFAULT_TRAVELCAB_CMS.servicios,
    passengers: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.passengers, raw.passengers),
      benefits: Array.isArray(raw.passengers?.benefits)
        ? raw.passengers.benefits
        : DEFAULT_TRAVELCAB_CMS.passengers.benefits,
    },
    tiposTrabajo: mergeSection(DEFAULT_TRAVELCAB_CMS.tiposTrabajo, raw.tiposTrabajo),
    drivers: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.drivers, raw.drivers),
      benefits: Array.isArray(raw.drivers?.benefits)
        ? raw.drivers.benefits
        : DEFAULT_TRAVELCAB_CMS.drivers.benefits,
    },
    driverSplitPayments: mergeSection(
      DEFAULT_TRAVELCAB_CMS.driverSplitPayments,
      raw.driverSplitPayments
    ),
    driverRequirements: mergeSection(
      DEFAULT_TRAVELCAB_CMS.driverRequirements,
      raw.driverRequirements
    ),
    resumenRewards: mergeSection(
      DEFAULT_TRAVELCAB_CMS.resumenRewards,
      raw.resumenRewards
    ),
    promoPushPop: mergeSection(DEFAULT_TRAVELCAB_CMS.promoPushPop, raw.promoPushPop),
    faq: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.faq, raw.faq),
      items: Array.isArray(raw.faq?.items)
        ? raw.faq.items
        : DEFAULT_TRAVELCAB_CMS.faq.items,
    },
    contact: mergeSection(DEFAULT_TRAVELCAB_CMS.contact, raw.contact),
    footer: {
      ...mergeSection(DEFAULT_TRAVELCAB_CMS.footer, raw.footer),
      customLinks: Array.isArray(raw.footer?.customLinks)
        ? raw.footer.customLinks
        : DEFAULT_TRAVELCAB_CMS.footer.customLinks,
    },
    redesSociales: mergeSection(DEFAULT_TRAVELCAB_CMS.redesSociales, raw.redesSociales),
    sellosLegales: mergeSection(DEFAULT_TRAVELCAB_CMS.sellosLegales, raw.sellosLegales),
    legales: mergeSection(DEFAULT_TRAVELCAB_CMS.legales, raw.legales),
  };
}
