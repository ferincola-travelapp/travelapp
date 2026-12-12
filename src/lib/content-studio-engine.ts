// =============================================================================
// CONTENT STUDIO AI ENGINE
// Lector IMAP (Gmail), Evaluador de Relevancia, Generador de Blog/Placas/Copys/Guiones
// y Sincronizador en vivo con Travis IA
// =============================================================================

import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { adminAwareGetDoc, adminAwareSetDoc } from '@/lib/firebase-admin';
import {
  listSourceEmails,
  saveSourceEmail,
  saveContentDraft,
  updateSourceEmail,
} from '@/lib/content-studio-store';
import { CURATED_STOCK_PHOTOS } from '@/lib/ephemerides-calendar';
import {
  CardTemplateStyle,
  ContentBrand,
  ContentDraft,
  ContentSourceEmail,
  EphemerisItem,
  TravisPose,
} from '@/types/content-studio';
import {
  CommentAutomationRule,
  DEFAULT_TRAVIS_CONFIG,
  TravisConfig,
  TravisKnowledgeEntry,
} from '@/types/messaging';

function getGeminiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || '';
  if (!key || key.includes('TU_')) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }
  return key;
}

function slugify(text: string): string {
  return (text || 'nota-viaje')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractUrlsFromEmail(htmlOrText: string): {
  links: string[];
  isGoogleAlert: boolean;
} {
  const isGoogleAlert =
    /googlealert|google\.com\/alerts/i.test(htmlOrText) ||
    /google\.com\/url\?/i.test(htmlOrText);

  const rawUrls = htmlOrText.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  const cleaned = new Set<string>();

  for (const raw of rawUrls) {
    try {
      const u = new URL(raw.replace(/[.,;]+$/, ''));
      if (u.hostname.includes('google.com') && u.pathname === '/url') {
        const inner = u.searchParams.get('url') || u.searchParams.get('q');
        if (inner && inner.startsWith('http')) {
          cleaned.add(inner);
          continue;
        }
      }
      if (
        !/unsubscribe|desuscribir|preferences|manage|fonts\.|gstatic\.|w3\.org|doubleclick/i.test(
          u.toString()
        )
      ) {
        cleaned.add(u.toString());
      }
    } catch {
      // ignore invalid url
    }
  }

  return {
    links: Array.from(cleaned).slice(0, 12),
    isGoogleAlert,
  };
}

export async function extractPdfTextWithGemini(
  base64Data: string,
  fileName: string
): Promise<string> {
  const geminiKey = getGeminiKey();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Extraé de forma estructurada todo el contenido comercial, fechas, salidas, destinos, tarifas, cuotas, hoteles, servicios incluidos y condiciones del PDF "${fileName}". No inventes datos.`,
              },
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 4096,
        },
      }),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini PDF error: ${err.slice(0, 200)}`);
  }

  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim().slice(0, 30000);
}

