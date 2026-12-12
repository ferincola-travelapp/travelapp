import { EphemerisItem, EphemerisUpcoming } from '@/types/content-studio';

export interface CuratedStockPhoto {
  id: string;
  label: string;
  category:
    | 'Playa y Caribe'
    | 'Montaña y Norte Argentino'
    | 'Lagos, Cuyo y Patagonia'
    | 'Selva y Cataratas'
    | 'Ciudad y Movilidad TravelCab'
    | 'Fechas Patrias y Argentina'
    | 'Celebraciones';
  url: string;
}

export const CURATED_STOCK_PHOTOS: CuratedStockPhoto[] = [
  {
    id: 'beach_tropical',
    label: 'Playa Caribeña con Palmeras',
    category: 'Playa y Caribe',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'beach_cancun',
    label: 'Mar Turquesa y Arena Blanca',
    category: 'Playa y Caribe',
    url: 'https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'beach_coast_city',
    label: 'Costa Atlántica / Mar del Plata',
    category: 'Playa y Caribe',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'noa_valleys',
    label: 'Valles y Quebradas del Norte Argentino',
    category: 'Montaña y Norte Argentino',
    url: 'https://images.unsplash.com/photo-1518182170546-07661fd94144?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'noa_mountains',
    label: 'Rutas Panorámicas de Montaña NOA',
    category: 'Montaña y Norte Argentino',
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'cuyo_canyon',
    label: 'Dique y Cañón (San Rafael / Mendoza)',
    category: 'Lagos, Cuyo y Patagonia',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'patagonia_lakes',
    label: 'Lagos y Cordillera (Bariloche / Carlos Paz)',
    category: 'Lagos, Cuyo y Patagonia',
    url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'iguazu_falls',
    label: 'Selva y Saltos de Agua (Iguazú)',
    category: 'Selva y Cataratas',
    url: 'https://images.unsplash.com/photo-1589556264800-08ae9e129a8c?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'city_transfer',
    label: 'Traslado Urbano & Ejecutivo',
    category: 'Ciudad y Movilidad TravelCab',
    url: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'airport_travel',
    label: 'Aeropuerto & Salidas Internacionales',
    category: 'Ciudad y Movilidad TravelCab',
    url: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'argentina_landscape',
    label: 'Paisaje Icónico de Argentina',
    category: 'Fechas Patrias y Argentina',
    url: 'https://images.unsplash.com/photo-1589909202802-8f4aadce1849?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'argentina_road',
    label: 'Rutas Argentinas al Amanecer',
    category: 'Fechas Patrias y Argentina',
    url: 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'celebration_spark',
    label: 'Brindis y Celebración de Fin de Año',
    category: 'Celebraciones',
    url: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'friends_travel',
    label: 'Viaje con Amigos & Escapadas',
    category: 'Celebraciones',
    url: 'https://images.unsplash.com/photo-1539635278303-d4002c07eae3?auto=format&fit=crop&w=1400&q=85',
  },
];

