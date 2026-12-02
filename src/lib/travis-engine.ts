// =============================================================================
// TRAVIS IA — Core Cognitive Engine & Omnichannel Coordinator
// =============================================================================

import { serverGetDoc, serverGetDocs, serverAddDoc, serverUpdateDoc } from '@/lib/firestore-server';
import { TravisConfig, DEFAULT_TRAVIS_CONFIG } from '@/types/messaging';
import { queryExternalServiceProviders, formatExternalProvidersForPrompt } from '@/lib/external-providers';
import { normalizeBusinessUnit } from '@/lib/permissions';

export function detectDetailedBusinessUnit(
  message: string,
  existingUnit?: string
): 'TravelCab (Usuario)' | 'TravelCab (Conductor)' | 'TravelApp Experience' | 'TravelApp Rewards' | 'TravelApp Afiliados' | 'TravelApp' {
  const msg = (message || '').toLowerCase();

  if (
    msg.includes('quiero ser chofer') ||
    msg.includes('trabajar como chofer') ||
    msg.includes('ser conductor') ||
    msg.includes('requisitos para chofer') ||
    msg.includes('requisitos para conductor') ||
    msg.includes('inscribir mi auto') ||
    msg.includes('registrar mi auto') ||
    msg.includes('app de conductor') ||
    msg.includes('app chofer') ||
    msg.includes('comision de chofer') ||
    msg.includes('ganancias chofer') ||
    msg.includes('manejar en travelcab') ||
    msg.includes('dar de alta auto') ||
    msg.includes('licencia profesional')
  ) {
    return 'TravelCab (Conductor)';
  }

  if (
    msg.includes('afiliado') ||
    msg.includes('afiliados') ||
    msg.includes('programa de afiliados') ||
    msg.includes('comisionar') ||
    msg.includes('comision por referir') ||
    msg.includes('referido') ||
    msg.includes('codigo de referido') ||
    msg.includes('link de afiliado') ||
    msg.includes('soy agencia') ||
    msg.includes('agencia asociada') ||
    msg.includes('partner')
  ) {
    return 'TravelApp Afiliados';
  }

  if (
    msg.includes('punto') ||
    msg.includes('puntos') ||
    msg.includes('reward') ||
    msg.includes('rewards') ||
    msg.includes('canjear') ||
    msg.includes('canje') ||
    msg.includes('beneficio') ||
    msg.includes('beneficios') ||
    msg.includes('comercio adherido') ||
    msg.includes('billetera') ||
    msg.includes('cashback')
  ) {
    return 'TravelApp Rewards';
  }

  if (
    msg.includes('tour') ||
    msg.includes('tours') ||
    msg.includes('excursion') ||
    msg.includes('excursiones') ||
    msg.includes('experiencia') ||
    msg.includes('paseo') ||
    msg.includes('tafi') ||
    msg.includes('quilmes') ||
    msg.includes('san javier') ||
    msg.includes('cadillal') ||
    msg.includes('paquete turistico') ||
    msg.includes('guia') ||
    msg.includes('turismo')
  ) {
    return 'TravelApp Experience';
  }

  if (
    msg.includes('viaje') ||
    msg.includes('viajar') ||
    msg.includes('remis') ||
    msg.includes('taxi') ||
    msg.includes('auto') ||
    msg.includes('cuanto sale') ||
    msg.includes('precio de') ||
    msg.includes('cotizar') ||
    msg.includes('traslado') ||
    msg.includes('pedir un auto') ||
    msg.includes('pedir remis') ||
    msg.includes('aeropuerto') ||
    msg.includes('terminal') ||
    msg.includes('travelcab')
  ) {
    return 'TravelCab (Usuario)';
  }

  if (existingUnit) {
    if (existingUnit.includes('Conductor')) return 'TravelCab (Conductor)';
    if (existingUnit.includes('Usuario') || existingUnit === 'TravelCab') return 'TravelCab (Usuario)';
    if (existingUnit.includes('Experience') || existingUnit.includes('Experiencias')) return 'TravelApp Experience';
    if (existingUnit.includes('Rewards')) return 'TravelApp Rewards';
    if (existingUnit.includes('Afiliados')) return 'TravelApp Afiliados';
  }

  return 'TravelApp';
}

