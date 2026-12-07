export type BusinessUnitKey =
  | "ecosistema"
  | "experience"
  | "travelcab"
  | "conductores"
  | "rewards"
  | "afiliados"
  | "lunaviajera";

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface BusinessUnitLegalProfile {
  key: BusinessUnitKey;
  slug: string;
  aliases: string[];
  name: string;
  shortName: string;
  tagline: string;
  domain: string;
  homeHref: string;
  accentColor: string;
  contactEmail: string;
  privacySummary: string;
  termsSummary: string;
  privacySections: LegalSection[];
  termsSections: LegalSection[];
}

export const COMPANY_LEGAL_INFO = {
  razonSocial: "TravelApp S.A.S.",
  cuit: "30-71922034-3",
  domicilioFiscal: "Perú 1961, Yerba Buena, Provincia de Tucumán, C.P. 4107, República Argentina",
  domicilioCorto: "Perú 1961, Yerba Buena, Tucumán (CP 4107)",
  rnbdResponsableLegajo: "RL-2026-33764374-APN-DNPDP#AAIP",
  rnbdConstancia: "IF-2026-33764382-APN-DNPDP#AAIP",
  rnbdFechaInscripcion: "6 de abril de 2026",
  emailOficial: "hola@travelapp.ar",
  telefonoOficial: "0810-220-0018",
  whatsappOficial: "+54 9 381 200-0712",
  whatsappUrl: "https://wa.me/5493812000712",
  ultimaActualizacion: "7 de diciembre de 2026",
  aaipLeyendaAcceso:
    "El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N.º 25.326.",
  aaipLeyendaOrganoControl:
    "La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, Órgano de Control de la Ley N.º 25.326, tiene la atribución de atender las denuncias y reclamos que se interpongan con relación al incumplimiento de las normas sobre protección de datos personales (www.argentina.gob.ar/aaip).",
} as const;

const COMMON_PRIVACY_TAIL_SECTIONS: LegalSection[] = [
  {
    id: "transferencia-internacional",
    title: "Transferencia Internacional de Datos y Encargados de Tratamiento",
    paragraphs: [
      `Para operar nuestra infraestructura tecnológica, ${COMPANY_LEGAL_INFO.razonSocial} utiliza proveedores de nube y servicios tecnológicos de primer nivel internacional, cuyos servidores pueden encontrarse fuera de la República Argentina (principalmente en Estados Unidos de América), incluyendo Google Cloud Platform / Firebase (alojamiento de bases de datos, autenticación, almacenamiento y mensajería push), Google Maps Platform (geolocalización y rutas), Google Gemini AI (asistencia automatizada Travis IA), Vercel Inc. (alojamiento web), Meta Platforms Inc. (WhatsApp Cloud API, Messenger e Instagram), ManyChat y Zapier.`,
      "Asimismo, para la gestión de cobros, emisión de pasajes y telefonía intervienen proveedores y pasarelas especializadas como Mercado Pago, Nave (Banco Galicia), Central de Pasajes y Anura Cloud PBX, cada uno sujeto a sus propias normas de seguridad y privacidad.",
      "Dado que algunos de los países de destino pueden no contar con legislación equivalente según los criterios de la Agencia de Acceso a la Información Pública (AAIP), las transferencias internacionales se realizan conforme al artículo 12 de la Ley N.º 25.326 y la Disposición DNPDP N.º 60-E/2016, respaldadas por el consentimiento expreso del titular al aceptar la presente Política y/o cláusulas contractuales y estándares internacionales de protección de datos.",
    ],
  },
  {
    id: "seguridad-conservacion",
    title: "Seguridad, Confidencialidad y Plazos de Conservación",
    paragraphs: [
      `${COMPANY_LEGAL_INFO.razonSocial} adopta medidas técnicas y organizativas razonables conforme al artículo 9 de la Ley N.º 25.326 para garantizar la seguridad y confidencialidad de los datos personales, evitando su adulteración, pérdida, consulta o tratamiento no autorizado. Entre dichas medidas se incluyen cifrado en tránsito mediante HTTPS/TLS, autenticación segura, controles de acceso basados en roles (RBAC), reglas estrictas de seguridad en base de datos, registros de auditoría inmutables y firma criptográfica en notificaciones de pago.`,
      "Conservaremos sus datos personales únicamente durante el tiempo necesario para cumplir con las finalidades para las que fueron recabados, mantener activa su relación contractual o cuenta en el ecosistema, y cumplir con plazos legales de conservación tributaria, contable y comercial vigentes en la República Argentina (incluyendo el plazo de diez años previsto en el Código Civil y Comercial de la Nación y normativa de ARCA).",
    ],
  },
  {
    id: "derechos-arco",
    title: "Derechos de los Titulares (ARCO) y Eliminación de Cuenta y Datos",
    paragraphs: [
      `Como titular de sus datos personales, usted puede ejercer en cualquier momento sus derechos de acceso, rectificación, actualización, supresión y confidencialidad (Ley N.º 25.326), así como solicitar la baja definitiva de su cuenta y la eliminación de los datos personales no sujetos a obligación legal de conservación.`,
      `Para ejercer cualquiera de estos derechos o solicitar la eliminación de su cuenta y datos (tanto en nuestros sitios web como en nuestras aplicaciones móviles de Android e iOS), envíe un correo electrónico a ${COMPANY_LEGAL_INFO.emailOficial} indicando en el asunto "Protección de Datos Personales — Derechos ARCO" o "Eliminación de Cuenta", junto con su nombre completo, DNI/CUIT y el correo o teléfono registrado para verificar su identidad. También puede remitir solicitud escrita a ${COMPANY_LEGAL_INFO.domicilioFiscal}.`,
      "Responderemos las solicitudes de acceso dentro de los diez (10) días corridos y las solicitudes de rectificación, actualización o supresión dentro de los cinco (5) días hábiles, conforme los artículos 14 y 16 de la Ley N.º 25.326. Consulte el detalle operativo de baja en nuestra página de Eliminación de Datos (/eliminacion-de-datos).",
    ],
  },
  {
    id: "autoridad-control",
    title: "Autoridad de Control y Leyendas Obligatorias (Resolución AAIP N.º 14/2018)",
    paragraphs: [
      COMPANY_LEGAL_INFO.aaipLeyendaAcceso,
      COMPANY_LEGAL_INFO.aaipLeyendaOrganoControl,
      `${COMPANY_LEGAL_INFO.razonSocial} se encuentra inscripta en el Registro de Responsables de Bases de Datos Personales de la Dirección Nacional de Protección de Datos Personales (AAIP) bajo el Legajo N.º ${COMPANY_LEGAL_INFO.rnbdResponsableLegajo} (Constancia ${COMPANY_LEGAL_INFO.rnbdConstancia}, fecha ${COMPANY_LEGAL_INFO.rnbdFechaInscripcion}). ${COMPANY_LEGAL_INFO.razonSocial} podrá actualizar esta Política de Privacidad para reflejar cambios normativos u operativos, publicando la versión vigente con su fecha de actualización en todos sus sitios web y aplicaciones.`,
    ],
  },
];

const COMMON_TERMS_TAIL_SECTIONS: LegalSection[] = [
  {
    id: "asistente-travis",
    title: "Uso del Asistente Virtual Travis IA y Canales Omnicanal",
    paragraphs: [
      "El ecosistema pone a disposición de los usuarios a Travis, un asistente virtual impulsado por inteligencia artificial disponible vía web, WhatsApp, Instagram y Messenger. Las respuestas, cotizaciones estimativas o sugerencias generadas por Travis tienen carácter informativo y orientativo. Toda contratación definitiva queda perfeccionada únicamente al confirmarse la reserva, emitirse el comprobante o voucher oficial y verificarse la acreditación del pago o seña correspondiente.",
    ],
  },
  {
    id: "propiedad-intelectual",
    title: "Propiedad Intelectual e Industrial",
    paragraphs: [
      `Todas las marcas, nombres comerciales, isotipos, diseños gráficos, textos, software, aplicaciones móviles, bases de datos y contenidos presentes en las plataformas (incluyendo TravelApp, TravelMarket, TravelApp Experience, TravelCab, TravelApp Rewards, TravelApp Afiliados, Luna Viajera y Travis) son propiedad exclusiva de ${COMPANY_LEGAL_INFO.razonSocial} o se utilizan bajo licencia de sus titulares. Queda prohibida su reproducción, copia, ingeniería inversa, distribución o uso comercial no autorizado.`,
    ],
  },
  {
    id: "ley-aplicable-jurisdiccion",
    title: "Ley Aplicable, Protección al Consumidor y Jurisdicción",
    paragraphs: [
      `Los presentes Términos y Condiciones se rigen por las leyes de la República Argentina, en especial el Código Civil y Comercial de la Nación, la Ley N.º 24.240 de Defensa del Consumidor y sus normas reglamentarias, y la Ley N.º 25.326 de Protección de Datos Personales.`,
      `Para toda controversia derivada de relaciones comerciales entre empresas, conductores independientes, afiliados o comercios adheridos, las partes se someten a la jurisdicción de los Tribunales Ordinarios de la Provincia de Tucumán. En el caso de consumidores finales, será de aplicación el fuero correspondiente al domicilio real del consumidor conforme el artículo 36 de la Ley N.º 24.240.`,
      `Para consultas, reclamos o notificaciones legales dirigirse a ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal}, correo electrónico ${COMPANY_LEGAL_INFO.emailOficial} y teléfono ${COMPANY_LEGAL_INFO.telefonoOficial}.`,
    ],
  },
];