export const BUILTIN_EPHEMERIDES: EphemerisItem[] = [
  {
    id: 'eph_01_01_anio_nuevo',
    month: 1,
    day: 1,
    title: 'Año Nuevo — Nuevos Destinos por Descubrir',
    category: 'Comercial',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'festive',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[12].url,
    description: 'Mensaje de inicio de año invitando a planificar viajes y moverse seguro con TravelApp y TravelCab.',
  },
  {
    id: 'eph_02_15_carnaval',
    month: 2,
    day: 15,
    title: 'Feriado de Carnaval — Escapadas & Norte Argentino',
    category: 'Turismo',
    defaultBrand: 'TravelApp',
    suggestedMode: 'escapada_xl',
    accentTheme: 'festive',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[3].url,
    description: 'Fin de semana largo de Carnaval ideal para promocionar escapadas al Norte, sierras y traslados.',
  },
  {
    id: 'eph_03_24_memoria',
    month: 3,
    day: 24,
    title: 'Día de la Memoria por la Verdad y la Justicia',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
    description: 'Placa conmemorativa institucional sobria y respetuosa.',
  },
  {
    id: 'eph_04_02_malvinas',
    month: 4,
    day: 2,
    title: 'Día del Veterano y de los Caídos en Malvinas',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
    description: 'Homenaje respetuoso a nuestros héroes y veteranos.',
  },
  {
    id: 'eph_05_01_trabajador',
    month: 5,
    day: 1,
    title: 'Día del Trabajador',
    category: 'Comercial',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[11].url,
    description: 'Saludo a quienes impulsan cada viaje y traslado todos los días.',
  },
  {
    id: 'eph_05_07_taxista',
    month: 5,
    day: 7,
    title: 'Día del Taxista y Conductor Profesional',
    category: 'Marca',
    defaultBrand: 'TravelCab',
    suggestedMode: 'institutional',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[8].url,
    description: 'Reconocimiento especial para los socios conductores de TravelCab.',
  },
  {
    id: 'eph_05_25_revolucion',
    month: 5,
    day: 25,
    title: '25 de Mayo — Día de la Revolución de Mayo',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
    description: 'Celebración patria argentina con invitación a recorrer la historia nacional.',
  },
  {
    id: 'eph_06_17_guemes',
    month: 6,
    day: 17,
    title: 'Paso a la Inmortalidad del Gral. Güemes',
    category: 'Regional NOA',
    defaultBrand: 'TravelApp',
    suggestedMode: 'escapada_xl',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[3].url,
    description: 'Homenaje al héroe gaucho del Norte Argentino y escapadas por Salta y Tucumán.',
  },
  {
    id: 'eph_06_20_bandera',
    month: 6,
    day: 20,
    title: 'Día de la Bandera Argentina',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
    description: 'Homenaje a Manuel Belgrano y nuestra enseña patria.',
  },
  {
    id: 'eph_07_09_independencia',
    month: 7,
    day: 9,
    title: '9 de Julio — Día de la Independencia Argentina',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
    description: 'Fecha emblemática desde Tucumán, Cuna de la Independencia, celebrando nuestra tierra y libertad de viajar.',
  },
  {
    id: 'eph_07_20_amigo',
    month: 7,
    day: 20,
    title: 'Día del Amigo — Viajá con tu Grupo',
    category: 'Comercial',
    defaultBrand: 'Both',
    suggestedMode: 'escapada_xl',
    accentTheme: 'festive',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[13].url,
    description: 'Celebración ideal para promocionar salidas grupales, excursiones y viajes compartidos.',
  },
  {
    id: 'eph_08_01_pachamama',
    month: 8,
    day: 1,
    title: 'Día de la Pachamama — Cultura Viva del NOA',
    category: 'Regional NOA',
    defaultBrand: 'TravelApp',
    suggestedMode: 'institutional',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[4].url,
    description: 'Celebración andina de gratitud a la Madre Tierra en Tucumán y todo el Norte Argentino.',
  },
  {
    id: 'eph_08_17_san_martin',
    month: 8,
    day: 17,
    title: 'Paso a la Inmortalidad del Gral. San Martín',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[5].url,
    description: 'Homenaje al Libertador y rutas históricas de Cuyo y la Cordillera.',
  },
  {
    id: 'eph_09_24_batalla_tucuman',
    month: 9,
    day: 24,
    title: '24 de Septiembre — Batalla de Tucumán',
    category: 'Regional NOA',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[3].url,
    description: 'Fecha clave tucumana para destacar turismo local y traslados seguros en la provincia.',
  },
  {
    id: 'eph_09_27_turismo',
    month: 9,
    day: 27,
    title: 'Día Mundial del Turismo',
    category: 'Turismo',
    defaultBrand: 'TravelApp',
    suggestedMode: 'escapada_xl',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[6].url,
    description: 'Fecha central del ecosistema TravelApp para inspirar nuevos viajes y beneficios.',
  },
  {
    id: 'eph_10_12_diversidad',
    month: 10,
    day: 12,
    title: 'Día del Respeto a la Diversidad Cultural',
    category: 'Patria',
    defaultBrand: 'TravelApp',
    suggestedMode: 'escapada_xl',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[7].url,
    description: 'Feriado ideal para conocer culturas y destinos de Argentina y Latinoamérica.',
  },
  {
    id: 'eph_10_19_madre',
    month: 10,
    day: 19,
    title: 'Día de la Madre — Regalá Experiencias',
    category: 'Comercial',
    defaultBrand: 'TravelApp',
    suggestedMode: 'escapada_xl',
    accentTheme: 'festive',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[0].url,
    description: 'Campaña emotiva y comercial para regalar un viaje o escapada especial.',
  },
  {
    id: 'eph_11_20_soberania',
    month: 11,
    day: 20,
    title: 'Día de la Soberanía Nacional',
    category: 'Patria',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'patria',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[11].url,
    description: 'Conmemoración patria y cierre de temporada de primavera en rutas argentinas.',
  },
  {
    id: 'eph_12_08_virgen',
    month: 12,
    day: 8,
    title: 'Feriado 8 de Diciembre — Previa de Verano',
    category: 'Turismo',
    defaultBrand: 'Both',
    suggestedMode: 'escapada_xl',
    accentTheme: 'brand',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[6].url,
    description: 'Finde largo de diciembre para lanzar escapadas y traslados de verano.',
  },
  {
    id: 'eph_12_25_navidad',
    month: 12,
    day: 25,
    title: 'Feliz Navidad — TravelApp & TravelCab',
    category: 'Comercial',
    defaultBrand: 'Both',
    suggestedMode: 'institutional',
    accentTheme: 'festive',
    defaultPhotoUrl: CURATED_STOCK_PHOTOS[12].url,
    description: 'Saludo navideño agradeciendo a viajeros, clientes y conductores.',
  },
];

export function getAllEphemerides(customList: EphemerisItem[] = []): EphemerisItem[] {
  return [...BUILTIN_EPHEMERIDES, ...customList];
}

export function getUpcomingEphemerides(
  customList: EphemerisItem[] = [],
  referenceDate: Date = new Date()
): EphemerisUpcoming[] {
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  return getAllEphemerides(customList)
    .map((item) => {
      let target = new Date(referenceDate.getFullYear(), item.month - 1, item.day);
      if (target.getTime() < startOfToday.getTime()) {
        target = new Date(referenceDate.getFullYear() + 1, item.month - 1, item.day);
      }
      const diffMs = target.getTime() - startOfToday.getTime();
      const daysUntil = Math.round(diffMs / 86_400_000);
      const yyyy = target.getFullYear();
      const mm = String(target.getMonth() + 1).padStart(2, '0');
      const dd = String(target.getDate()).padStart(2, '0');
      return {
        ...item,
        daysUntil,
        nextDateIso: `${yyyy}-${mm}-${dd}`,
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);
}