export function detectSectorForUnit(message: string, unit: string): string {
  const msg = (message || '').toLowerCase();
  const isCab = unit.toLowerCase().includes('travelcab') || unit.toLowerCase().includes('conductor');
  const isDriver = unit.toLowerCase().includes('conductor');
  const isRewards = unit.toLowerCase().includes('reward');
  const isExperience = unit.toLowerCase().includes('experience');

  if (
    msg.includes('reclamo') ||
    msg.includes('queja') ||
    msg.includes('reembolso') ||
    msg.includes('devolucion') ||
    msg.includes('cobro mal') ||
    msg.includes('cobro de mas') ||
    msg.includes('me cobraron') ||
    msg.includes('estafa') ||
    msg.includes('denuncia')
  ) {
    return 'Reclamos';
  }

  if (
    msg.includes('emergencia') ||
    msg.includes('accidente') ||
    msg.includes('guardia') ||
    msg.includes('urgente') ||
    msg.includes('varado')
  ) {
    if (isCab) return isDriver ? 'Ayuda Conductores' : 'Ayuda Usuario';
    return 'Guardia';
  }

  if (
    msg.includes('curriculum') ||
    msg.includes('cv') ||
    msg.includes('trabajar con ustedes') ||
    msg.includes('entrevista') ||
    msg.includes('rrhh') ||
    msg.includes('postulacion')
  ) {
    return isCab ? 'Atención Conductores' : 'Recursos Humanos';
  }

  if (
    msg.includes('error') ||
    msg.includes('no anda') ||
    msg.includes('no funciona') ||
    msg.includes('bug') ||
    msg.includes('se cierra') ||
    msg.includes('no puedo entrar') ||
    msg.includes('soporte') ||
    msg.includes('contraseña') ||
    msg.includes('clave')
  ) {
    if (isRewards || isExperience) return 'Atención al Cliente';
    return 'Soporte';
  }

  if (msg.includes('ayuda') || msg.includes('como hago') || msg.includes('no entiendo')) {
    if (isCab) return isDriver ? 'Ayuda Conductores' : 'Ayuda Usuario';
    if (!isRewards && !isExperience) return 'Ayuda';
  }

  if (
    msg.includes('comprar') ||
    msg.includes('reservar') ||
    msg.includes('cotizar') ||
    msg.includes('precio') ||
    msg.includes('presupuesto') ||
    msg.includes('pagar')
  ) {
    if (!isCab && !isRewards) return 'Ventas';
  }

  if (
    isRewards &&
    (msg.includes('comercio') || msg.includes('partner') || msg.includes('adherir') || msg.includes('local'))
  ) {
    return 'Atención a Partners';
  }

  if (isCab) {
    return isDriver ? 'Atención Conductores' : 'Atención Usuarios';
  }

  return 'Atención al Cliente';
}

async function getTravisConfig(): Promise<TravisConfig> {
  try {
    const configDoc = await serverGetDoc('travisConfig', 'main');
    if (configDoc.exists) {
      return configDoc.data() as TravisConfig;
    }
  } catch { /* fallback */ }
  return { ...DEFAULT_TRAVIS_CONFIG, updatedAt: Date.now() };
}