export const LEGAL_UNITS: Record<BusinessUnitKey, BusinessUnitLegalProfile> = {
  ecosistema: {
    key: "ecosistema",
    slug: "ecosistema",
    aliases: ["travelapp", "ecosistema", "ota", "travelmarket", "buses", "pasajes", "usuarios"],
    name: "TravelApp Ecosistema Unificado (Usuarios & Pasajeros)",
    shortName: "TravelApp (Ecosistema)",
    tagline: "Términos y Política de Privacidad unificados para usuarios de TravelApp, Experience, Rewards, Afiliados y TravelCab.",
    domain: "travelapp.ar",
    homeHref: "/landing/ecosistema",
    accentColor: "#0A2A5B",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Política de privacidad unificada del ecosistema (TravelApp, Experience, Rewards, Afiliados y TravelCab Pasajeros), incluyendo tratamiento estricto de datos sensibles de la Ficha de Viaje/Salud, documentos de identidad, grupo familiar y geolocalización.",
    termsSummary:
      "Condiciones generales unificadas para usuarios y pasajeros de TravelApp (OTA y Boletería de Micros), Experience, Rewards, cupones de Afiliados y TravelCab Movilidad.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Responsable del Tratamiento y Alcance Unificado del Ecosistema",
        paragraphs: [
          `El responsable de las bases de datos y del tratamiento de los datos personales recolectados en todo el ecosistema digital es ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal}, teléfono ${COMPANY_LEGAL_INFO.telefonoOficial}, correo electrónico oficial ${COMPANY_LEGAL_INFO.emailOficial} y Legajo AAIP N.º ${COMPANY_LEGAL_INFO.rnbdResponsableLegajo}.`,
          "La presente Política de Privacidad rige de forma unificada para todos los usuarios, viajeros y pasajeros que utilicen nuestras plataformas web y aplicaciones móviles (Android e iOS): TravelApp & TravelMarket (travelapp.ar y boletería /buses), TravelApp Experience (experience.travelapp.ar), TravelApp Rewards (rewards.travelapp.ar), uso de cupones/enlaces de TravelApp Afiliados (afiliados.travelapp.ar), TravelCab Pasajeros (travelcab.ar y app TravelApp Cliente) y Coordinación de Grupos.",
        ],
      },
      {
        id: "datos-recolectados",
        title: "2. Datos Personales Recolectados (Incluyendo Ficha de Cliente / Ficha de Viaje)",
        paragraphs: [
          "Según los servicios del ecosistema que utilice, recolectamos únicamente los datos personales necesarios para gestionar su cuenta, su Ficha de Viaje, sus reservas y las obligaciones legales aplicables:",
        ],
        bullets: [
          "Datos identificativos y documentación oficial (con respaldo digital): nombre y apellido, tipo y número de documento (DNI, Pasaporte u otro), número y fecha de vencimiento de pasaporte, fecha de nacimiento, género, nacionalidad, ocupación, fotografía de perfil opcional y fotografías digitales del DNI (frente y dorso) y/o Pasaporte cargadas voluntariamente en la Ficha de Cliente para emitir pasajes, check-in y trámites migratorios.",
          "Datos de contacto, domicilio y facturación (ARCA): correo electrónico, teléfono/WhatsApp, domicilio completo (calle, altura, departamento, ciudad, provincia y código postal), condición fiscal (Consumidor Final, Responsable Inscripto, Monotributista o Exento), CUIT/CUIL y razón social para facturación electrónica.",
          "Grupo familiar, acompañantes y menores de edad: nombre completo, parentesco, DNI/Pasaporte, vencimiento de pasaporte, fecha de nacimiento, género y requerimientos dietarios de acompañantes. Cuando el usuario registre datos de menores de edad, declara ejercer la responsabilidad parental o tutela legal y otorga consentimiento expreso exclusivamente para la emisión de pasajes, reservas hoteleras, seguros de asistencia al viajero y controles migratorios.",
          "Preferencias de viaje VIP, reservas y Rewards: preferencias de asiento, habitación, programa y número de viajero frecuente, historial de compras en TravelMarket y Experience, número de boleto de micro para acreditación de puntos y movimientos/canjes QR en TravelApp Rewards.",
          "Geolocalización (GPS en primer plano) y permisos de dispositivo (TravelCab y App Móvil): ubicación precisa del dispositivo únicamente mientras la aplicación está en uso para identificar punto de origen, mostrar móviles cercanos, calcular rutas y seguir el traslado en tiempo real; acceso a cámara y galería (escaneo QR de vehículos/comercios y carga de documentos); notificaciones push; y autenticación biométrica local (Face ID / Huella), la cual es procesada exclusivamente por el sistema operativo de su dispositivo sin enviarse ni almacenarse en nuestros servidores.",
          "Datos de pago, comunicaciones y postulaciones: comprobantes e identificadores de transacción (TravelApp S.A.S. no almacena datos completos de tarjetas, procesados por Mercado Pago, Nave Banco Galicia y Central de Pasajes), mensajes omnicanal con Travis IA y soporte (WhatsApp, webchat, Instagram, Messenger y llamadas vía Anura Cloud PBX), postulaciones laborales (CV) y cookies técnicas/analíticas (/politica-de-cookies).",
        ],
      },
      {
        id: "datos-sensibles-salud",
        title: "3. Tratamiento Especial de Datos Sensibles (Ficha Médica, Salud y Emergencias)",
        paragraphs: [
          "En la sección Salud & Seguridad de la Ficha de Cliente / Ficha de Viaje, el usuario puede optar por informar datos catalogados como sensibles por el artículo 2 de la Ley N.º 25.326: alergias, condiciones médicas preexistentes, notas médicas, restricciones dietarias o alimentarias, requerimientos de asistencia de movilidad o accesibilidad, cobertura de seguro médico o asistencia al viajero (compañía aseguradora) y contacto de emergencia (nombre, teléfono y parentesco).",
          "CONSENTIMIENTO EXPRESO Y FINALIDAD ESTRICTA: Conforme el artículo 7 de la Ley N.º 25.326, la carga de estos datos sensibles es estrictamente voluntaria y no condiciona el acceso básico a la plataforma. Se recolectan únicamente con el consentimiento expreso del titular y con la finalidad exclusiva de adaptar prestaciones turísticas o de transporte (menús especiales, asistencia en aeropuertos o traslados), emitir pólizas de asistencia al viajero y asistir al pasajero ante emergencias médicas.",
          "RESGUARDO REFORZADO Y PROHIBICIÓN DE USO COMERCIAL: Los datos sensibles de salud cuentan con cifrado en tránsito (HTTPS/TLS) y controles estrictos de acceso basado en roles (RBAC). Bajo ninguna circunstancia serán utilizados para fines publicitarios, perfilado comercial ni cedidos a terceros ajenos a la prestación asistencial o turística contratada (pudiendo comunicarse únicamente a aseguradoras médicas, prestadores turísticos/aerolíneas o coordinadores asignados cuando sea indispensable para su atención o seguridad).",
        ],
      },
      {
        id: "finalidades",
        title: "4. Finalidades del Tratamiento y Base Legal",
        paragraphs: [
          "Tratamos sus datos personales sobre la base de su consentimiento libre, expreso e informado (art. 5 Ley N.º 25.326), la ejecución de contratos turísticos, de experiencias y de intermediación en movilidad, y el cumplimiento de obligaciones legales y fiscales:",
        ],
        bullets: [
          "Cotizar, reservar, emitir vouchers y coordinar paquetes emisivos, salidas grupales acompañadas, experiencias receptivas, pasajes de micro (Central de Pasajes) y seguros de asistencia al viajero.",
          "Conectar solicitudes de traslado en TravelCab con Conductores Independientes cercanos, brindar seguimiento en vivo, chat en viaje y monitoreo de seguridad 24/7.",
          "Gestionar su Travel Wallet, acreditar y validar canjes QR de Puntos TravelApp Rewards y aplicar descuentos por códigos de Afiliados/Embajadores.",
          "Emitir comprobantes fiscales ante ARCA, procesar reembolsos, atender solicitudes del Botón de Arrepentimiento, prevenir fraudes y brindar asistencia omnicanal 24/7 mediante Travis IA y asesores humanos.",
          "Enviar comunicaciones promocionales únicamente cuando exista consentimiento o relación comercial previa, garantizando siempre un mecanismo simple y gratuito de baja (art. 27 Ley N.º 25.326).",
        ],
      },
      {
        id: "cesion-datos",
        title: "5. Destinatarios y Cesión Estrictamente Necesaria de Datos",
        paragraphs: [
          `TravelApp S.A.S. no vende, alquila ni comercializa bases de datos personales. Sus datos únicamente podrán ser comunicados en la medida estrictamente necesaria para ejecutar los servicios solicitados a operadores mayoristas, aerolíneas, hoteles, empresas de ómnibus, compañías de asistencia al viajero, conductores independientes asignados en TravelCab (limitado a nombre, origen/destino y contacto canalizado durante el viaje activo), comercios adheridos a Rewards (validación de canje QR), pasarelas de pago (Mercado Pago, Nave Banco Galicia y Central de Pasajes) y autoridades competentes cuando medie obligación legal o requerimiento judicial.`,
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "objeto-alcance-unificado",
        title: "1. Identificación del Titular y Alcance Unificado del Ecosistema",
        paragraphs: [
          `Los presentes Términos y Condiciones regulan de manera unificada el acceso, registro y uso por parte de usuarios, viajeros y pasajeros de todas las plataformas web y aplicaciones móviles operadas por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal}:`,
        ],
        bullets: [
          "TravelApp & TravelMarket (travelapp.ar, /marketplace y Boletería Oficial de Micros /buses): paquetes turísticos emisivos, salidas grupales acompañadas y pasajes de ómnibus.",
          "TravelApp Experience (experience.travelapp.ar): excursiones, actividades receptivas y experiencias turísticas.",
          "TravelApp Rewards (rewards.travelapp.ar): programa oficial de fidelización, Travel Wallet, Puntos Travel y canjes QR.",
          "TravelApp Afiliados (afiliados.travelapp.ar): uso de cupones de descuento y enlaces promocionales de embajadores.",
          "TravelCab Pasajeros (travelcab.ar y app TravelApp Cliente): intermediación tecnológica para movilidad urbana, Auto Rural Compartido (ARC) y traslados.",
        ],
      },
      {
        id: "ota-buses-experience",
        title: "2. TravelApp OTA, TravelMarket, Experience y Boletería de Micros",
        paragraphs: [
          `${COMPANY_LEGAL_INFO.razonSocial} comercializa salidas grupales propias y actúa como intermediario comercial en la contratación de paquetes, alojamientos, cruceros, excursiones y servicios provistos por operadores mayoristas, aerolíneas, hoteles y prestadores locales, bajo el Código Civil y Comercial de la Nación y la Ley N.º 24.240 de Defensa del Consumidor.`,
          "En la Boletería Oficial de Micros (/buses), la emisión de pasajes se realiza mediante integración oficial con Central de Pasajes; las condiciones de equipaje, cambios y devoluciones se rigen por la normativa de la CNRT y la empresa transportista elegida.",
          "En TravelApp Experience, las actividades al aire libre o excursiones quedan sujetas a condiciones climáticas, cupos mínimos y horarios informados en cada voucher.",
        ],
      },
      {
        id: "travelcab-pasajeros",
        title: "3. TravelCab Pasajeros: Intermediación Tecnológica, Tarifas y Pagos",
        paragraphs: [
          "En la unidad TravelCab, TravelApp S.A.S. actúa exclusivamente como plataforma tecnológica de intermediación que conecta a Pasajeros con Conductores Independientes debidamente verificados. TravelApp S.A.S. no es empresa de transporte ni empleadora de los conductores.",
          "Las tarifas mostradas en la aplicación antes de confirmar el viaje son determinadas por la plataforma sin opción de negociación, pudiendo ajustarse únicamente por demoras de espera superiores al período de cortesía, peajes o cambios de ruta solicitados por el pasajero. Los usuarios invitados pueden abonar en efectivo al conductor; los usuarios registrados pueden abonar en efectivo, transferencia, Mercado Pago o Puntos Rewards según disponibilidad.",
          "El pasajero se compromete a mantener una conducta respetuosa, utilizar cinturón de seguridad, no transportar elementos ilícitos ni dañar el vehículo. Cancelaciones fuera del margen de tolerancia o inasistencia al punto de encuentro podrán generar cargos compensatorios.",
        ],
      },
      {
        id: "rewards-y-afiliados",
        title: "4. Programa TravelApp Rewards y Cupones de Afiliados",
        paragraphs: [
          "Los usuarios registrados acumulan Puntos Travel por reservas confirmadas, boletos de micro validados y traslados elegibles. Los puntos son personales, intransferibles, carecen de valor monetario fuera del ecosistema y no son canjeables por dinero en efectivo; su canje se valida presencialmente mediante código QR en comercios adheridos o dentro de las plataformas habilitadas.",
          "Los cupones o enlaces de embajadores/afiliados aplican descuentos promocionales sujetos a vigencia, tope de uso y condiciones específicas de cada campaña, reservándose TravelApp S.A.S. la facultad de anular beneficios ante uso fraudulento o cuentas duplicadas.",
        ],
      },
      {
        id: "precios-documentacion-arrepentimiento",
        title: "5. Precios, Documentación de Viaje y Botón de Arrepentimiento",
        paragraphs: [
          "Las tarifas se expresan en Pesos Argentinos (ARS) o Dólares Estadounidenses (USD) detallando tributos vigentes. Es exclusiva responsabilidad del pasajero contar con documentación personal, sanitaria y migratoria vigente (DNI, pasaporte con vigencia mínima exigida, visas y autorizaciones de viaje para menores de edad) y verificar la veracidad de los datos cargados en su Ficha de Viaje.",
          "Conforme el artículo 34 de la Ley N.º 24.240, el artículo 1110 del Código Civil y Comercial de la Nación y la Resolución SCI N.º 424/2020, el consumidor cuenta con el Botón de Arrepentimiento para revocar contrataciones a distancia dentro de los diez (10) días corridos desde la celebración del contrato, sin costo ni penalidad, siempre que el servicio no haya sido ya consumido o emitido bajo excepciones legales aplicables.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },


  experience: {
    key: "experience",
    slug: "experience",
    aliases: ["experience", "experiences", "receptivo", "excursiones"],
    name: "TravelApp Experience",
    shortName: "TravelApp Experience",
    tagline: "Turismo receptivo, excursiones guiadas, traslados en destino y plataforma Mi Viaje.",
    domain: "experience.travelapp.ar",
    homeHref: "/landing/experience",
    accentColor: "#0071E3",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Tratamiento de datos de viajeros en excursiones receptivas, pick-up hotelero, seguros de actividad, coordinación grupal Mi Viaje y App TravelApp Coordinador.",
    termsSummary:
      "Condiciones de reserva Time-to-Pay, pick-up en hoteles, seguridad en excursiones, cambios climáticos, Mi Viaje y cancelaciones en TravelApp Experience.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Responsable del Tratamiento",
        paragraphs: [
          `TravelApp Experience es una unidad de negocios operada por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio fiscal y legal en ${COMPANY_LEGAL_INFO.domicilioFiscal} y correo electrónico oficial ${COMPANY_LEGAL_INFO.emailOficial}.`,
          "Esta Política rige los datos personales tratados a través de experience.travelapp.ar, su catálogo receptivo (/landing/experience/marketplace), la experiencia digital Mi Viaje, el portal de recepciones hoteleras y la aplicación móvil TravelApp Coordinador (ar.travelapp.coordinator).",
        ],
      },
      {
        id: "datos-recolectados",
        title: "2. Datos Personales Recolectados",
        paragraphs: [
          "Para la correcta prestación, aseguramiento y coordinación de excursiones y traslados receptivos recolectamos:",
        ],
        bullets: [
          "Datos del titular y acompañantes: nombre completo, DNI o pasaporte, correo electrónico, teléfono/WhatsApp y edad (para tarifas menores y pólizas de seguro).",
          "Datos logísticos de destino: hotel o dirección de pick-up, horarios de vuelo o arribo en terminal, restricciones alimentarias o requerimientos de accesibilidad informados voluntariamente por el pasajero.",
          "Datos operativos de la función Mi Viaje: vouchers digitales, lista de pasajeros (rooming/manifiesto), mensajes del chat grupal del viaje y fotografías compartidas durante la salida por coordinadores o participantes.",
          "Datos de pago y facturación: referencias de pago de Mercado Pago o Nave (Banco Galicia) y datos fiscales ante ARCA.",
          "Datos de coordinadores y prestadores locales: datos identificativos, habilitaciones de guías y credenciales de acceso a TravelApp Coordinador.",
        ],
      },
      {
        id: "finalidades",
        title: "3. Finalidades y Uso de Imágenes en Viajes Grupales",
        paragraphs: [
          "Sus datos se utilizan exclusivamente para emitir reservas y seguros obligatorios de pasajeros, coordinar horarios de búsqueda en hoteles, asignar vehículos habilitados y guías, habilitar la sección Mi Viaje, acreditar puntos TravelApp Rewards y cumplir obligaciones tributarias y de defensa del consumidor.",
          "Respecto de las fotografías cargadas en la galería en vivo de Mi Viaje, su acceso está restringido a los usuarios autenticados vinculados al viaje. En caso de que algún pasajero no desee aparecer en material fotográfico o solicite retirar una imagen, podrá requerirlo en cualquier momento al coordinador o escribiendo a hola@travelapp.ar.",
        ],
      },
      {
        id: "cesion",
        title: "4. Prestadores Receptivos y Aseguradoras",
        paragraphs: [
          "Los datos estrictamente necesarios (nombre, documento, teléfono y hotel de pick-up) se comparten únicamente con los transportistas habilitados, guías locales, coordinadores asignados, hoteles receptivos y compañías aseguradoras que intervienen en la excursión contratada.",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "objeto",
        title: "1. Objeto y Alcance del Servicio Receptivo",
        paragraphs: [
          `Los presentes Términos y Condiciones regulan la contratación de excursiones guiadas, experiencias turísticas receptivas, traslados punto a punto y salidas grupales ofrecidos en experience.travelapp.ar bajo titularidad de ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}.`,
        ],
      },
      {
        id: "reservas-time-to-pay",
        title: "2. Reservas, Plazo Time-to-Pay y Confirmación",
        paragraphs: [
          "Cada reserva generada en TravelApp Experience cuenta con un plazo límite de pago (Time-to-Pay) informado antes de confirmar la operación según la anticipación de la salida. Si el pago o la seña correspondiente no se acredita dentro de dicho plazo, la reserva podrá vencer y liberarse automáticamente el cupo sin obligación de reserva posterior.",
          "La plaza queda garantizada únicamente con la acreditación del pago y la emisión del voucher digital oficial.",
        ],
      },
      {
        id: "operacion-clima",
        title: "3. Pick-up, Puntualidad, Clima y Seguridad Operativa",
        paragraphs: [
          "Los pasajeros deben presentarse en el lobby del hotel o punto de encuentro acordado con al menos diez (10) minutos de anticipación. Transcurrida la tolerancia operativa sin presentación del pasajero (no-show), el vehículo continuará su recorrido para no perjudicar al resto del grupo.",
          "Las excursiones al aire libre, de montaña o altura (como Valles Calchaquíes, Salinas Grandes, Yungas y circuitos del NOA) están sujetas a condiciones climáticas, estado de rutas y disposiciones de defensa civil o parques. Por razones de seguridad, el operador o guía podrá modificar el orden del itinerario, reprogramar la fecha o cancelar la salida; en caso de cancelación operativa por fuerza mayor imputable al clima o rutas, el pasajero podrá optar por reprogramación sin cargo o reintegro íntegro de lo abonado.",
        ],
      },
      {
        id: "mi-viaje-conducta",
        title: "4. Aptitud Física, Menores y Uso de Mi Viaje",
        paragraphs: [
          "Es responsabilidad del viajero verificar el nivel de dificultad, altitud y recomendaciones de vestimenta de cada experiencia antes de reservar. Los menores de 18 años deben viajar acompañados por un adulto responsable.",
          "En la función Mi Viaje (chat grupal y galería de fotos), los usuarios se comprometen a mantener un trato respetuoso y no publicar contenidos ofensivos o que vulneren derechos de terceros.",
        ],
      },
      {
        id: "cancelaciones-arrepentimiento",
        title: "5. Cancelaciones y Botón de Arrepentimiento",
        paragraphs: [
          "El consumidor cuenta con el Botón de Arrepentimiento (Ley N.º 24.240 y Res. SCI N.º 424/2020) para revocar compras online dentro de los diez (10) días corridos desde la contratación, siempre que el servicio no haya sido efectivamente prestado. Para cancelaciones posteriores al plazo legal de arrepentimiento, se aplicará la política de reprogramación o devolución publicada en la ficha de cada excursión.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },


  travelcab: {
    key: "travelcab",
    slug: "travelcab",
    aliases: ["travelcab", "cab", "movilidad", "pasajeros"],
    name: "TravelCab Movilidad",
    shortName: "TravelCab",
    tagline: "Plataforma de movilidad urbana, Auto Rural Compartido (ARC), traslados y gestión de flota.",
    domain: "travelcab.ar",
    homeHref: "/landing/travelcab",
    accentColor: "#FF5A19",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Política integral de privacidad para pasajeros, conductores y supervisores de TravelCab (web y apps Android/iOS), incluyendo geolocalización en primer y segundo plano, documentación habilitante y seguridad 24/7.",
    termsSummary:
      "Términos de uso de movilidad urbana (MU), Auto Rural Compartido (ARC), traslados, esquema híbrido para conductores (comisión o membresía fija), tarifas y monitoreo satelital.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Responsable del Tratamiento y Alcance (Web y Aplicaciones Móviles)",
        paragraphs: [
          `TravelCab es una unidad de negocios tecnológica operada por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal} y correo electrónico oficial ${COMPANY_LEGAL_INFO.emailOficial}.`,
          "Esta Política aplica al sitio web travelcab.ar y a las aplicaciones móviles oficiales TravelApp (ar.travelapp.client), TravelApp Conductor (ar.travelapp.driver) y TravelApp Supervisor (ar.travelapp.supervisor) disponibles para Android e iOS.",
        ],
      },
      {
        id: "datos-pasajeros",
        title: "2. Datos Recolectados de Pasajeros",
        paragraphs: [
          "Para solicitar, despachar, geolocalizar y abonar traslados recolectamos:",
        ],
        bullets: [
          "Datos identificativos: nombre, apellido, correo electrónico, teléfono/WhatsApp y fotografía de perfil opcional (utilizada para verificación visual de seguridad del conductor y acreditación de bonos Rewards).",
          "Datos de ubicación (GPS en primer plano): ubicación precisa del dispositivo mientras la app está en uso para identificar el punto de origen, mostrar móviles cercanos, calcular rutas mediante Google Maps y brindar seguimiento del trayecto.",
          "Datos del viaje y seguridad: direcciones de origen y destino, horarios, distancia recorrida, tarifa, método de pago, calificaciones, mensajes del chat en viaje entre pasajero y conductor, y alertas de desvío de ruta o seguridad.",
          "Permisos del dispositivo: cámara y galería (para escanear el código QR del conductor o cargar foto de perfil), notificaciones push y autenticación biométrica local del dispositivo (Face ID / Touch ID / Huella). Los datos biométricos son procesados exclusivamente por el sistema operativo de su dispositivo y nunca se envían ni almacenan en los servidores de TravelApp S.A.S.",
        ],
      },
      {
        id: "datos-conductores",
        title: "3. Datos Recolectados de Conductores y Supervisores de Flota",
        paragraphs: [
          "Para habilitar, verificar y liquidar operaciones a Conductores Independientes y Supervisores recolectamos:",
        ],
        bullets: [
          "Datos personales, fiscales y bancarios: nombre, apellido, fecha de nacimiento, domicilio, email, teléfono, CUIT/CUIL, condición tributaria y constancia de inscripción ARCA, CBU/CVU, alias, titular de cuenta y credenciales OAuth de Mercado Pago para pagos con split automático.",
          "Datos del vehículo y habilitaciones: marca, modelo, año, color, patente, cédula verde/azul, fotografía del vehículo, VTV/RTO vigente, póliza de seguro comercial de transporte de pasajeros, licencia de conducir profesional y habilitación municipal/SUTRAPA cuando corresponda.",
          "Documentación especial de verificación de seguridad: Certificado de Antecedentes Penales / Reincidencia (tratado bajo estricta confidencialidad conforme el artículo 7 inc. 4 de la Ley N.º 25.326 únicamente para validar la idoneidad y seguridad de la flota) y, cuando el postulante lo aporta o la normativa local lo exige, Certificado de Buena Conducta y Certificado de Sanidad (dato sensible de salud tratado exclusivamente con consentimiento expreso conforme los artículos 2 y 7 de la Ley N.º 25.326, con acceso restringido a personal autorizado de RRHH/Supervisión y nunca compartido con pasajeros ni terceros comerciales).",
          "Geolocalización en primer y segundo plano (Background Location): la app TravelApp Conductor recopila datos de ubicación GPS precisa incluso cuando la aplicación se encuentra en segundo plano o con la pantalla bloqueada, ÚNICAMENTE mientras el conductor mantiene activado su estado 'En Línea' o durante un viaje activo. Esto resulta indispensable para asignar solicitudes cercanas, calcular recorridos del taxímetro digital, compartir la posición en tiempo real con el pasajero asignado y activar el monitoreo satelital 24/7, alertas de desvío de ruta y botón de pánico. El conductor puede detener esta recopilación en cualquier momento poniéndose 'Desconectado' o revocando el permiso desde su dispositivo.",
        ],
      },
      {
        id: "finalidades-seguridad",
        title: "4. Monitoreo Satelital 24/7, Seguridad y Comunicaciones",
        paragraphs: [
          "Con fines de seguridad vial y protección de pasajeros y conductores, los trayectos realizados en TravelCab son geolocalizados en tiempo real y monitoreados por nuestra central operativa y supervisores de flota habilitados. El sistema puede emitir alertas automáticas ante desvíos pronunciados de ruta o activación del botón de pánico.",
          "Los datos de contacto (nombre y teléfono enmascarado o canalizado) se comparten únicamente entre el pasajero y el conductor asignado durante el viaje activo para coordinar el encuentro. Las llamadas a la central vía Anura Cloud PBX pueden ser registradas con fines de soporte y seguridad.",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "naturaleza",
        title: "1. Naturaleza de la Plataforma y Modalidades de Servicio",
        paragraphs: [
          `TravelCab, operada por ${COMPANY_LEGAL_INFO.razonSocial} (CUIT ${COMPANY_LEGAL_INFO.cuit}), es una plataforma tecnológica de intermediación y despacho que conecta a pasajeros y cuentas corporativas con conductores profesionales independientes debidamente verificados.`,
          "La plataforma ofrece las siguientes modalidades sujetas a disponibilidad geográfica y tarifarios vigentes:",
        ],
        bullets: [
          "Movilidad Urbana (MU): traslados urbanos punto a punto en categorías Standard, Premium o VIP.",
          "Auto Rural Compartido (ARC): traslados interurbanos o rurales por butaca compartida en rutas habilitadas.",
          "Traslados Programados / Aeropuerto / Terminal: reservas anticipadas con tarifa informada previamente.",
          "Viajes Libres / Taxímetro Digital: cálculo por distancia y tiempo real mediante GPS.",
        ],
      },
      {
        id: "condiciones-pasajeros",
        title: "2. Condiciones para Pasajeros, Tarifas y Pagos",
        paragraphs: [
          "Las tarifas mostradas en el Despachador Web o en la App antes del viaje constituyen estimaciones calculadas sobre distancia y duración previstas; el importe final puede variar por congestión de tránsito, tiempos de espera superiores al período de cortesía (5 minutos por defecto), cambios de destino solicitados por el pasajero, peajes o condiciones climáticas.",
          "Los usuarios invitados podrán abonar únicamente en efectivo al conductor. Los usuarios registrados con cuenta TravelApp podrán pagar en efectivo, Mercado Pago / tarjeta o canjeando Puntos Rewards según disponibilidad. El pasajero se compromete a mantener una conducta respetuosa, no transportar sustancias ilícitas ni dañar el vehículo.",
        ],
      },
      {
        id: "condiciones-conductores",
        title: "3. Condiciones para Conductores Independientes y Modelo Híbrido",
        paragraphs: [
          "Los conductores registrados en TravelCab actúan como prestadores independientes por cuenta y riesgo propio, no existiendo relación laboral, de dependencia, sociedad ni franquicia con TravelApp S.A.S. El conductor es único responsable por el cumplimiento de las normas de tránsito, obligaciones fiscales y previsionales ante ARCA, mantenimiento mecánico y vigencia de licencias, VTV/RTO y seguro automotor comercial para transporte de pasajeros.",
          "TravelCab ofrece un Modelo Híbrido transparente: el conductor puede operar bajo Esquema por Comisión por viaje completado (conforme el porcentaje vigente en el tarifario asignado, por defecto 15%) o bajo Membresía Fija periódica (reteniendo el 100% del valor de sus viajes dentro del período abonado). Los cobros electrónicos podrán liquidarse vía Split OAuth de Mercado Pago o acreditación bancaria CBU/CVU descontando comisiones o saldos pendientes conforme el tope operativo vigente.",
          "TravelApp S.A.S. se reserva el derecho de suspender preventivamente o dar de baja cuentas de conductores o pasajeros ante documentación vencida, irregularidades de seguridad, fraude, bajas calificaciones reiteradas o incumplimiento grave de estos Términos.",
        ],
      },
      {
        id: "cancelaciones-objetos",
        title: "4. Cancelaciones, Objetos Olvidados y Botón de Arrepentimiento",
        paragraphs: [
          "Las cancelaciones de viajes en curso o traslados programados fuera del margen de tolerancia informado podrán generar cargos de cancelación compensatorios a favor del conductor asignado. Para reservas anticipadas y membresías abonadas online aplica el derecho de revocación de 10 días corridos (Res. SCI N.º 424/2020) en tanto la prestación no haya sido utilizada.",
          "TravelCab colaborará en la localización de objetos olvidados dentro de los vehículos, sin asumir responsabilidad patrimonial por pertenencias dejadas a bordo por el pasajero.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },

  conductores: {
    key: "conductores",
    slug: "conductores",
    aliases: ["conductores", "choferes", "driver", "travelcab-conductores"],
    name: "TravelCab — Conductores Independientes",
    shortName: "TravelCab Conductores",
    tagline: "Acuerdo de uso de plataforma tecnológica para prestadores independientes de movilidad.",
    domain: "travelcab.ar",
    homeHref: "/landing/travelcab",
    accentColor: "#FF5A19",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Política de privacidad para Conductores Independientes de TravelCab (App TravelApp Conductor): geolocalización en primer y segundo plano, legajo documental, facturación y cesión a autoridades competentes.",
    termsSummary:
      "Términos y Condiciones de Uso de la Plataforma Tecnológica para Conductores Independientes (TravelCab): intermediación sin relación laboral, cobro directo y split, cuenta corriente semanal, membresía opcional, tarifas fijas y responsabilidad exclusiva del prestador.",
    privacySections: [
      {
        id: "responsable-conductores",
        title: "1. Responsable del Tratamiento y Alcance",
        paragraphs: [
          `El responsable del tratamiento de los datos personales recabados a través de la aplicación móvil TravelApp Conductor (ar.travelapp.driver), el sitio travelcab.ar y el panel de gestión es ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal}, correo oficial ${COMPANY_LEGAL_INFO.emailOficial} y Legajo AAIP N.º ${COMPANY_LEGAL_INFO.rnbdResponsableLegajo}.`,
        ],
      },
      {
        id: "datos-recolectados-conductores",
        title: "2. Datos Personales, Documentación y Geolocalización (Background Location)",
        paragraphs: [
          "Para verificar su identidad, habilitar su cuenta como Prestador Independiente, liquidar operaciones y garantizar la seguridad vial, recolectamos y tratamos:",
        ],
        bullets: [
          "Datos identificativos, fiscales y bancarios: nombre y apellido, DNI, fecha de nacimiento, domicilio, teléfono/WhatsApp, email, fotografía de perfil, CUIT/CUIL, constancia de inscripción ante ARCA, CBU/CVU, alias y vinculación OAuth de Mercado Pago para Split de Pagos.",
          "Documentación habilitante del conductor y vehículo: Licencia de Conducir Profesional, Cédula Verde/Azul, RTO/VTV vigente, Póliza de Seguro Automotor Comercial de Transporte de Pasajeros y comprobante de pago al día, fotografías del vehículo, habilitación municipal/provincial (ej. SUTRAPA cuando corresponda), Certificado de Antecedentes Penales / Reincidencia y, cuando sea requerido por la normativa local, Certificado de Buena Conducta y Sanidad.",
          "Geolocalización en primer y segundo plano: TravelApp Conductor recopila datos de ubicación GPS precisa incluso con la app en segundo plano o pantalla bloqueada, ÚNICAMENTE mientras el Conductor mantiene activado el estado 'En Línea' o durante un viaje en curso, para asignar solicitudes cercanas, calcular recorridos y tarifas, compartir ubicación en tiempo real con el pasajero asignado y operar el monitoreo satelital 24/7 y botón de pánico.",
          "Registros operativos y de cumplimiento: horarios de conexión (control del tope máximo de 12 horas en 24 horas), tasas de aceptación y cancelación, trazas de recorridos, velocidades, calificaciones y movimientos de cuenta corriente o membresía.",
        ],
      },
      {
        id: "cesion-autoridades-conductores",
        title: "3. Comunicación de Información a Municipalidades y Autoridades Competentes",
        paragraphs: [
          "El Conductor acepta y autoriza expresamente a TravelApp S.A.S. a compartir o informar de manera recurrente, periódica o extraordinaria, o ante cualquier requerimiento legal, administrativo o judicial, sus datos de identificación (nombre, apellido, DNI/CUIT), datos y dominio del vehículo, habilitaciones, tiempos de conexión, cantidad de viajes, recorridos y movimientos registrados ante Municipalidades, organismos reguladores de transporte, fuerzas de seguridad, ARCA o tribunales competentes.",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "naturaleza-intermediacion",
        title: "1. Naturaleza de la Plataforma y Rol Exclusivo de Intermediación Tecnológica",
        paragraphs: [
          `${COMPANY_LEGAL_INFO.razonSocial} (CUIT ${COMPANY_LEGAL_INFO.cuit}, en adelante "TravelApp" o "TravelCab") es titular y operadora de la plataforma tecnológica TravelCab (sitio web y aplicación móvil TravelApp Conductor), cuyo único objeto es brindar un servicio de intermediación tecnológica y despacho digital que conecta solicitudes de traslado de usuarios/pasajeros con Conductores Independientes.`,
          "TravelApp S.A.S. NO presta servicios de transporte de pasajeros, taxi, remís, transfer ni logística, NO posee flota propia de vehículos ni asume el carácter de empresa transportista. Cada traslado es contratado y ejecutado exclusivamente por el Conductor Independiente por su propia cuenta, orden, cargo y riesgo.",
        ],
      },
      {
        id: "inexistencia-relacion-laboral",
        title: "2. Inexistencia de Relación Laboral, Dependencia, Sociedad o Franquicia",
        paragraphs: [
          "La aceptación de los presentes Términos configura exclusivamente un vínculo comercial autónomo de licencia de uso de plataforma tecnológica entre partes independientes. No existe relación de dependencia laboral (Ley N.º 20.744), subordinación técnica, jurídica ni económica, sociedad, mandato, representación, agencia ni franquicia entre TravelApp S.A.S. y el Conductor.",
          "El Conductor no está sujeto a exclusividad alguna y conserva plena libertad para utilizar otras plataformas digitales o prestar servicios particulares por fuera de TravelCab. En caso de que el Conductor se vincule mediante el código de un Supervisor de Flota o propietario de vehículo, dicha relación privada es totalmente ajena a TravelApp S.A.S., no existiendo vínculo laboral ni solidaridad alguna respecto de TravelApp S.A.S.",
        ],
      },
      {
        id: "libertad-conexion-cancelaciones",
        title: "3. Libertad de Conexión, Límite de Seguridad Vial (12 hs) y Penalidades por Cancelación",
        paragraphs: [
          "El Conductor decide libremente cuándo, dónde y por cuánto tiempo conectarse a la aplicación, sin obligación de cumplir horarios fijos, turnos mínimos ni volúmenes mínimos de viajes.",
          "Por razones estrictas de seguridad vial y prevención de fatiga, el tiempo máximo de conexión operativa permitido en la plataforma es de doce (12) horas dentro de un período de veinticuatro (24) horas, pudiendo el sistema pausar o restringir nuevas asignaciones al alcanzarse dicho tope.",
          "El Conductor tiene libertad para aceptar o rechazar solicitudes antes de confirmarlas. No obstante, una vez aceptado un viaje en cualquiera de sus modalidades (Movilidad Urbana, ARC o Traslado Programado / Transfer), el Conductor asume el compromiso de completarlo. La cancelación injustificada de viajes ya aceptados o una tasa de cancelación elevada dará lugar a penalidades operativas, restricción temporal de asignaciones o baja de la cuenta, salvo excepciones debidamente comprobables que ameriten la cancelación (emergencia médica, siniestro vial, falla mecánica grave o fuerza mayor acreditada).",
        ],
      },
      {
        id: "categorias-criterio-travelapp",
        title: "4. Modalidades de Servicio y Criterio Exclusivo de Selección de TravelApp S.A.S.",
        paragraphs: [
          "La plataforma opera distintas modalidades de movilidad: (a) Movilidad Urbana (Standard, Premium, VIP); (b) Movilidad Interurbana / Auto Rural Compartido (ARC); y (c) Traslados o Transfer (Aeropuerto, Terminal, Corporativos y Programados).",
          "La habilitación, permanencia, ascenso o remoción del Conductor en cada categoría o modalidad de servicio es facultad exclusiva y discrecional de TravelApp S.A.S., determinada según criterios internos de antigüedad y estado del vehículo, documentación vigente, evaluación de calidad, zona geográfica, tasa de cancelación y necesidades operativas, sin obligación de justificar decisiones ni garantizar cupos o volumen mínimo de demanda.",
        ],
      },
      {
        id: "tarifas-fijas-sin-negociacion",
        title: "5. Tarifas Determinadas por la Plataforma (Sin Negociación)",
        paragraphs: [
          "Las tarifas de todos los viajes en sus distintas categorías y modalidades son calculadas y fijadas exclusivamente por la plataforma TravelCab conforme los cuadros tarifarios y parámetros algorítmicos vigentes. No se encuentra habilitada la negociación de tarifas entre Conductor y pasajero.",
          "El Conductor se obliga a respetar y percibir exactamente el importe final indicado por la aplicación al concluir el trayecto (más peajes o adicionales válidos informados por la app cuando corresponda), quedando estrictamente prohibido exigir sumas superiores, cobrar recargos arbitrarios o pactar importes por fuera de la plataforma.",
        ],
      },
      {
        id: "cobros-directos-split",
        title: "6. Modalidades de Cobro al Pasajero: Pago Directo y Split de Pagos (Mercado Pago)",
        paragraphs: [
          "El Conductor percibe el precio de sus servicios de transporte mediante las siguientes vías:",
        ],
        bullets: [
          "Efectivo o transferencia directa: cuando el pasajero abona en efectivo o mediante transferencia directa a la cuenta bancaria/CBU/CVU/alias del Conductor, el cobro es percibido íntegramente y en forma directa por el Conductor, bajo su exclusiva responsabilidad.",
          "Pagos digitales en plataforma (Mercado Pago Split): cuando el pasajero abona electrónicamente a través de la app y el Conductor tiene vinculada su cuenta de Mercado Pago mediante OAuth, los fondos se procesan mediante Split de Pagos automático, acreditándose directamente al Conductor la proporción correspondiente al traslado y reteniéndose la comisión tecnológica y/o saldos exigibles de Cuenta Corriente.",
        ],
      },
      {
        id: "cuenta-corriente-y-membresia",
        title: "7. Cuenta Corriente (Comisión Semanal) y Membresía Opcional",
        paragraphs: [
          "Para remunerar a TravelApp S.A.S. por la licencia y uso de la plataforma tecnológica, el Conductor opera bajo el esquema de Cuenta Corriente por Comisión, o bien puede optar voluntariamente al momento del alta por el esquema de Membresía:",
        ],
        bullets: [
          "Cuenta Corriente por Comisión: por cada viaje completado se devenga la comisión de intermediación vigente a favor de TravelApp S.A.S. Las comisiones correspondientes a viajes cobrados en efectivo o transferencia directa generan saldo deudor en la Cuenta Corriente del Conductor, cuya cancelación y liquidación es obligatoria con periodicidad SEMANAL.",
          "Tope de crédito negativo y bloqueo automático: la Cuenta Corriente cuenta con un límite de crédito negativo asignado dinámicamente según el comportamiento de pagos del Conductor. Al alcanzarse dicho límite, la aplicación bloqueará automáticamente el ofrecimiento de viajes en efectivo/transferencia y habilitará únicamente viajes con pagos digitales (Mercado Pago) hasta saldar el crédito negativo. Si transcurrieran veinticuatro (24) horas sin aceptar viajes digitales ni cancelar el saldo adeudado, la cuenta será bloqueada preventivamente.",
          "Membresía Opcional: a elección del Conductor al momento del alta (o habilitación comercial vigente), podrá contratar una Membresía semanal, quincenal o mensual con pago por adelantado. El monto abonado en concepto de Membresía NO es reembolsable bajo ninguna circunstancia (incluyendo falta de conexión, menor demanda o suspensión por incumplimiento).",
          "Condiciones de la Membresía: la Membresía no impone límite de conexión (respetando el máximo de 12 horas diarias de seguridad vial), pero mantiene vigentes las penalidades por tasa de cancelación. Los servicios y categorías habilitados para operar bajo Membresía son definidos exclusivamente a criterio de TravelApp S.A.S.",
        ],
      },
      {
        id: "obligaciones-fiscales-facturacion",
        title: "8. Responsabilidad Fiscal Exclusiva y Facturación al Pasajero (ARCA)",
        paragraphs: [
          "El Conductor es el único responsable de su situación tributaria, impositiva y previsional ante ARCA (Monotributo o Responsable Inscripto), organismos recaudadores provinciales (Ingresos Brutos) y municipales.",
          "Queda expresamente establecido que el único sujeto obligado y habilitado a emitir factura o comprobante fiscal al pasajero por la prestación del servicio de transporte es el Conductor. TravelApp S.A.S. únicamente emitirá factura al Conductor por el importe correspondiente a la comisión de intermediación tecnológica o membresía abonada.",
        ],
      },
      {
        id: "documentacion-habilitante",
        title: "9. Documentación Obligatoria, Habilitaciones y Seguros",
        paragraphs: [
          "Para acceder y permanecer activo en TravelCab, el Conductor debe presentar y mantener permanentemente vigentes, verídicos y cargados en la plataforma:",
        ],
        bullets: [
          "Licencia de Conducir Profesional vigente acorde a la jurisdicción.",
          "Cédula de Identificación del Automotor (Verde o Azul autorizada) y RTO/VTV vigente.",
          "Póliza de Seguro Automotor Comercial vigente con cobertura específica para transporte de pasajeros y comprobante de pago al día.",
          "Constancia de inscripción fiscal ante ARCA y habilitación municipal o provincial aplicable (como SUTRAPA o ente local correspondiente).",
          "Certificado de Antecedentes Penales / Reincidencia y, cuando corresponda, Certificado de Buena Conducta y Sanidad.",
        ],
      },
      {
        id: "exclusion-responsabilidad-indemnidad",
        title: "10. Exclusión Total de Responsabilidad e Indemnidad (Multas y Siniestros)",
        paragraphs: [
          "TravelApp S.A.S. queda expresamente excluida de toda responsabilidad civil, penal, administrativa, laboral, previsional y fiscal derivada de la actividad del Conductor. TravelApp S.A.S. no responde por multas de tránsito, infracciones, actas municipales o provinciales, secuestros o retenciones de vehículos, siniestros viales, daños a terceros o pasajeros, robos ni deficiencias o rechazos de cobertura de la compañía aseguradora del Conductor.",
          "El Conductor se obliga a mantener totalmente indemne a TravelApp S.A.S., sus socios, administradores, empleados y supervisores frente a cualquier reclamo, demanda, multa, sanción administrativa o gasto legal (incluidos honorarios profesionales) originado por su conducción, su vehículo, su documentación o su relación con pasajeros y terceros.",
        ],
      },
      {
        id: "compartir-informacion-autoridades",
        title: "11. Monitoreo y Facultad de Informar a Municipalidades y Organismos Públicos",
        paragraphs: [
          "El Conductor autoriza expresamente a TravelApp S.A.S. a registrar y almacenar su actividad operativa y a compartir libremente información de nombre y apellido, DNI/CUIT, vehículo y dominio, tiempos de conexión, recorridos, horarios y movimientos registrados con cualquier Municipalidad, autoridad de transporte, organismo fiscal o autoridad gubernamental o judicial que lo requiera, ya sea de manera recurrente, periódica, extraordinaria o mediante requerimiento legal específico.",
        ],
      },
      {
        id: "desactivacion-sin-causa",
        title: "12. Suspensión, Desactivación y Rescisión Sin Expresión de Causa",
        paragraphs: [
          "Cualquiera de las partes podrá dar por terminada la relación comercial y solicitar o ejecutar la desactivación definitiva de la cuenta en cualquier momento, sin necesidad de expresión de causa, sin preaviso y sin derecho a indemnización alguna por lucro cesante, pérdida de clientela o daños derivados.",
          "Asimismo, TravelApp S.A.S. podrá suspender o dar de baja la cuenta de forma inmediata ante documentación vencida o apócrifa, falta de pago de Cuenta Corriente vencido el plazo de 24 horas, manipulación de GPS o tarifas, tasa excesiva de cancelación, bajas calificaciones reiteradas o incidentes de seguridad.",
        ],
      },
      {
        id: "propiedad-ley-jurisdiccion-conductores",
        title: "13. Propiedad Intelectual, Ley Aplicable y Jurisdicción Exclusiva",
        paragraphs: [
          `El software, marcas, isotipos y sistemas de TravelCab son propiedad exclusiva de ${COMPANY_LEGAL_INFO.razonSocial}. Se otorga al Conductor una licencia limitada, personal, revocable, no exclusiva e intransferible para operar la aplicación durante la vigencia de su habilitación.`,
          `Estos Términos se rigen por las leyes de la República Argentina. Para toda controversia derivada de su validez, interpretación, cumplimiento o terminación, las partes se someten irrevocablemente a la jurisdicción exclusiva de los Tribunales Ordinarios de la ciudad de San Miguel de Tucumán, Provincia de Tucumán, renunciando expresamente a cualquier otro fuero o jurisdicción.`,
        ],
      },
    ],
  },

  rewards: {
    key: "rewards",
    slug: "rewards",
    aliases: ["rewards", "puntos", "canjes", "wallet"],
    name: "TravelApp Rewards",
    shortName: "TravelApp Rewards",
    tagline: "Programa oficial de fidelización, Travel Wallet, Puntos Travel y comercios adheridos.",
    domain: "rewards.travelapp.ar",
    homeHref: "/landing/rewards",
    accentColor: "#D95B00",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Tratamiento del historial de puntos, Travel Wallet, canjes QR en comercios adheridos, validación de boletos de micro y alianzas comerciales B2B.",
    termsSummary:
      "Reglamento oficial de acumulación, vigencia, canje de Puntos Travel, vouchers digitales, comercios adheridos y políticas antifraude.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Responsable del Tratamiento",
        paragraphs: [
          `TravelApp Rewards es el programa de fidelización administrado por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, domicilio ${COMPANY_LEGAL_INFO.domicilioFiscal}, correo oficial ${COMPANY_LEGAL_INFO.emailOficial}.`,
          "Esta Política rige los datos personales tratados en rewards.travelapp.ar, el Catálogo de Canjes (/canjes), Mi Perfil / Travel Wallet (/mi-perfil) y el validador de comercios adheridos.",
        ],
      },
      {
        id: "datos-recolectados",
        title: "2. Datos Personales Recolectados",
        paragraphs: [
          "Para administrar su membresía gratuita y su billetera de puntos tratamos:",
        ],
        bullets: [
          "Datos de cuenta y perfil: nombre, apellido, correo electrónico, teléfono/WhatsApp, DNI y foto de perfil opcional.",
          "Historial de puntos y transacciones: viajes TravelCab completados, reservas confirmadas en TravelApp/Experience/Luna Viajera, boletos de micro presentados para acreditación de puntos (número de boleto, empresa, ruta y monto), saldo de Puntos Travel, categoría/nivel y vouchers canjeados.",
          "Datos de validación en comercios adheridos: código QR/voucher de canje, fecha, hora y comercio en el cual se utilizó el beneficio.",
          "Datos de Comercios Partners B2B: razón social, CUIT, domicilio comercial, persona de contacto y liquidaciones de canjes.",
        ],
      },
      {
        id: "finalidades-cesion",
        title: "3. Finalidades y Relación con Comercios Adheridos",
        paragraphs: [
          "Sus datos se utilizan para acreditar y debitar Puntos Travel, emitir vouchers digitales verificables mediante QR, prevenir canjes duplicados o fraudulentos, determinar su nivel de membresía y notificar beneficios disponibles.",
          "Al canjear un beneficio en un Comercio Adherido, se compartirá con dicho comercio únicamente la información estrictamente indispensable para validar el voucher (código de canje, estado y titularidad básica).",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "adhesion-naturaleza",
        title: "1. Membresía Gratuita y Naturaleza de los Puntos Travel",
        paragraphs: [
          `La participación en TravelApp Rewards es voluntaria y sin costo de adhesión ni mantenimiento para personas humanas mayores de 18 años registradas en el ecosistema de ${COMPANY_LEGAL_INFO.razonSocial}.`,
          "Los Puntos Travel constituyen unidades de fidelización promocionales sin valor monetario propio. No son dinero electrónico, no generan intereses, no son reembolsables ni canjeables por dinero en efectivo y no pueden transferirse, cederse ni comercializarse entre cuentas de terceros salvo autorización expresa del programa.",
        ],
      },
      {
        id: "acumulacion-vigencia",
        title: "2. Acreditación, Equivalencia y Vigencia",
        paragraphs: [
          "Los puntos se acreditan únicamente por servicios efectivamente completados, abonados y no cancelados dentro de TravelCab, TravelApp Experience, TravelMarket, Luna Viajera y boletería oficial de micros (sujeto a validación de boleto único), así como mediante bonificaciones promocionales vigentes (ej. bienvenida o carga de foto de perfil).",
          "Las tasas de conversión, valor referencial del punto, canje mínimo y requisitos de nivel se publican de forma actualizada en la plataforma. Los puntos mantienen su vigencia mientras la cuenta registre al menos una actividad válida cada seis (6) meses; la inactividad prolongada o la cancelación de una operación que originó puntos podrá dar lugar a su vencimiento o reversión.",
        ],
      },
      {
        id: "canjes-comercios",
        title: "3. Canjes, Vouchers Digitales y Comercios Adheridos",
        paragraphs: [
          "Los beneficios del Catálogo de Canjes están sujetos a disponibilidad de stock, condiciones particulares y fechas de vigencia exhibidas antes de confirmar el canje. Una vez emitido el voucher digital, deberá presentarse su código QR en el comercio adherido dentro del plazo de validez.",
          "Cada Comercio Adherido es responsable por la provisión, calidad, stock y atención del producto o servicio canjeado en su establecimiento, sin perjuicio de la asistencia de TravelApp S.A.S. ante reclamos de los miembros y del ejercicio del Botón de Arrepentimiento para revocar canjes no utilizados dentro de los diez (10) días corridos (Ley N.º 24.240).",
        ],
      },
      {
        id: "antifraude-cambios",
        title: "4. Control Antifraude y Modificaciones del Programa",
        paragraphs: [
          "TravelApp S.A.S. podrá auditar, suspender o anular puntos y cuentas en caso de detectar maniobras fraudulentas, carga reiterada de boletos ya utilizados, creación de cuentas múltiples ficticias o abuso del programa.",
          "TravelApp S.A.S. podrá modificar las reglas de acumulación, catálogo de beneficios o finalizar el programa informando a los usuarios con razonable antelación a través del sitio web o correo electrónico, respetando los puntos ya acreditados conforme la legislación vigente.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },


  afiliados: {
    key: "afiliados",
    slug: "afiliados",
    aliases: ["afiliados", "partners", "embajadores", "referidos"],
    name: "TravelApp Afiliados & Partners",
    shortName: "Afiliados & Partners",
    tagline: "Programa oficial de embajadores, creadores de contenido, recepciones hoteleras y comisiones.",
    domain: "afiliados.travelapp.ar",
    homeHref: "/landing/afiliados",
    accentColor: "#C81E1E",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Tratamiento de datos identificativos, fiscales, bancarios (CBU/CVU y OAuth Mercado Pago), métricas de atribución (cookie ta_aff_ref) y postulaciones laborales en afiliados.travelapp.ar.",
    termsSummary:
      "Términos comerciales de afiliación independiente, niveles de comisión (3% a 10%), atribución de ventas, liquidación Split Mercado Pago / CBU semanal y código de conducta.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Responsable del Tratamiento",
        paragraphs: [
          `El Programa de Afiliados y Experience Partners es administrado por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, domicilio legal y fiscal en ${COMPANY_LEGAL_INFO.domicilioFiscal}, correo oficial ${COMPANY_LEGAL_INFO.emailOficial}.`,
          "Esta Política aplica al sitio afiliados.travelapp.ar, al Portal de Afiliados (/afiliados/portal) y a la aplicación móvil TravelApp Partners (ar.travelapp.affiliate).",
        ],
      },
      {
        id: "datos-recolectados",
        title: "2. Datos Personales, Fiscales y Financieros Recolectados",
        paragraphs: [
          "Para gestionar el alta de embajadores, hoteles y creadores, atribuir ventas y liquidar comisiones recolectamos:",
        ],
        bullets: [
          "Datos de identificación y perfil comercial: nombre y apellido o razón social, DNI, CUIT/CUIL, correo electrónico, teléfono/WhatsApp, redes sociales, canal de difusión o establecimiento hotelero.",
          "Datos de cobro y liquidación: CBU/CVU, alias bancario, titularidad de cuenta y tokens de vinculación OAuth oficial de Mercado Pago (exclusivamente con los alcances necesarios para ejecutar el Split automático de comisiones).",
          "Datos de atribución y rendimiento: código promocional nominal, enlaces de referido, cookie técnica/de atribución ta_aff_ref (vigencia de 60 días), clics, reservas confirmadas y estado de liquidaciones.",
          "Datos de postulaciones laborales (RRHH): cuando el visitante utiliza el modal Trabajá con Nosotros, tratamos sus datos de contacto, motivación y Currículum Vitae únicamente para procesos de selección de personal.",
        ],
      },
      {
        id: "finalidades",
        title: "3. Finalidades y Confidencialidad",
        paragraphs: [
          "Los datos recolectados se emplean exclusivamente para evaluar y aprobar solicitudes de afiliación, rastrear con precisión las reservas atribuibles a cada partner, calcular escalas de comisión, ejecutar transferencias bancarias o splits de Mercado Pago, cumplir con obligaciones impositivas ante ARCA y prevenir prácticas fraudulentas.",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "independencia",
        title: "1. Naturaleza Comercial Independiente",
        paragraphs: [
          `La adhesión al Programa de Afiliados y Partners de ${COMPANY_LEGAL_INFO.razonSocial} (CUIT ${COMPANY_LEGAL_INFO.cuit}) es gratuita y establece una relación exclusivamente comercial entre partes independientes. El Afiliado no es empleado, mandatario, socio, agente ni representante legal de TravelApp S.A.S., careciendo de facultades para asumir compromisos, fijar precios o realizar declaraciones en nombre de la empresa.`,
        ],
      },
      {
        id: "atribucion-comisiones",
        title: "2. Atribución de Reservas y Escalas de Comisión",
        paragraphs: [
          "Cada Afiliado aprobado recibe un enlace de atribución único y/o código promocional nominal (con beneficios de descuento para su comunidad según campaña vigente). La atribución opera mediante el ingreso del código promocional o la cookie de referencia ta_aff_ref (ventana estándar de 60 días, bajo criterio de última atribución válida).",
          "Las escalas vigentes (ej. Starter 3%, Pro Creator 5%, Master Partner 7% y VIP Ambassador 10%) y umbrales de ascenso se publican en el Portal de Afiliados y se aplican sobre el valor neto de las reservas efectivamente abonadas y no canceladas.",
        ],
      },
      {
        id: "liquidacion-impuestos",
        title: "3. Liquidación de Comisiones, Reversiones y Obligaciones Fiscales",
        paragraphs: [
          "El Afiliado podrá elegir entre acreditación automática mediante Split OAuth de Mercado Pago o liquidación consolidada semanal por transferencia a CBU/CVU del titular registrado. Si una reserva resulta cancelada, revocada mediante Botón de Arrepentimiento o objeto de contracargo bancario, la comisión asociada será revertida o compensada en futuras liquidaciones.",
          "Cada Afiliado es único responsable por su situación tributaria ante ARCA (Monotributo, Responsable Inscripto u otro régimen aplicable) y por la emisión del comprobante fiscal correspondiente cuando sea requerido para percibir liquidaciones.",
        ],
      },
      {
        id: "practicas-prohibidas",
        title: "4. Buenas Prácticas y Causales de Suspensión",
        paragraphs: [
          "Queda estrictamente prohibido: (a) utilizar publicidad paga (Google Ads, Meta Ads) pujando por las marcas TravelApp, TravelCab, Luna Viajera o variantes confusas; (b) generar auto-reservas ficticias o tráfico fraudulento; (c) prometer descuentos, garantías o condiciones no autorizadas; o (d) enviar spam o vulnerar la Ley N.º 25.326. El incumplimiento habilitará la suspensión inmediata de la cuenta y la pérdida de comisiones obtenidas ilícitamente.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },


  lunaviajera: {
    key: "lunaviajera",
    slug: "lunaviajera",
    aliases: ["lunaviajera", "luna-viajera", "luna"],
    name: "Luna Viajera",
    shortName: "Luna Viajera",
    tagline: "Excursiones regionales de día completo desde Yerba Buena, Valles Calchaquíes, Yungas y boletería de micros.",
    domain: "lunaviajera.travelapp.ar",
    homeHref: "/landing/lunaviajera",
    accentColor: "#0A2E20",
    contactEmail: COMPANY_LEGAL_INFO.emailOficial,
    privacySummary:
      "Política de privacidad de Luna Viajera (marca operada por TravelApp S.A.S.) para reservas de excursiones regionales, señas online, WhatsApp Travis y boletería de micros.",
    termsSummary:
      "Condiciones de reserva con seña del 30%, salidas desde Yerba Buena y Tucumán, reprogramación climática, seguridad en montaña/astroturismo y Botón de Arrepentimiento.",
    privacySections: [
      {
        id: "responsable",
        title: "1. Titularidad de Marca y Responsable del Tratamiento",
        paragraphs: [
          `Luna Viajera es una marca y unidad de negocios de excursiones regionales operada íntegramente por ${COMPANY_LEGAL_INFO.razonSocial}, CUIT ${COMPANY_LEGAL_INFO.cuit}, con domicilio fiscal y legal en ${COMPANY_LEGAL_INFO.domicilioFiscal}, teléfono ${COMPANY_LEGAL_INFO.telefonoOficial} y correo electrónico oficial para consultas y protección de datos ${COMPANY_LEGAL_INFO.emailOficial}.`,
          "Todos los datos personales recolectados en lunaviajera.ar, lunaviajera.travelapp.ar, su sección de pasajes en bus (/buses?brand=lunaviajera) y canales de WhatsApp asociados integran las bases de datos de TravelApp S.A.S., bajo estricto cumplimiento de la Ley N.º 25.326.",
        ],
      },
      {
        id: "datos-recolectados",
        title: "2. Datos Personales Recolectados",
        paragraphs: [
          "Al cotizar o reservar una excursión de día completo o un pasaje de micro recolectamos:",
        ],
        bullets: [
          "Datos del titular y acompañantes: nombre y apellido, DNI o pasaporte, correo electrónico (para envío de vouchers y comprobantes) y número de WhatsApp para coordinación del punto de encuentro.",
          "Datos de pago: referencias de operación procesadas mediante Mercado Pago (seña del 30% o pago total) y datos fiscales para facturación.",
          "Datos de consultas y asistencia: conversaciones mantenidas con Travis IA o coordinadores de Luna Viajera por WhatsApp o web.",
          "Preferencias o requerimientos informados por el pasajero para garantizar una experiencia segura y accesible (por ejemplo, movilidad reducida, menores o alergias).",
        ],
      },
      {
        id: "finalidades-cesion",
        title: "3. Finalidades del Tratamiento y Comunicación a Terceros",
        paragraphs: [
          "La información se utiliza exclusivamente para confirmar cupos, emitir vouchers y seguros de actividad/transporte, coordinar el abordaje en Yerba Buena o San Miguel de Tucumán, avisar modificaciones por clima, acreditar puntos TravelApp Rewards y cumplir obligaciones tributarias.",
          "Los datos mínimos requeridos (nombre, documento y teléfono) se comparten únicamente con los guías habilitados, transportistas de la salida y aseguradoras contratadas.",
        ],
      },
      ...COMMON_PRIVACY_TAIL_SECTIONS,
    ],
    termsSections: [
      {
        id: "objeto",
        title: "1. Identificación y Objeto de las Excursiones",
        paragraphs: [
          `Luna Viajera es una unidad comercial de ${COMPANY_LEGAL_INFO.razonSocial} (CUIT ${COMPANY_LEGAL_INFO.cuit}, domicilio ${COMPANY_LEGAL_INFO.domicilioFiscal}) dedicada a la organización y comercialización de excursiones regionales de día completo, paseos de naturaleza, astroturismo y experiencias locales en Tucumán y el Norte Argentino, así como acceso a la Boletería Oficial de Micros (Central de Pasajes).`,
        ],
      },
      {
        id: "sena-pago",
        title: "2. Reservas, Seña del 30% y Saldo",
        paragraphs: [
          "Las reservas pueden confirmarse abonando el 100% del valor o mediante una seña online del 30% vía Mercado Pago u otro medio habilitado para congelar la butaca. El saldo restante (70%) deberá cancelarse antes del abordaje o en el plazo indicado en el voucher de confirmación.",
          "La falta de acreditación de la seña dentro del plazo informado no garantiza disponibilidad de lugar en el vehículo.",
        ],
      },
      {
        id: "salidas-clima",
        title: "3. Puntos de Encuentro, Puntualidad y Reprogramación Climática",
        paragraphs: [
          "Las salidas se realizan en los horarios y puntos de encuentro coordinados en Yerba Buena y/o San Miguel de Tucumán. Se solicita presentarse con diez (10) minutos de anticipación.",
          "Dado que las salidas incluyen recorridos de montaña, selva de yungas y observación astronómica al aire libre, las mismas pueden reprogramarse o adaptarse por alertas meteorológicas, cortes de ruta (ej. Ruta 307), nubosidad severa en astroturismo o razones de fuerza mayor. Ante suspensión dispuesta por Luna Viajera por motivos climáticos o de seguridad, el pasajero podrá elegir entre una nueva fecha sin cargo o la devolución íntegra del monto abonado.",
        ],
      },
      {
        id: "recomendaciones-arrepentimiento",
        title: "4. Seguridad, Turismo Responsable y Botón de Arrepentimiento",
        paragraphs: [
          "El pasajero se compromete a seguir las indicaciones del guía habilitado, respetar la flora, fauna y comunidades locales (compromiso de huella cero) y asistir con vestimenta y calzado adecuados para el itinerario.",
          "Conforme la Ley N.º 24.240 y la Resolución SCI N.º 424/2020, el consumidor puede ejercer el derecho de arrepentimiento dentro de los diez (10) días corridos desde la contratación online mediante el Botón de Arrepentimiento disponible al pie del sitio, en tanto la excursión no haya sido realizada. Para cancelaciones solicitadas con menos de 24 horas de anticipación a la salida (fuera del plazo de arrepentimiento) o inasistencia (no-show), podrán aplicarse retenciones por gastos operativos reservados, lo cual será informado al momento de reservar.",
        ],
      },
      ...COMMON_TERMS_TAIL_SECTIONS,
    ],
  },

};

export const BUSINESS_UNIT_ORDER: BusinessUnitKey[] = [
  "ecosistema",
  "experience",
  "travelcab",
  "conductores",
  "rewards",
  "afiliados",
  "lunaviajera",
];

export function resolveBusinessUnit(input?: string | null): BusinessUnitKey {
  const norm = (input || "").toLowerCase().trim();
  if (!norm) return "ecosistema";
  for (const key of BUSINESS_UNIT_ORDER) {
    const unit = LEGAL_UNITS[key];
    if (unit.key === norm || unit.slug === norm || unit.aliases.includes(norm)) {
      return key;
    }
  }
  return "ecosistema";
}

export function resolveBusinessUnitFromHost(host?: string | null): BusinessUnitKey {
  const h = (host || "").toLowerCase();
  if (h.includes("travelcab")) return "travelcab";
  if (h.includes("lunaviajera")) return "lunaviajera";
  if (h.includes("experience")) return "experience";
  if (h.includes("rewards")) return "rewards";
  if (h.includes("afiliados")) return "afiliados";
  return "ecosistema";
}

export function formatLegalSectionsAsText(
  title: string,
  unit: BusinessUnitLegalProfile,
  sections: LegalSection[]
): string {
  const header = [
    title.toUpperCase(),
    `${unit.name} — Titular: ${COMPANY_LEGAL_INFO.razonSocial} (CUIT ${COMPANY_LEGAL_INFO.cuit})`,
    `Domicilio legal y fiscal: ${COMPANY_LEGAL_INFO.domicilioFiscal}`,
    `Registro de Responsable de Bases de Datos (AAIP): Legajo N.º ${COMPANY_LEGAL_INFO.rnbdResponsableLegajo}`,
    `Contacto oficial: ${COMPANY_LEGAL_INFO.emailOficial} · Tel: ${COMPANY_LEGAL_INFO.telefonoOficial}`,
    `Última actualización: ${COMPANY_LEGAL_INFO.ultimaActualizacion}`,
  ].join("\n");

  const body = sections
    .map((sec) => {
      const lines: string[] = [sec.title.toUpperCase()];
      sec.paragraphs.forEach((p) => lines.push(p));
      if (sec.bullets && sec.bullets.length > 0) {
        sec.bullets.forEach((b) => lines.push(`• ${b}`));
      }
      return lines.join("\n\n");
    })
    .join("\n\n────────────────────────────────────────\n\n");

  return `${header}\n\n────────────────────────────────────────\n\n${body}`;
}

export function getDefaultPrivacyText(unitKey: BusinessUnitKey): string {
  const unit = LEGAL_UNITS[unitKey];
  return formatLegalSectionsAsText(
    `Política de Privacidad y Protección de Datos Personales — ${unit.name}`,
    unit,
    unit.privacySections
  );
}

export function getDefaultTermsText(unitKey: BusinessUnitKey): string {
  const unit = LEGAL_UNITS[unitKey];
  return formatLegalSectionsAsText(
    `Términos y Condiciones Generales — ${unit.name}`,
    unit,
    unit.termsSections
  );
}