async function callGeminiJson<T>(prompt: string, maxTokens = 4096): Promise<T> {
  const geminiKey = getGeminiKey();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: maxTokens,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini JSON error (${res.status}): ${err.slice(0, 250)}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function evaluateEmailRelevance(input: {
  subject: string;
  from: string;
  rawText: string;
  extractedLinks: string[];
}): Promise<{
  relevanceScore: number;
  relevanceReason: string;
  suggestedBrand: ContentBrand;
  category: ContentSourceEmail['category'];
  keyFacts: ContentSourceEmail['keyFacts'];
}> {
  const prompt = `Sos el Director Editorial y Comercial de TravelApp (agencia de viajes, paquetes turísticos y excursiones en Tucumán/NOA, Argentina, Brasil, Caribe) y TravelCab (traslados urbanos, aeropuerto/terminal y viajes seguros en el Norte Argentino).

Analizá este correo recibido (puede ser un newsletter de operador turístico, aerolínea, hotel, alerta de noticias de turismo/Google Alerts o gacetilla) y devolvé JSON estricto con este formato:
{
  "relevanceScore": 0-100,
  "relevanceReason": "1 oración explicando por qué sirve o no para vender viajes o informar viajeros",
  "suggestedBrand": "TravelApp" | "TravelCab" | "Both",
  "category": "Promoción" | "Noticia" | "Destino" | "Movilidad",
  "keyFacts": {
    "destination": "Destino principal o tema",
    "datesBadge": "Ej: SALIDA 16 DE ENERO · 4 NOCHES Y 6 DÍAS (si aplica)",
    "departureFrom": "Ej: Salida desde Tucumán, Famaillá, Monteros y Santiago (si aplica)",
    "priceMain": "Ej: $449.990 o USD 1.826 (si hay tarifa)",
    "priceLabel": "Ej: Base DBL o + USD 350 imp.",
    "installments": "Ej: 3 cuotas sin interés de $161.996 (si aplica)",
    "secondaryRates": "Otras bases o tarifas menores",
    "amenities": ["máximo 5 ítems breves ej: Hotel Bonito, Pensión Completa, Bus Mix"]
  }
}

Reglas de puntuación:
- 80-100: Promoción turística concreta con destino/tarifa/fechas o noticia viral de turismo/vuelos/requisitos de viaje/eventos masivos que invitan a viajar o trasladarse.
- 50-79: Novedad útil de destinos o movilidad con potencial informativo.
- 0-49: Spam, facturas administrativas, alertas técnicas sin valor comercial/informativo para viajeros.

DATOS DEL CORREO:
Asunto: ${input.subject}
Remitente: ${input.from}
Links detectados: ${input.extractedLinks.join(', ')}
Contenido:
${input.rawText.slice(0, 9000)}`;

  try {
    const parsed = await callGeminiJson<any>(prompt, 1200);
    return {
      relevanceScore: Math.min(100, Math.max(0, Number(parsed.relevanceScore) || 50)),
      relevanceReason: String(parsed.relevanceReason || 'Correo procesado por IA.'),
      suggestedBrand:
        parsed.suggestedBrand === 'TravelCab' || parsed.suggestedBrand === 'Both'
          ? parsed.suggestedBrand
          : 'TravelApp',
      category: ['Promoción', 'Noticia', 'Destino', 'Movilidad'].includes(parsed.category)
        ? parsed.category
        : 'Noticia',
      keyFacts: parsed.keyFacts && typeof parsed.keyFacts === 'object' ? parsed.keyFacts : {},
    };
  } catch (err) {
    console.warn('[ContentStudio] Fallback relevance evaluation:', err);
    return {
      relevanceScore: 65,
      relevanceReason: 'Evaluación automática pendiente de revisión editorial.',
      suggestedBrand: 'TravelApp',
      category: 'Noticia',
      keyFacts: { destination: input.subject.slice(0, 60) },
    };
  }
}

export async function scanImapInbox(
  maxMessages = 15,
  authToken?: string
): Promise<{
  scanned: number;
  added: ContentSourceEmail[];
  skippedExisting: number;
}> {
  const host = process.env.CONTENT_IMAP_HOST || 'imap.gmail.com';
  const port = Number(process.env.CONTENT_IMAP_PORT || 993);
  const user = (process.env.CONTENT_IMAP_USER || '').trim();
  const pass = (process.env.CONTENT_IMAP_PASS || '').trim();

  if (!user || !pass) {
    throw new Error(
      'Faltan CONTENT_IMAP_USER o CONTENT_IMAP_PASS en las variables de entorno.'
    );
  }

  const existing = await listSourceEmails(authToken);
  const existingMsgIds = new Set(existing.map((e) => e.messageId));

  const client = new ImapFlow({
    host,
    port,
    secure: port === 993,
    auth: { user, pass },
    logger: false,
  });

  const added: ContentSourceEmail[] = [];
  let scanned = 0;
  let skippedExisting = 0;

  await client.connect();
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const status = await client.status('INBOX', { messages: true });
      const total = status && typeof status === 'object' ? status.messages || 0 : 0;
      if (total === 0) {
        return { scanned: 0, added: [], skippedExisting: 0 };
      }

      const startSeq = Math.max(1, total - maxMessages + 1);
      const range = `${startSeq}:${total}`;

      const rawMessages: { uid: number; source: Buffer }[] = [];
      for await (const msg of client.fetch(range, { uid: true, source: true })) {
        if (msg.source) {
          rawMessages.push({ uid: msg.uid, source: msg.source });
        }
      }

      // Process newest first
      for (const item of rawMessages.reverse()) {
        scanned++;
        const parsed = await simpleParser(item.source);
        const messageId =
          parsed.messageId || `imap-uid-${item.uid}-${parsed.date?.getTime() || Date.now()}`;

        if (existingMsgIds.has(messageId)) {
          skippedExisting++;
          continue;
        }

        const subject = parsed.subject || '(Sin asunto)';
        const from = parsed.from?.text || 'Desconocido';
        const receivedAt = parsed.date?.getTime() || Date.now();
        const htmlStr = typeof parsed.html === 'string' ? parsed.html : '';
        const textStr = parsed.text || (htmlStr ? stripHtmlToText(htmlStr) : '');

        const { links, isGoogleAlert } = extractUrlsFromEmail(htmlStr || textStr);
        let combinedText = textStr;

        // Extract text from up to 2 PDF attachments if present
        if (Array.isArray(parsed.attachments) && parsed.attachments.length > 0) {
          for (const att of parsed.attachments.slice(0, 2)) {
            const isPdf =
              att.contentType === 'application/pdf' ||
              (att.filename || '').toLowerCase().endsWith('.pdf');
            if (isPdf && att.content && att.content.byteLength <= 10 * 1024 * 1024) {
              try {
                const pdfText = await extractPdfTextWithGemini(
                  att.content.toString('base64'),
                  att.filename || 'adjunto.pdf'
                );
                if (pdfText) {
                  combinedText += `\n\n--- ADJUNTO PDF (${att.filename || 'documento'}) ---\n${pdfText}`;
                }
              } catch (pdfErr) {
                console.warn('[ContentStudio] Error leyendo PDF adjunto:', pdfErr);
              }
            }
          }
        }

        const evaluation = await evaluateEmailRelevance({
          subject,
          from,
          rawText: combinedText,
          extractedLinks: links,
        });

        const saved = await saveSourceEmail(
          {
            messageId,
            subject,
            from,
            receivedAt,
            rawText: combinedText.slice(0, 20000),
            sourceType:
              isGoogleAlert || /googlealerts/i.test(from) ? 'google_alert' : 'imap',
            extractedLinks: links,
            relevanceScore: evaluation.relevanceScore,
            relevanceReason: evaluation.relevanceReason,
            suggestedBrand: evaluation.suggestedBrand,
            category: evaluation.category,
            keyFacts: evaluation.keyFacts,
            status: 'new',
            createdAt: Date.now(),
          },
          authToken
        );

        existingMsgIds.add(messageId);
        added.push(saved);
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }

  return { scanned, added, skippedExisting };
}

export async function generateContentDraft(
  input:
    | { type: 'email'; email: ContentSourceEmail; templateStyle?: CardTemplateStyle }
    | {
        type: 'ephemeris';
        ephemeris: EphemerisItem;
        mode: 'institutional' | 'escapada_xl';
        brand?: ContentBrand;
      }
    | {
        type: 'custom';
        prompt: string;
        brand: ContentBrand;
        kind: 'commercial' | 'informative' | 'ephemeris';
        templateStyle?: CardTemplateStyle;
      },
  authToken?: string
): Promise<ContentDraft> {
  const stockCatalogText = CURATED_STOCK_PHOTOS.map(
    (p) => `- id: "${p.id}" | categoría: "${p.category}" | descripción: "${p.label}"`
  ).join('\n');

  let contextBlock = '';
  let defaultBrand: ContentBrand = 'TravelApp';
  let defaultKind: ContentDraft['kind'] = 'commercial';
  let defaultTemplate: CardTemplateStyle = 'classic_right';
  let defaultPose: TravisPose = 'presenting_left';
  let forcedPhotoUrl: string | undefined;
  let sourceEmailId: string | undefined;
  let ephemerisId: string | undefined;
  let accentTheme: 'brand' | 'patria' | 'festive' = 'brand';

  if (input.type === 'email') {
    const e = input.email;
    sourceEmailId = e.id;
    defaultBrand = e.suggestedBrand;
    defaultKind = e.category === 'Promoción' ? 'commercial' : 'informative';
    defaultTemplate = input.templateStyle || (e.category === 'Promoción' ? 'classic_right' : 'hero_top');
    contextBlock = `FUENTE: Correo / Alerta recibida
Asunto: ${e.subject}
Remitente: ${e.from}
Categoría detectada: ${e.category}
Marca sugerida: ${e.suggestedBrand}
Datos clave detectados: ${JSON.stringify(e.keyFacts)}
Links: ${e.extractedLinks.join(', ')}
Texto completo:
${e.rawText.slice(0, 12000)}`;
  } else if (input.type === 'ephemeris') {
    const eph = input.ephemeris;
    ephemerisId = eph.id;
    defaultBrand = input.brand || eph.defaultBrand;
    defaultKind = input.mode === 'institutional' ? 'ephemeris' : 'commercial';
    defaultTemplate = input.mode === 'institutional' ? 'ephemeris' : 'hero_top';
    accentTheme = eph.accentTheme;
    forcedPhotoUrl = eph.defaultPhotoUrl;
    contextBlock = `FUENTE: Efeméride / Fecha Especial del Calendario
Fecha: ${String(eph.day).padStart(2, '0')}/${String(eph.month).padStart(2, '0')}
Título: ${eph.title}
Categoría: ${eph.category}
Modo elegido: ${input.mode === 'institutional' ? 'Placa Institucional Conmemorativa (sin caja de precios, enfocada en identidad argentina/tucumana e invitación a viajar)' : 'Promo Feriado Largo / Escapada XL (con propuesta de escapada/traslado)'}
Descripción: ${eph.description}
Marca: ${defaultBrand}`;
  } else {
    defaultBrand = input.brand;
    defaultKind = input.kind;
    defaultTemplate =
      input.templateStyle ||
      (input.kind === 'ephemeris'
        ? 'ephemeris'
        : input.kind === 'commercial'
          ? 'classic_right'
          : 'hero_top');
    contextBlock = `FUENTE: Solicitud directa del equipo
Tipo: ${input.kind}
Marca objetivo: ${input.brand}
Consigna:
${input.prompt}`;
  }

  const aiPrompt = `Sos el Director Creativo, Editor de Blog SEO y Estratega Omnicanal de **TravelApp** (agencia de turismo, paquetes, escapadas y excursiones) y **TravelCab** (traslados seguros en ciudad, aeropuerto y terminal en Tucumán y el NOA).
Nuestro tono es argentino/rioplatense cercano ("vos", "consultá", "viajá", "reservá"), claro, confiable y **siempre enfocado en informar con valor real e invitar a viajar o trasladarse con nosotros**.

CATÁLOGO DE FOTOS HD DISPONIBLES (elegí el "photoId" que mejor coincida):
${stockCatalogText}

${contextBlock}

Devolvé **ÚNICAMENTE** un JSON válido con exactamente esta estructura:
{
  "brand": "TravelApp" | "TravelCab" | "Both",
  "kind": "commercial" | "informative" | "ephemeris",
  "templateStyle": "classic_right" | "curve_left" | "hero_top" | "ephemeris",
  "photoId": "uno de los id del catálogo de fotos",
  "cardData": {
    "topBadge": "Pastilla superior corta en MAYÚSCULAS (ej: SALIDA 16 DE ENERO · 4 NOCHES, o 9 DE JULIO · DÍA DE LA INDEPENDENCIA, o NOTICIA VIAJERA)",
    "headline": "Titular principal corto e impactante (2 a 5 palabras, ej: SAN RAFAEL, o DÍA DE LA INDEPENDENCIA)",
    "subheadline": "1 línea de apoyo (ciudades de salida o bajada clara, máx 85 caracteres)",
    "amenities": ["máximo 5 píldoras breves de servicios o puntos clave, máx 24 caracteres cada una"],
    "showPriceBox": true o false (true SOLO si hay tarifa real o promo concreta; false en noticias informativas sin precio o efemérides institucionales),
    "priceMain": "Ej: $449.990 o USD 1.826 (vacío si showPriceBox es false)",
    "priceLabel": "Ej: Base DBL o + imp. (vacío si showPriceBox es false)",
    "installmentsText": "Ej: 3 cuotas sin interés de $161.996 (vacío si no aplica)",
    "secondaryPriceNote": "Ej: Tarifa por persona · Sujeto a disponibilidad",
    "ephemerisQuote": "Frase inspiradora o resumen destacado de 2 líneas (especialmente clave si showPriceBox es false)",
    "ctaText": "Ej: Consultá financiación y cuotas →  o  Planificá tu próximo viaje →",
    "footerDomain": "travelapp.ar o travelcab.ar",
    "legalDisclaimer": "Ej: Tarifa por persona en pesos argentinos · Sujeto a disponibilidad (o vacío en efemérides)"
  },
  "blog": {
    "title": "Título atractivo y SEO para el Blog (60-80 caracteres)",
    "slug": "slug-amigable-sin-tildes",
    "category": "Promociones" | "Destinos" | "Consejos Viajeros" | "Movilidad TravelCab" | "Efemérides",
    "readTime": "3 min de lectura",
    "excerpt": "Resumen atrapante de 2 oraciones para la tarjeta del blog y Google.",
    "contentMarkdown": "Artículo completo en Markdown (mínimo 450 palabras) con ## subtítulos, listas con viñetas, datos prácticos reales de la fuente, consejos útiles para el viajero, mención natural a cómo viajar con TravelApp y llegar tranquilo al aeropuerto/terminal con TravelCab, y cierre invitando a consultar a Travis.",
    "travisPromptContext": "Mensaje breve pre-armado para WhatsApp cuando el lector toque 'Hablar con Travis' desde esta nota (ej: Hola Travis! Vi la nota sobre ... y quiero consultar disponibilidad y precios)."
  },
  "social": {
    "travelappCaption": "Copy completo listo para Instagram y Facebook de TravelApp (gancho en primera línea, beneficios/info en bullets con emojis sobrios, llamado a la acción 'Comentá INFO o escribinos por WhatsApp' y 5-7 hashtags).",
    "travelcabCaption": "Copy adaptado para el Instagram/Facebook de TravelCab (si el tema es turístico, enfocado en '¿Ya sacaste tu viaje? Reservá tu traslado seguro al aeropuerto o terminal con TravelCab'; si es efeméride o movilidad, saludo/novedad de ciudad).",
    "whatsappChannelText": "Texto ágil y directo (máx 450 caracteres) para reenviar al Canal de Novedades y Estados de WhatsApp con emojis claros e invitación a leer la nota o escribirnos.",
    "commentKeywords": ["info", "precio", "quiero", "viaje", "cuotas"],
    "commentPublicReply": "¡Hola @{usuario}! 🙌 Ya te enviamos por mensaje privado todos los detalles y opciones para viajar con TravelApp.",
    "commentPrivateDm": "¡Hola @{usuario}! 👋 Soy Travis de TravelApp. Gracias por comentar sobre esta propuesta. Contame para cuántas personas y en qué fecha te gustaría viajar así te paso la mejor opción."
  },
  "audiovisual": {
    "youtubeScript": {
      "title": "Título gancho optimizado para YouTube",
      "intro": "Primeros 15 segundos presentando el tema con la voz de Travis invitando a suscribirse.",
      "sections": ["Bloque 1: Lo más importante / datos clave", "Bloque 2: Consejos prácticos o detalles del paquete", "Bloque 3: Cómo aprovecharlo con TravelApp y TravelCab"],
      "outroCta": "Cierre invitando a entrar al link del blog en la descripción y escribirle a Travis."
    },
    "capsules": [
      {
        "index": 1,
        "title": "Cápsula 1 — Gancho Rápido (Noticia / Destino)",
        "durationSec": 25,
        "hook": "Frase de los primeros 3 segundos para frenar el scroll en TikTok/Reels",
        "body": "Desarrollo hablado claro de 15 segundos con el dato principal",
        "cta": "Comentá VIAJE o mirá el link en nuestro perfil",
        "visualNotes": "Qué mostrar en pantalla (ej: Travis en esquina + clips del destino + placa de texto)"
      },
      {
        "index": 2,
        "title": "Cápsula 2 — Detalle / Tips / Financiación",
        "durationSec": 30,
        "hook": "Gancho enfocado en precio/cuotas o tip clave",
        "body": "Explicación práctica en 20 segundos",
        "cta": "Escribile a Travis al WhatsApp oficial",
        "visualNotes": "Mostrar placa 9:16 + overlays con puntos clave"
      },
      {
        "index": 3,
        "title": "Cápsula 3 — Invitación Directa a Viajar / TravelCab",
        "durationSec": 20,
        "hook": "Gancho emocional invitando a salir de viaje",
        "body": "Cómo combinás tu viaje con TravelApp y traslado puerta a puerta con TravelCab",
        "cta": "Seguinos en el Canal de Novedades de WhatsApp",
        "visualNotes": "Cierre con logo TravelApp + TravelCab y QR"
      }
    ]
  }
}`;

  const generated = await callGeminiJson<any>(aiPrompt, 6000);

  const selectedPhoto =
    forcedPhotoUrl ||
    CURATED_STOCK_PHOTOS.find((p) => p.id === generated.photoId)?.url ||
    CURATED_STOCK_PHOTOS[0].url;

  const finalBrand: ContentBrand =
    generated.brand === 'TravelCab' || generated.brand === 'Both'
      ? generated.brand
      : defaultBrand;

  const finalTemplate: CardTemplateStyle = ['classic_right', 'curve_left', 'hero_top', 'ephemeris'].includes(
    generated.templateStyle
  )
    ? generated.templateStyle
    : defaultTemplate;

  const finalPose: TravisPose =
    finalTemplate === 'curve_left'
      ? 'pointing_right'
      : finalTemplate === 'hero_top'
        ? 'presenting_right'
        : defaultPose;

  const rawSlug = slugify(generated.blog?.slug || generated.blog?.title || 'novedad-travelapp');
  const uniqueSlug = `${rawSlug}-${Date.now().toString(36).slice(-4)}`;

  const showPriceBox =
    typeof generated.cardData?.showPriceBox === 'boolean'
      ? generated.cardData.showPriceBox
      : defaultKind === 'commercial';

  const now = Date.now();
  const draft: Omit<ContentDraft, 'id'> = {
    ...(sourceEmailId ? { sourceEmailId } : {}),
    ...(ephemerisId ? { ephemerisId } : {}),
    kind: ['commercial', 'informative', 'ephemeris'].includes(generated.kind)
      ? generated.kind
      : defaultKind,
    brand: finalBrand,
    templateStyle: finalTemplate,
    travisPose: finalPose,
    cardData: {
      topBadge: String(generated.cardData?.topBadge || 'NOVEDAD TRAVELAPP').slice(0, 60),
      headline: String(generated.cardData?.headline || 'VIAJÁ CON TRAVELAPP').slice(0, 50),
      subheadline: String(generated.cardData?.subheadline || '').slice(0, 120),
      amenities: Array.isArray(generated.cardData?.amenities)
        ? generated.cardData.amenities.map(String).slice(0, 5)
        : [],
      showPriceBox,
      priceMain: String(generated.cardData?.priceMain || ''),
      priceLabel: String(generated.cardData?.priceLabel || ''),
      installmentsText: String(generated.cardData?.installmentsText || ''),
      secondaryPriceNote: String(generated.cardData?.secondaryPriceNote || ''),
      ephemerisQuote: String(generated.cardData?.ephemerisQuote || ''),
      ctaText: String(generated.cardData?.ctaText || 'Consultá financiación y cuotas →'),
      footerDomain:
        String(generated.cardData?.footerDomain || '').trim() ||
        (finalBrand === 'TravelCab' ? 'travelcab.ar' : 'travelapp.ar'),
      legalDisclaimer: String(generated.cardData?.legalDisclaimer || ''),
      photoUrl: selectedPhoto,
      accentTheme,
    },
    blog: {
      enabled: true,
      title: String(generated.blog?.title || 'Novedades de Viajes | TravelApp'),
      slug: uniqueSlug,
      category: String(generated.blog?.category || 'Destinos'),
      readTime: String(generated.blog?.readTime || '3 min de lectura'),
      excerpt: String(generated.blog?.excerpt || ''),
      contentMarkdown: String(generated.blog?.contentMarkdown || ''),
      coverImageUrl: selectedPhoto,
      youtubeUrl: '',
      travisPromptContext: String(
        generated.blog?.travisPromptContext ||
          `¡Hola Travis! Leí la nota "${generated.blog?.title || ''}" en el blog y quiero más info para viajar.`
      ),
    },
    social: {
      travelappCaption: String(generated.social?.travelappCaption || ''),
      travelcabCaption: String(generated.social?.travelcabCaption || ''),
      whatsappChannelText: String(generated.social?.whatsappChannelText || ''),
      commentKeywords: Array.isArray(generated.social?.commentKeywords)
        ? generated.social.commentKeywords.map(String)
        : ['info', 'precio', 'viaje'],
      commentPublicReply: String(
        generated.social?.commentPublicReply ||
          '¡Hola @{usuario}! 🙌 Te enviamos toda la info por mensaje privado.'
      ),
      commentPrivateDm: String(
        generated.social?.commentPrivateDm ||
          '¡Hola @{usuario}! 👋 Soy Travis de TravelApp. ¿Qué fecha y cuántas personas te gustaría consultar?'
      ),
    },
    audiovisual: {
      youtubeScript: {
        title: String(generated.audiovisual?.youtubeScript?.title || ''),
        intro: String(generated.audiovisual?.youtubeScript?.intro || ''),
        sections: Array.isArray(generated.audiovisual?.youtubeScript?.sections)
          ? generated.audiovisual.youtubeScript.sections.map(String)
          : [],
        outroCta: String(generated.audiovisual?.youtubeScript?.outroCta || ''),
      },
      capsules: Array.isArray(generated.audiovisual?.capsules)
        ? generated.audiovisual.capsules.map((c: any, idx: number) => ({
            index: Number(c.index) || idx + 1,
            title: String(c.title || `Cápsula ${idx + 1}`),
            durationSec: Number(c.durationSec) || 25,
            hook: String(c.hook || ''),
            body: String(c.body || ''),
            cta: String(c.cta || ''),
            visualNotes: String(c.visualNotes || ''),
          }))
        : [],
    },
    publishTargets: {
      blog: true,
      syncTravis: true,
      fbTravelApp: finalBrand === 'TravelApp' || finalBrand === 'Both',
      igTravelAppFeed: finalBrand === 'TravelApp' || finalBrand === 'Both',
      igTravelAppStory: finalBrand === 'TravelApp' || finalBrand === 'Both',
      fbTravelCab: finalBrand === 'TravelCab' || finalBrand === 'Both',
      igTravelCabFeed: finalBrand === 'TravelCab' || finalBrand === 'Both',
      igTravelCabStory: finalBrand === 'TravelCab',
      whatsappBridge: true,
    },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
  };

  const saved = await saveContentDraft(draft, authToken);

  if (sourceEmailId) {
    await updateSourceEmail(
      sourceEmailId,
      { status: 'draft_created', draftId: saved.id },
      authToken
    );
  }

  return saved;
}

export async function syncPublishedDraftToTravis(
  draft: ContentDraft,
  publishedSocialPosts: {
    platform: 'instagram' | 'facebook';
    brand: 'TravelApp' | 'TravelCab';
    postId: string;
    permalink?: string;
  }[],
  blogUrl: string,
  authToken?: string
): Promise<{ knowledgeEntryId: string; rulesCreated: number }> {
  const snap = await adminAwareGetDoc('travisConfig', 'main', authToken);
  const rawData = snap.exists ? (snap.data() as Partial<TravisConfig>) : {};
  const currentConfig: TravisConfig = {
    ...DEFAULT_TRAVIS_CONFIG,
    ...rawData,
    updatedAt: typeof rawData.updatedAt === 'number' ? rawData.updatedAt : Date.now(),
  };

  const knowledgeEntryId = `kb_studio_${draft.id}`;
  const priceText = draft.cardData.showPriceBox
    ? `\n- **Tarifa destacada:** ${draft.cardData.priceMain} ${draft.cardData.priceLabel || ''}\n- **Financiación:** ${draft.cardData.installmentsText || 'Consultar cuotas'}\n- **Detalles:** ${draft.cardData.secondaryPriceNote || ''}`
    : '';

  const newKnowledge: TravisKnowledgeEntry = {
    id: knowledgeEntryId,
    title: `[Estudio Contenidos] ${draft.cardData.headline} (${draft.cardData.topBadge})`,
    category: draft.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp',
    sector: 'Promociones y Blog',
    sourceType: 'url',
    sourceUrl: blogUrl,
    content: `# ${draft.blog.title}\n\n- **Resumen:** ${draft.blog.excerpt}\n- **Salidas / Alcance:** ${draft.cardData.subheadline}${priceText}\n- **Servicios / Puntos clave:** ${(draft.cardData.amenities || []).join(' · ')}\n- **Link oficial del Blog:** ${blogUrl}\n\n${draft.blog.contentMarkdown.slice(0, 3500)}`,
    includeNotes: 'Invitar al pasajero a cotizar o reservar, y ofrecer link al blog para ver la nota completa.',
    allowClosingSale: false,
    createdAt: Date.now(),
  };

  const existingKb = Array.isArray(currentConfig.knowledgeBase)
    ? currentConfig.knowledgeBase.filter((k) => k.id !== knowledgeEntryId)
    : [];
  const nextKb = [newKnowledge, ...existingKb].slice(0, 80);

  const existingRules = Array.isArray(currentConfig.commentRules)
    ? [...currentConfig.commentRules]
    : [];
  let rulesCreated = 0;

  for (const post of publishedSocialPosts) {
    if (!post.postId) continue;
    const ruleId = `rule_studio_${draft.id}_${post.platform}_${post.brand}`;
    if (existingRules.some((r) => r.id === ruleId)) continue;

    const newRule: CommentAutomationRule = {
      id: ruleId,
      name: `🤖 Studio · ${post.brand} (${post.platform.toUpperCase()}) · ${draft.cardData.headline}`,
      platform: post.platform,
      postId: post.postId,
      postUrl: post.permalink || blogUrl,
      postCaption: (post.brand === 'TravelCab'
        ? draft.social.travelcabCaption
        : draft.social.travelappCaption
      ).slice(0, 140),
      keywords: draft.social.commentKeywords || ['info', 'precio', 'viaje'],
      publicReplies: [
        draft.social.commentPublicReply ||
          '¡Hola @{usuario}! 🙌 Ya te escribimos por privado con toda la info.',
      ],
      sendPrivateDm: true,
      privateDmText: `${draft.social.commentPrivateDm}\n\n👉 Mirá la nota completa acá: ${blogUrl}`,
      useTravisAiForDm: true,
      businessUnit: post.brand === 'TravelCab' ? 'TravelCab (Usuario)' : 'TravelApp',
      isActive: true,
      stats: { commentsReplied: 0, dmsSent: 0 },
      createdAt: Date.now(),
    };

    existingRules.unshift(newRule);
    rulesCreated++;
  }

  await adminAwareSetDoc(
    'travisConfig',
    'main',
    {
      ...currentConfig,
      knowledgeBase: nextKb,
      commentRules: existingRules.slice(0, 60),
      updatedAt: Date.now(),
    },
    true,
    authToken
  );

  return { knowledgeEntryId, rulesCreated };
}