async function getEcosystemCatalogs(): Promise<string> {
  let catalogContext = '';
  try {
    const expSnap = await serverGetDocs('experiences');
    if (!expSnap.empty) {
      catalogContext += '\n### CATÁLOGO DE EXPERIENCIAS (TOURS) ACTIVAS:\n';
      expSnap.docs.forEach((d) => {
        const t = d.data();
        catalogContext += `- ${t.title} (ID: ${t.id}): Ubicación: ${t.location}, Precio: $${t.price} ${t.currency || 'ARS'}, Salida: ${t.departureDate || 'A convenir'}, Tipo: ${t.tripType}, Disponibilidad: ${t.availability || 'Disponible'}. Servicios: ${t.services?.join(', ') || 'Varios'}. Descripción: ${t.description || ''}\n`;
      });
    }

    const rewardsSnap = await serverGetDocs('reward_items');
    if (!rewardsSnap.empty) {
      catalogContext += '\n### PROGRAMA DE PREMIOS Y BENEFICIOS REWARDS:\n';
      rewardsSnap.docs.forEach((d) => {
        const r = d.data();
        catalogContext += `- ${r.title}: Requiere ${r.pointsRequired} puntos. Categoría: ${r.category}, Comercio/Socio: ${r.partner || 'TravelApp'}, Estado: ${r.availability || 'Disponible'}. Descripción: ${r.description || ''}\n`;
      });
    }
  } catch (err) {
    console.warn('[Travis RAG] Error loading catalogs:', err);
  }
  return catalogContext;
}

async function estimateTravelCabFare(
  origin: string,
  destination: string,
  categoryName: string = 'Estandar'
): Promise<{
  cost: number;
  distanceKm: number;
  durationMin: number;
  status: string;
}> {
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  let distanceKm = 8.5;
  let durationMin = 15;
  let status = 'mock_fallback';

  if (mapsKey && !mapsKey.includes('TU_')) {
    try {
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destination)}&key=${mapsKey}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data.rows?.[0]?.elements?.[0]?.status === 'OK') {
        const element = data.rows[0].elements[0];
        distanceKm = Number((element.distance.value / 1000).toFixed(1));
        durationMin = Math.round(element.duration.value / 60);
        status = 'google_api';
      }
    } catch (err) {
      console.warn('[Travis Maps API] Routing failed, using fallback:', err);
    }
  }

  let categoryId = 'cat-1';
  if (categoryName.toLowerCase() === 'premium') {
    categoryId = 'cat-2';
  } else if (categoryName.toLowerCase() === 'taxi') {
    categoryId = 'cat-3';
  }

  try {
    const catSnap = await serverGetDocs('categories');
    if (!catSnap.empty) {
      const matchedCat = catSnap.docs.find((d) => {
        const name = (d.data().name || '').toLowerCase();
        return name === categoryName.toLowerCase() || d.id === categoryName.toLowerCase();
      });
      if (matchedCat) {
        categoryId = matchedCat.id;
      }
    }
  } catch (err) {
    console.warn('[Travis Pricing] Error fetching categories:', err);
  }

  let baseFare = 0;
  let pricePerKm = 0;
  let travelMinutePrice = 0;
  let minimumFare = 0;
  let hasActiveTariff = false;

  try {
    const activeTariffSnap = await serverGetDocs('tariffs', {
      where: [['isActive', '==', true]],
    });
    if (!activeTariffSnap.empty) {
      const matchedTariffDoc = activeTariffSnap.docs.find((d) => {
        const cat = (d.data().category || '').toLowerCase();
        return cat === categoryId.toLowerCase() || cat === categoryName.toLowerCase();
      });

      if (matchedTariffDoc) {
        const t = matchedTariffDoc.data();
        baseFare = t.baseFare !== undefined ? t.baseFare : 300;
        pricePerKm = t.pricePerKm !== undefined ? t.pricePerKm : 180;
        travelMinutePrice = t.travelMinutePrice !== undefined ? t.travelMinutePrice : 50;
        minimumFare = t.minimumFare !== undefined ? t.minimumFare : 450;
        hasActiveTariff = true;
        status += `_with_db_tariff_${matchedTariffDoc.id}`;
      }
    }
  } catch (err) {
    console.warn('[Travis Pricing] Error loading active tariffs from DB:', err);
  }

  let cost = 0;
  if (!hasActiveTariff) {
    const normalizedCat = categoryName.toLowerCase();
    pricePerKm = normalizedCat === 'premium' ? 550 : normalizedCat === 'taxi' ? 450 : 350;
    baseFare = normalizedCat === 'premium' ? 600 : normalizedCat === 'taxi' ? 450 : 350;
    cost = Math.round(baseFare + pricePerKm * distanceKm);
  } else {
    const calculated = baseFare + pricePerKm * distanceKm + travelMinutePrice * durationMin;
    cost = Math.max(minimumFare, Math.round(calculated));
  }

  return { cost, distanceKm, durationMin, status };
}

export async function processTravisMessage(
  message: string,
  history: any[],
  businessUnit: string,
  conversationId?: string,
  audioInput?: { base64: string; mimeType: string }
) {
  const detectedUnit = detectDetailedBusinessUnit(message, businessUnit);
  const externalProvidersData = await queryExternalServiceProviders(message, detectedUnit);
  const externalProvidersPrompt = formatExternalProvidersForPrompt(externalProvidersData);

  const config = await getTravisConfig();
  const catalogs = await getEcosystemCatalogs();

  const now = new Date();
  const argTime = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Tucuman',
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const currentHour = parseInt(argTime, 10);

  const isOutOfHours = currentHour >= 22 || currentHour < 8;
  const isDispatchAllowed = isOutOfHours || !!config.isAiDispatchForcedEnabled;

  let systemPrompt = config.systemPrompt;
  systemPrompt += `\n\nCONTEXTO GENERAL DEL NEGOCIO:\n${config.businessContext}`;

  systemPrompt += `
\nINSTRUCCIONES CRÍTICAS DE SISTEMA (OCULTAS AL USUARIO):
1. **Identificación y Segmentación en 6 Unidades de Negocio**:
   Al final de cada respuesta que des, debes clasificar internamente la consulta del usuario agregando de forma invisible la siguiente etiqueta: [UNIT: NOMBRE_UNIDAD]. Las únicas opciones válidas son:
   * [UNIT: TravelCab (Usuario)]
   * [UNIT: TravelCab (Conductor)]
   * [UNIT: TravelApp Experience]
   * [UNIT: TravelApp Rewards]
   * [UNIT: TravelApp Afiliados]
   * [UNIT: TravelApp]

2. **Pautas específicas por Unidad de Negocio**:
   * **TravelCab (Usuario)**: Para cotizar, solo necesitas Origen y Destino. Responde normalmente e incluye la etiqueta exacta: [QUOTE: ORIGEN TO DESTINO].
   * **TravelCab (Conductor)**: Requisitos: Licencia profesional al día, auto modelo 2013+, seguro, cédula, VTV/RTO y antecedentes penales. Enlace: https://travelapp.ar/descargas.
   * **TravelApp Experience**: Tours en Tucumán y Norte Argentino. Pagos online seguros con Mercado Pago.
   * **TravelApp Rewards**: Programa de beneficios y canjes.
   * **TravelApp Afiliados**: Programa de referidos.

3. **Despacho de Viajes**: Solo usar [DISPATCH: TIPO_SERVICIO | ORIGEN TO DESTINO | PASAJERO | TELEFONO | ASIENTOS | PAGO | CATEGORIA] si "¿Despacho IA habilitado?" es SÍ.
   * Hora actual en Tucumán: ${currentHour}:00 hs. ¿Despacho IA habilitado?: ${isDispatchAllowed ? 'SÍ' : 'NO'}.
4. **Botones Interactivos de WhatsApp**: [BUTTONS: Opcion 1 | Opcion 2 | Opcion 3].
5. **Captura de Leads y Datos**: [DATA: {"name": "...", "phone": "...", "email": "...", "handoff": true/false}].
6. **Escalamiento Humano (Handoff)**: Si solicita hablar con una persona, pon "handoff": true en [DATA: ...].
7. **Localización de Lenguaje**: Español rioplatense argentino cálido y profesional.
`;

  const needsHandoffDirect = config.handoffTriggers.some((trigger) =>
    message.toLowerCase().includes(trigger.toLowerCase())
  );

  if (needsHandoffDirect && conversationId) {
    await serverUpdateDoc('conversations', conversationId, {
      status: 'pending',
      lastMessage: 'Handoff escalado por trigger de texto',
      lastMessageAt: Date.now(),
    });
    return {
      response:
        'Entendido, che. En este momento te conecto con un miembro de nuestro equipo para que te asista de forma personalizada. Por favor, aguardá un instante. 🙏',
      buttons: [{ id: 'btn_talk_human', title: '👤 Esperar Operador' }],
      needsHandoff: true,
      businessUnit,
      source: 'local_handoff',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;
  let aiResponse = '';
  let isMock = true;

  const officialUnit = normalizeBusinessUnit(businessUnit);
  const unitGreeting = config.unitGreetings?.[officialUnit];

  const knowledgeBaseSerialized =
    (config.knowledgeBase
      ?.map((k) => {
        const rules: string[] = [];
        rules.push(
          k.allowClosingSale
            ? 'REGLA DE CIERRE: AUTORIZADO A CERRAR VENTA directamente en este servicio.'
            : 'REGLA DE CIERRE: NO CERRAR VENTA — Asesorá al cliente y derivá/agendá con un operador humano para el cierre.'
        );
        if (k.includeNotes?.trim()) rules.push(`QUÉ INFORMACIÓN SÍ TOMAR: ${k.includeNotes.trim()}`);
        if (k.excludeNotes?.trim()) rules.push(`PROHIBIDO DECIRLE AL CLIENTE: ${k.excludeNotes.trim()}`);
        return `## [Artículo: ${k.category}${k.sector ? ` | Sector: ${k.sector}` : ''}] ${k.title}\n${rules.join('\n')}\n\n${k.content}`;
      })
      .join('\n\n---\n\n') || '') +
    '\n' +
    catalogs;

  const salesAndGreetingPolicy = `\n\nPOLÍTICA COMERCIAL Y SALUDO OFICIAL:\n- Por regla general asesorás y derivás a operador humano salvo autorización explícita.${
    unitGreeting?.trim()
      ? `\n- SALUDO ESTANDARIZADO PARA ${officialUnit}: "${unitGreeting.trim()}"`
      : ''
  }`;

  if (geminiKey && !geminiKey.includes('TU_')) {
    try {
      const contents: any[] = [];
      if (history && Array.isArray(history)) {
        history.forEach((h: any) => {
          const role = h.role === 'assistant' || h.role === 'travis' || h.role === 'model' ? 'model' : 'user';
          contents.push({
            role,
            parts: [{ text: h.content || h.message || '' }],
          });
        });
      }

      if (audioInput && audioInput.base64) {
        contents.push({
          role: 'user',
          parts: [
            {
              text:
                message && message !== '[Nota de voz de WhatsApp recibida]'
                  ? message
                  : 'Escuchá atentamente este mensaje de audio del cliente y respondé cordialmente como Travis de TravelApp:',
            },
            {
              inlineData: {
                mimeType: audioInput.mimeType || 'audio/ogg',
                data: audioInput.base64,
              },
            },
          ],
        });
      } else {
        contents.push({
          role: 'user',
          parts: [{ text: message }],
        });
      }

      const fullPrompt = `${systemPrompt}${salesAndGreetingPolicy}\n\nBASE DE CONOCIMIENTOS DE LA EMPRESA (RAG):\n${knowledgeBaseSerialized}${externalProvidersPrompt}`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: fullPrompt }] },
            generationConfig: { temperature: 0.7, maxOutputTokens: 1000 },
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (aiResponse) isMock = false;
      } else {
        const errText = await response.text();
        console.warn('[Travis Gemini REST] API call failed:', errText);
      }
    } catch (err) {
      console.warn('[Travis Gemini REST] Fetch failed, fallback to mock:', err);
    }
  }

  if (isMock) {
    const queryTerm = message.toLowerCase();
    const matchedArticle = config.knowledgeBase?.find(
      (k) =>
        queryTerm.includes(k.title.toLowerCase()) ||
        k.title.toLowerCase().split(/\s+/).some((word) => word.length > 3 && queryTerm.includes(word)) ||
        k.content.toLowerCase().includes(queryTerm)
    );

    if (matchedArticle) {
      aiResponse = matchedArticle.content;
    } else if (
      queryTerm.includes('cotiz') ||
      queryTerm.includes('cuanto sale') ||
      queryTerm.includes('precio de')
    ) {
      aiResponse = `Por supuesto, puedo darte un estimado. [QUOTE: Yerba Buena TO Plaza Independencia tucuman]. Si deseas pedir tu móvil, descargá la app TravelCab.`;
    } else {
      aiResponse = `¡Hola! Soy Travis, tu asistente virtual de TravelApp. Puedo ayudarte con TravelCab, Experiencias o Rewards. ¿En qué te puedo ayudar hoy?`;
    }
  }

  const quoteRegex = /\[QUOTE:\s*([^\]]+?)\s*TO\s*([^\]]+?)\]/i;
  const quoteMatch = aiResponse.match(quoteRegex);
  if (quoteMatch) {
    const origin = quoteMatch[1].trim();
    const destination = quoteMatch[2].trim();

    let categoriesList: { id: string; name: string }[] = [];
    try {
      const catSnap = await serverGetDocs('categories');
      if (!catSnap.empty) {
        categoriesList = catSnap.docs.map((d) => ({ id: d.id, name: d.data().name || d.id }));
      }
    } catch {
      // ignore
    }
    if (categoriesList.length === 0) {
      categoriesList = [
        { id: 'cat-1', name: 'Estandar' },
        { id: 'cat-2', name: 'Premium' },
        { id: 'cat-3', name: 'Taxi' },
      ];
    }

    let pricingDetailsText = '';
    let primaryEstimation: any = null;
    for (const cat of categoriesList) {
      const estimation = await estimateTravelCabFare(origin, destination, cat.name);
      if (!primaryEstimation) primaryEstimation = estimation;
      pricingDetailsText += `• **${cat.name}:** $${estimation.cost.toLocaleString('es-AR')} ARS\n`;
    }

    const pricingText =
      `\n\n📌 **COTIZACIÓN ESTIMADA DE TRASLADO (TravelCab):**\n` +
      `• **Desde:** ${origin}\n` +
      `• **Hasta:** ${destination}\n` +
      `• **Distancia aprox:** ${primaryEstimation.distanceKm} km (${primaryEstimation.durationMin} mins)\n\n` +
      `🚕 **Opciones de viaje disponibles:**\n` +
      pricingDetailsText +
      `*(El costo final puede variar por tráfico o paradas intermedias)*`;

    aiResponse = aiResponse.replace(quoteRegex, () => pricingText);
  }

  // Solo permitir despacho IA si está explícitamente habilitado en servidor
  const dispatchRegex = /\[DISPATCH:\s*([^\]]+?)\]/i;
  const dispatchMatch = aiResponse.match(dispatchRegex);
  if (dispatchMatch) {
    if (!isDispatchAllowed) {
      aiResponse = aiResponse.replace(
        dispatchRegex,
        '\n\n🚕 Para pedir un móvil en este horario, usá la app móvil oficial de TravelCab (https://travelapp.ar/descargas) o aguardá a un operador.'
      );
    } else {
      const rawParams = dispatchMatch[1].split('|').map((s: string) => s.trim());
      if (rawParams.length >= 4) {
        const serviceType = rawParams[0].toUpperCase() === 'ARC' ? 'ARC' : 'MU';
        const routeParts = rawParams[1].split(/\s+TO\s+/i);
        const origin = routeParts[0] ? routeParts[0].trim() : 'Origen no especificado';
        const destination = routeParts[1] ? routeParts[1].trim() : 'Destino no especificado';
        const passengerName = rawParams[2] || 'Pasajero Chat';
        const passengerPhone = rawParams[3] || 'No provisto';
        const seats = rawParams[4] ? parseInt(rawParams[4], 10) || 1 : 1;
        const paymentMethod = rawParams[5] || 'Efectivo';
        const categoryName = rawParams[6] || 'Estandar';

        try {
          const estimation = await estimateTravelCabFare(origin, destination, categoryName);
          const finalPrice = serviceType === 'ARC' ? estimation.cost * seats : estimation.cost;

          const tripRef = await serverAddDoc('trips', {
            passengerName,
            passengerPhone,
            origin,
            destination,
            status: 'searching',
            estimatedPrice: finalPrice,
            price: finalPrice,
            distanceKm: estimation.distanceKm,
            durationMinutes: estimation.durationMin,
            serviceType,
            seats,
            paymentMethod,
            paymentStatus: paymentMethod === 'Efectivo' ? 'pending' : 'awaiting_payment',
            category: categoryName.toLowerCase(),
            createdAt: Date.now(),
            source: 'travis_ai_dispatch',
          });

          const serviceLabel =
            serviceType === 'ARC' ? 'Auto Rural Compartido (ARC)' : 'Movilidad Urbana (MU)';
          const seatLabel = serviceType === 'ARC' ? `\n• **Asientos Reservados:** ${seats}` : '';
          const confirmationText =
            `\n\n🚕 **TRASLADO DESPACHADO:**\n` +
            `• **Código de Viaje:** ${tripRef.id}\n` +
            `• **Servicio:** ${serviceLabel}${seatLabel}\n` +
            `• **Categoría:** ${categoryName}\n` +
            `• **Origen:** ${origin}\n` +
            `• **Destino:** ${destination}\n` +
            `• **Tarifa Total Estimada:** $${finalPrice.toLocaleString('es-AR')} ARS`;

          aiResponse = aiResponse.replace(dispatchRegex, () => confirmationText);
        } catch (dispatchErr) {
          console.error('[Travis Dispatch] Error creating trip from chat:', dispatchErr);
          aiResponse = aiResponse.replace(
            dispatchRegex,
            '\n*(Error interno al procesar el despacho del viaje)*'
          );
        }
      }
    }
  }

  const redirectRegex = /\[REDIRECT:\s*APP_MOVIL\s*\]/i;
  if (redirectRegex.test(aiResponse)) {
    aiResponse =
      aiResponse.replace(redirectRegex, '') +
      `\n\n📲 **Descargá la App:** https://travelapp.ar/descargas`;
  }

  const pdfRegex = /\[PDF_GENERATE:\s*([^\]|]+?)\s*\|\s*([^\]]+?)\]/i;
  const pdfMatch = aiResponse.match(pdfRegex);
  if (pdfMatch) {
    const tourName = pdfMatch[1].trim();
    const pdfText = `\n\n📄 **PROPUESTA SOLICITADA:** ${tourName}. Un asesor te enviará el itinerario completo por WhatsApp.`;
    aiResponse = aiResponse.replace(pdfRegex, () => pdfText);
  }

  const dataRegex = /\[DATA:\s*(\{.+?\})\s*\]/;
  const dataMatch = aiResponse.match(dataRegex);
  let parsedData: { name?: string; phone?: string; email?: string; handoff?: boolean } = {};

  if (dataMatch) {
    try {
      parsedData = JSON.parse(dataMatch[1]);
      aiResponse = aiResponse.replace(dataRegex, '');
    } catch {
      // ignore
    }
  }

  const unitRegex = /\[UNIT:\s*([^\]]+?)\]/i;
  const unitMatch = aiResponse.match(unitRegex);
  let finalUnit: string = detectedUnit;
  if (unitMatch) {
    const rawUnit = unitMatch[1].trim();
    if (
      [
        'TravelCab (Usuario)',
        'TravelCab (Conductor)',
        'TravelApp Experience',
        'TravelApp Rewards',
        'TravelApp Afiliados',
        'TravelApp',
      ].includes(rawUnit)
    ) {
      finalUnit = rawUnit;
    }
    aiResponse = aiResponse.replace(unitRegex, '').trim();
  }

  const hasLeadData = parsedData.name || parsedData.phone || parsedData.email;
  const executionHandoff = parsedData.handoff || needsHandoffDirect;

  if (hasLeadData || executionHandoff) {
    try {
      let leadId = null;
      const leadPayload = {
        customerName: parsedData.name || 'Prospecto Omnicanal',
        phone: parsedData.phone || '',
        email: parsedData.email || '',
        origin: 'WhatsApp',
        status: executionHandoff ? 'En Espera Operador' : 'Nuevos',
        customerStatus: 'Prospecto',
        customerLevel: 1,
        businessUnit: finalUnit,
        lastInteraction: Date.now(),
        conversationId: conversationId || '',
      };

      if (parsedData.phone) {
        const snap = await serverGetDocs('leads', {
          where: [['phone', '==', parsedData.phone]],
          limit: 1,
        });
        if (!snap.empty) {
          leadId = snap.docs[0].id;
          await serverUpdateDoc('leads', leadId, { ...leadPayload, updatedAt: Date.now() });
        }
      }

      if (!leadId) {
        const newDoc = await serverAddDoc('leads', {
          ...leadPayload,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        leadId = newDoc.id;
      }

      if (process.env.ZAPIER_WEBHOOK_NEW_LEAD) {
        fetch(process.env.ZAPIER_WEBHOOK_NEW_LEAD, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ leadId, ...leadPayload }),
        }).catch(() => {});
      }

      if (conversationId) {
        await serverUpdateDoc('conversations', conversationId, {
          ...(executionHandoff ? { status: 'pending', lastMessage: 'Handoff activado por IA' } : {}),
          'metadata.businessUnit': finalUnit,
          lastMessageAt: Date.now(),
        });
      }
    } catch (crmErr) {
      console.error('[Travis CRM Sync] Error syncing lead:', crmErr);
    }
  }

  const buttonsRegex = /\[BUTTONS:\s*([^\]]+?)\]/i;
  const buttonsMatch = aiResponse.match(buttonsRegex);
  let extractedButtons: { id: string; title: string }[] = [];

  if (buttonsMatch) {
    const rawButtons = buttonsMatch[1]
      .split('|')
      .map((s: string) => s.trim())
      .filter(Boolean);
    extractedButtons = rawButtons.slice(0, 3).map((title: string, idx: number) => ({
      id: `btn_${idx}_${Date.now()}`,
      title: title.slice(0, 20),
    }));
    aiResponse = aiResponse.replace(buttonsRegex, '').trim();
  }

  if (quoteMatch && extractedButtons.length === 0) {
    extractedButtons = [
      { id: 'btn_confirm_trip', title: '🚕 Pedir Traslado' },
      { id: 'btn_talk_operator', title: '👤 Operador Humano' },
    ];
  }

  return {
    response: aiResponse.trim(),
    buttons: extractedButtons.length > 0 ? extractedButtons : undefined,
    businessUnit: finalUnit,
    source: isMock ? 'mock_fallback' : 'gemini_2_5_flash',
    needsHandoff: executionHandoff,
  };
}
