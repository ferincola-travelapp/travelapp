import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { ImageResponse } from 'next/og';
import { requireAdmin } from '@/lib/api-auth';
import { getContentDraftById } from '@/lib/content-studio-store';
import { verifyCardSignature } from '@/lib/content-card-sign';
import {
  CardTemplateStyle,
  ContentCardData,
  TravisPose,
} from '@/types/content-studio';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ASSETS_DIR = path.join(process.cwd(), 'public', 'assets', 'content-studio');
const cachedAssets = new Map<string, string>();
let cachedFonts: { name: string; data: ArrayBuffer; weight: 600 | 700; style: 'normal' }[] | null =
  null;
let fontsAttempted = false;

function loadAssetBase64(relativePath: string): string {
  if (cachedAssets.has(`raw:${relativePath}`)) {
    return cachedAssets.get(`raw:${relativePath}`)!;
  }
  const fullPath = path.join(ASSETS_DIR, relativePath);
  if (!fs.existsSync(fullPath)) {
    return '';
  }
  const b64 = fs.readFileSync(fullPath).toString('base64');
  cachedAssets.set(`raw:${relativePath}`, b64);
  return b64;
}

function loadAssetDataUri(fileName: string): string {
  if (cachedAssets.has(fileName)) {
    return cachedAssets.get(fileName)!;
  }
  const fullPath = path.join(ASSETS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    return '';
  }
  const buf = fs.readFileSync(fullPath);
  const uri = `data:image/png;base64,${buf.toString('base64')}`;
  cachedAssets.set(fileName, uri);
  return uri;
}

async function getQuicksandFonts() {
  if (fontsAttempted) return cachedFonts || [];
  fontsAttempted = true;
  try {
    const cssRes = await fetch(
      'https://fonts.googleapis.com/css2?family=Quicksand:wght@600;700&display=swap',
      {
        headers: { 'User-Agent': 'curl/7.68.0' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!cssRes.ok) return [];
    const css = await cssRes.text();
    const matches = [...css.matchAll(/font-weight:\s*(600|700);[\s\S]*?src:\s*url\(([^)]+)\)/g)];
    const loaded: { name: string; data: ArrayBuffer; weight: 600 | 700; style: 'normal' }[] = [];
    for (const m of matches) {
      const weight = m[1] === '700' ? 700 : 600;
      const fontUrl = m[2].replace(/['"]/g, '').trim();
      const fRes = await fetch(fontUrl, { signal: AbortSignal.timeout(3500) });
      if (fRes.ok) {
        loaded.push({
          name: 'Quicksand',
          data: await fRes.arrayBuffer(),
          weight,
          style: 'normal',
        });
      }
    }
    if (loaded.length > 0) {
      cachedFonts = loaded;
      return loaded;
    }
  } catch (err) {
    console.warn('[CardRenderer] Could not load Quicksand font, using default font:', err);
  }
  return [];
}

async function fetchPhotoDataUri(photoUrl: string): Promise<string> {
  if (!photoUrl) return '';
  if (photoUrl.startsWith('data:image/')) return photoUrl;
  try {
    const res = await fetch(photoUrl, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return '';
    const mimeType = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const arrayBuf = await res.arrayBuffer();
    return `data:${mimeType};base64,${Buffer.from(arrayBuf).toString('base64')}`;
  } catch (err) {
    console.warn('[CardRenderer] Photo fetch failed:', photoUrl, err);
    return '';
  }
}

function resolveTravisFile(pose: TravisPose): string {
  switch (pose) {
    case 'presenting_right':
      return 'travis_presenting_right.png';
    case 'pointing_right':
      return 'travis_pointing_right.png';
    case 'phone':
      return 'travis_phone.png';
    case 'presenting_left':
    default:
      return 'travis_presenting_left.png';
  }
}

interface RenderParams {
  cardData: ContentCardData;
  templateStyle: CardTemplateStyle;
  travisPose: TravisPose;
  brand: 'TravelApp' | 'TravelCab';
  format: 'feed' | 'story' | 'blog_cover';
}

type CardEngine = 'nano_banana_3' | 'fast_template';

function resolveRefFile(
  templateStyle: CardTemplateStyle,
  format: 'feed' | 'story',
  cardData: ContentCardData
): string {
  if (templateStyle === 'curve_left') return 'refs/ref_curve_left.jpg';
  if (templateStyle === 'hero_top') return 'refs/ref_hero_top.jpg';
  if (format === 'feed') return 'refs/ref_classic_right_feed.jpg';
  if (/caribe|playa|margarita|cancun|punta|brasil|buzios|rio/i.test(`${cardData.headline} ${cardData.scenePrompt || ''}`)) {
    return 'refs/ref_tropical.jpg';
  }
  return 'refs/ref_classic_right_story.jpg';
}

async function fetchCustomPhotoBase64(
  photoUrl: string
): Promise<{ base64: string; mimeType: string } | null> {
  if (!photoUrl) return null;
  try {
    if (photoUrl.startsWith('data:image/')) {
      const match = photoUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        return { mimeType: match[1], base64: match[2] };
      }
      return null;
    }
    const res = await fetch(photoUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const mimeType = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const rawBuf = Buffer.from(await res.arrayBuffer());
    return { base64: rawBuf.toString('base64'), mimeType };
  } catch (err) {
    console.warn('[NanoBanana3] Custom photo fetch failed:', err);
    return null;
  }
}

async function callNanoBananaModel(
  modelId: string,
  geminiKey: string,
  parts: any[],
  aspectRatio: '4:5' | '9:16' | '16:9'
): Promise<{ ok: boolean; status: number; buffer?: Buffer; mimeType?: string; errorText?: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${geminiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(50000),
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio },
      },
    }),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    return { ok: false, status: res.status, errorText };
  }

  const data = await res.json();
  const resParts = data?.candidates?.[0]?.content?.parts || [];
  const imgPart = resParts.find((p: any) => p?.inlineData?.data);
  if (!imgPart?.inlineData?.data) {
    return {
      ok: false,
      status: 502,
      errorText: `El modelo ${modelId} no devolvió ninguna imagen en la respuesta.`,
    };
  }

  const buffer = Buffer.from(imgPart.inlineData.data, 'base64');
  const mimeType = imgPart.inlineData.mimeType || 'image/jpeg';
  return { ok: true, status: 200, buffer, mimeType };
}

async function renderWithNanoBanana3(
  params: RenderParams
): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const geminiKey = (process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || '').trim();
  if (!geminiKey || geminiKey.includes('TU_')) {
    throw new Error('GEMINI_API_KEY no está configurada para ejecutar Nano Banana 3.');
  }

  const { cardData, templateStyle, travisPose, brand, format } = params;
  const domainText =
    cardData.footerDomain?.trim() || (brand === 'TravelCab' ? 'travelcab.ar' : 'travelapp.ar');

  const parts: any[] = [];
  let aspectRatio: '4:5' | '9:16' | '16:9' = '9:16';

  if (format === 'blog_cover') {
    aspectRatio = '16:9';
    const sceneDesc =
      cardData.scenePrompt?.trim() ||
      `${cardData.headline}${cardData.subheadline ? ` — ${cardData.subheadline}` : ''}`;
    const prompt = `Fotografía editorial panorámica 16:9 de altísima calidad profesional para portada de blog turístico argentino.
Escena principal: ${sceneDesc}.
Estilo: luz natural dorada cinematográfica, colores vibrantes pero reales, composición limpia digna de revista de viajes.
REGLA ESTRICTA: SIN ningún texto, sin logos, sin marcas de agua, sin marcos ni personajes 3D.`;
    parts.push({ text: prompt });
  } else {
    aspectRatio = format === 'feed' ? '4:5' : '9:16';
    const refRel = resolveRefFile(templateStyle, format, cardData);
    const refBase64 = loadAssetBase64(refRel);
    const logoBase64 = loadAssetBase64(
      brand === 'TravelCab' ? 'logo_travelcab.png' : 'logo_travelapp.png'
    );
    const effectivePose: TravisPose =
      templateStyle === 'curve_left' && travisPose === 'presenting_left'
        ? 'pointing_right'
        : templateStyle === 'hero_top' && travisPose === 'presenting_left'
          ? 'presenting_right'
          : travisPose;
    const travisBase64 = loadAssetBase64(resolveTravisFile(effectivePose));

    if (refBase64) parts.push({ inlineData: { mimeType: 'image/jpeg', data: refBase64 } });
    if (logoBase64) parts.push({ inlineData: { mimeType: 'image/png', data: logoBase64 } });
    if (travisBase64) parts.push({ inlineData: { mimeType: 'image/png', data: travisBase64 } });

    let customPhotoAttached = false;
    if (cardData.useCustomPhoto && cardData.photoUrl) {
      const customImg = await fetchCustomPhotoBase64(cardData.photoUrl);
      if (customImg) {
        parts.push({ inlineData: { mimeType: customImg.mimeType, data: customImg.base64 } });
        customPhotoAttached = true;
      }
    }

    const sceneInstruction = customPhotoAttached
      ? 'Usa EXACTAMENTE la fotografía de la IMAGEN 4 como paisaje principal de la mitad superior de la placa (sin inventar otro lugar).'
      : `Cambia la fotografía superior por una foto fotorrealista espectacular, luminosa y de alta calidad acorde al tema: "${
          cardData.scenePrompt?.trim() || `${cardData.headline} ${cardData.subheadline || ''}`.trim()
        }".`;

    const isInstitutional = templateStyle === 'ephemeris' || !cardData.showPriceBox;
    const patriaNote =
      cardData.accentTheme === 'patria'
        ? 'Incluye un detalle sobrio y elegante con los colores celeste y blanco de la bandera argentina (como una cinta o franja sutil institucional arriba).'
        : cardData.accentTheme === 'festive'
          ? 'Usa acentos cálidos festivos y alegres respetando la identidad visual de la marca.'
          : '';

    const amenitiesList = (cardData.amenities || []).filter(Boolean).slice(0, 5);
    const bodyTextSpec = isInstitutional
      ? `DISEÑO INSTITUCIONAL / EFEMÉRIDE / INFORMATIVO (NO incluir caja de precios ni tarifas en pesos/dólares):
- Pastilla superior naranja (o azul marino en fechas patrias): "${cardData.topBadge || 'FECHA ESPECIAL'}"
- Titular principal grande en azul marino (#0A2240): "${cardData.headline}"
${cardData.subheadline ? `- Subtítulo breve: "${cardData.subheadline}"` : ''}
- Recuadro editorial blanco limpio con borde lateral de acento mostrando el mensaje exacto: "${
          cardData.ephemerisQuote ||
          'Celebramos nuestra historia recorriendo cada camino junto a vos.'
        }"
${amenitiesList.length > 0 ? `- Píldoras informativas breves: ${amenitiesList.map((a) => `"${a}"`).join(', ')}` : ''}
${cardData.ctaText ? `- Botón cápsula naranja: "${cardData.ctaText}"` : ''}
- Pie centrado abajo: "${domainText}"${
          cardData.legalDisclaimer ? ` y debajo en letra pequeña "${cardData.legalDisclaimer}"` : ''
        }`
      : `DISEÑO COMERCIAL OFICIAL (respetando exactamente los bloques de la referencia):
- Pastilla naranja superior: "${cardData.topBadge}"
- Titular principal grande en azul marino (#0A2240): "${cardData.headline}"
${cardData.subheadline ? `- Subtítulo / salidas: "${cardData.subheadline}"` : ''}
${amenitiesList.length > 0 ? `- Píldoras blancas redondeadas con pequeños íconos acordes: ${amenitiesList.map((a) => `"${a}"`).join(', ')}` : ''}
- Caja destacada azul marino (#0A2240) con precio exacto: "${cardData.priceMain}"${
          cardData.priceLabel ? ` y etiqueta "${cardData.priceLabel}"` : ''
        }
${cardData.installmentsText ? `- Texto de cuotas en naranja destacado: "${cardData.installmentsText}"` : ''}
${cardData.secondaryPriceNote ? `- Nota secundaria debajo: "${cardData.secondaryPriceNote}"` : ''}
- Botón cápsula naranja: "${cardData.ctaText || 'Consultá financiación y cuotas →'}"
- Pie centrado abajo: "${domainText}"${
          cardData.legalDisclaimer ? ` y debajo en letra pequeña "${cardData.legalDisclaimer}"` : ''
        }`;

    const travisPlacement =
      templateStyle === 'curve_left' || templateStyle === 'hero_top'
        ? 'a la izquierda abajo presentando hacia el texto de la derecha'
        : 'a la derecha abajo presentando hacia el contenido de la izquierda';

    const prompt = `Usa la IMAGEN 1 como referencia exacta de estilo gráfico, estructura de flyer moderno, tarjeta inferior blanco cálido (#F7F7F4) con bordes redondeados, tipografía sans-serif geométrica limpia y paleta oficial (#0A2240 azul marino y #F3701E naranja).
Usa el logo EXACTO de la IMAGEN 2 dentro de la pastilla blanca redondeada arriba a la izquierda (sin deformar ni reescribir el logo).
Usa al personaje 3D Travis EXACTO de la IMAGEN 3 parado ${travisPlacement}, integrado de forma natural con sombra suave entre la foto superior y la tarjeta inferior, sin tapar los textos.
${sceneInstruction}
${patriaNote}
Relación de aspecto final: ${aspectRatio}.

Reemplaza TODOS los textos de la referencia por estos textos EXACTOS, respetando cifras, símbolos y ortografía en español argentino impecable (sin letras inventadas ni errores):
${bodyTextSpec}`;

    parts.push({ text: prompt });
  }

  let attempt = await callNanoBananaModel('gemini-nano-banana-3', geminiKey, parts, aspectRatio);
  let modelUsed = 'gemini-nano-banana-3';

  if (!attempt.ok && [429, 500, 503].includes(attempt.status)) {
    console.warn(`[NanoBanana3] Primary failed (${attempt.status}), falling back to gemini-3.1-flash-image`);
    attempt = await callNanoBananaModel('gemini-3.1-flash-image', geminiKey, parts, aspectRatio);
    modelUsed = 'gemini-3.1-flash-image';
  }

  if (!attempt.ok || !attempt.buffer) {
    throw new Error(
      `Nano Banana 3 (${attempt.status}): ${(attempt.errorText || 'Error generando imagen').slice(0, 260)}`
    );
  }

  return {
    buffer: attempt.buffer,
    mimeType: attempt.mimeType || 'image/jpeg',
    modelUsed,
  };
}

function buildLogoBadge(logoUri: string, brand: 'TravelApp' | 'TravelCab', isStory: boolean) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 999,
        padding: isStory ? '16px 32px' : '13px 26px',
        boxShadow: '0 10px 28px rgba(10, 34, 64, 0.22)',
      }}
    >
      {logoUri ? (
        <img
          src={logoUri}
          alt={brand}
          width={isStory ? 235 : 200}
          height={isStory ? 56 : 48}
          style={{ objectFit: 'contain' }}
        />
      ) : (
        <span style={{ fontSize: 30, fontWeight: 700, color: '#0A2240' }}>{brand}</span>
      )}
    </div>
  );
}

function buildAmenitiesRow(amenities: string[], isStory: boolean, creamVariant = false) {
  const items = (amenities || []).filter(Boolean).slice(0, 5);
  if (items.length === 0) return null;
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: isStory ? 10 : 8,
        marginTop: isStory ? 18 : 12,
      }}
    >
      {items.map((item, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: creamVariant ? '#FFFFFF' : '#FFFFFF',
            border: '1.5px solid #E2E8F0',
            borderRadius: 999,
            padding: isStory ? '9px 18px' : '7px 14px',
            fontSize: isStory ? 21 : 18,
            fontWeight: 600,
            color: '#1E293B',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
          }}
        >
          {item}
        </div>
      ))}
    </div>
  );
}

async function renderFastCard(params: RenderParams): Promise<{ buffer: Buffer; mimeType: string }> {
  const { cardData, templateStyle, travisPose, brand, format } = params;
  if (format === 'blog_cover') {
    const uri = await fetchPhotoDataUri(cardData.photoUrl);
    const coverImgResp = new ImageResponse(
      (
        <div
          style={{
            display: 'flex',
            width: '100%',
            height: '100%',
            backgroundColor: '#0A2240',
            position: 'relative',
          }}
        >
          {uri ? (
            <img
              src={uri}
              alt="Portada"
              width={1280}
              height={720}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}
        </div>
      ),
      { width: 1280, height: 720 }
    );
    return { buffer: Buffer.from(await coverImgResp.arrayBuffer()), mimeType: 'image/png' };
  }
  const isStory = format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  const [fonts, photoUri] = await Promise.all([
    getQuicksandFonts(),
    fetchPhotoDataUri(cardData.photoUrl),
  ]);

  const logoUri = loadAssetDataUri(
    brand === 'TravelCab' ? 'logo_travelcab.png' : 'logo_travelapp.png'
  );

  // Choose default pose aligned with template side if needed
  const effectivePose: TravisPose =
    templateStyle === 'curve_left' && travisPose === 'presenting_left'
      ? 'pointing_right'
      : templateStyle === 'hero_top' && travisPose === 'presenting_left'
        ? 'presenting_right'
        : travisPose;
  const travisUri = loadAssetDataUri(resolveTravisFile(effectivePose));

  const domainText =
    cardData.footerDomain?.trim() || (brand === 'TravelCab' ? 'travelcab.ar' : 'travelapp.ar');
  const brandNavy = '#0A2240';
  const brandOrange = '#F3701E';
  const brandOrangeLight = '#FF8A1E';
  const cardBg = '#F7F7F4';

  let jsx: React.ReactElement;

  if (templateStyle === 'ephemeris') {
    const isPatria = cardData.accentTheme === 'patria';
    const isFestive = cardData.accentTheme === 'festive';
    const topStrip = isPatria ? ['#74ACDF', '#FFFFFF', '#74ACDF'] : [brandNavy, brandOrange, brandNavy];
    const badgeBg = isPatria ? '#0A2240' : isFestive ? '#D97706' : brandOrange;
    const badgeBorder = isPatria ? '#74ACDF' : 'transparent';

    jsx = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          position: 'relative',
          backgroundColor: brandNavy,
          fontFamily: 'Quicksand, sans-serif',
        }}
      >
        {/* Top photo background */}
        <div
          style={{
            display: 'flex',
            position: 'relative',
            width: '100%',
            height: isStory ? 960 : 620,
            overflow: 'hidden',
            backgroundColor: '#12325B',
          }}
        >
          {photoUri ? (
            <img
              src={photoUri}
              alt="Fondo"
              width={width}
              height={isStory ? 960 : 620}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}
          {/* Subtle gradient overlay */}
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background:
                'linear-gradient(180deg, rgba(10,34,64,0.45) 0%, rgba(10,34,64,0.12) 55%, rgba(10,34,64,0.55) 100%)',
            }}
          />
          {/* Top accent ribbon */}
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 16,
            }}
          >
            <div style={{ display: 'flex', flex: 1, backgroundColor: topStrip[0] }} />
            <div style={{ display: 'flex', flex: 1, backgroundColor: topStrip[1] }} />
            <div style={{ display: 'flex', flex: 1, backgroundColor: topStrip[2] }} />
          </div>
          {/* Logo badge */}
          <div style={{ display: 'flex', position: 'absolute', top: 48, left: 48 }}>
            {buildLogoBadge(logoUri, brand, isStory)}
          </div>
        </div>

        {/* Lower Institutional Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            backgroundColor: cardBg,
            marginTop: -64,
            borderTopLeftRadius: 56,
            borderTopRightRadius: 56,
            paddingTop: isStory ? 64 : 44,
            paddingLeft: 52,
            paddingRight: 52,
            paddingBottom: 38,
            position: 'relative',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '67%',
            }}
          >
            {/* Commemorative badge */}
            <div
              style={{
                display: 'flex',
                alignSelf: 'flex-start',
                backgroundColor: badgeBg,
                border: `2px solid ${badgeBorder}`,
                borderRadius: 999,
                padding: isStory ? '12px 26px' : '10px 22px',
                color: '#FFFFFF',
                fontSize: isStory ? 24 : 20,
                fontWeight: 700,
                letterSpacing: 1,
              }}
            >
              {(cardData.topBadge || 'FECHA ESPECIAL').toUpperCase()}
            </div>

            <div
              style={{
                display: 'flex',
                marginTop: isStory ? 26 : 18,
                fontSize: isStory ? 64 : 50,
                fontWeight: 700,
                lineHeight: 1.08,
                color: brandNavy,
              }}
            >
              {cardData.headline || 'DÍA DE LA INDEPENDENCIA'}
            </div>

            {cardData.subheadline ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 14,
                  fontSize: isStory ? 28 : 22,
                  fontWeight: 700,
                  color: isPatria ? '#2563EB' : brandOrange,
                }}
              >
                {cardData.subheadline}
              </div>
            ) : null}

            {/* Quote box */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                marginTop: isStory ? 28 : 20,
                backgroundColor: '#FFFFFF',
                borderLeft: `8px solid ${isPatria ? '#74ACDF' : brandOrange}`,
                borderRadius: 20,
                padding: isStory ? '28px 30px' : '22px 24px',
                boxShadow: '0 8px 24px rgba(10, 34, 64, 0.06)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  fontSize: isStory ? 28 : 22,
                  lineHeight: 1.42,
                  fontWeight: 600,
                  color: '#1E293B',
                }}
              >
                {cardData.ephemerisQuote ||
                  'Celebramos nuestra historia recorriendo cada camino de nuestra tierra junto a vos.'}
              </div>
            </div>

            {cardData.ctaText ? (
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  marginTop: isStory ? 34 : 24,
                  backgroundColor: brandOrange,
                  borderRadius: 999,
                  padding: isStory ? '18px 34px' : '14px 28px',
                  color: '#FFFFFF',
                  fontSize: isStory ? 26 : 22,
                  fontWeight: 700,
                }}
              >
                {cardData.ctaText}
              </div>
            ) : null}
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              marginTop: 18,
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: brandNavy }}>
              {domainText}
            </div>
            {cardData.legalDisclaimer ? (
              <div style={{ display: 'flex', fontSize: 15, color: '#64748B', marginTop: 4 }}>
                {cardData.legalDisclaimer}
              </div>
            ) : null}
          </div>
        </div>

        {/* Travis on right */}
        {travisUri ? (
          <img
            src={travisUri}
            alt="Travis"
            width={isStory ? 440 : 350}
            height={isStory ? 760 : 600}
            style={{
              position: 'absolute',
              right: -12,
              bottom: 62,
              objectFit: 'contain',
            }}
          />
        ) : null}
      </div>
    );
  } else if (templateStyle === 'hero_top') {
    // Style: Villa Carlos Paz — Hero photo with deep navy top gradient, white headline & orange pill at top; Travis left bottom; cream subheadline pill + dark price box on right
    const photoHeight = isStory ? 980 : 660;
    jsx = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          position: 'relative',
          backgroundColor: cardBg,
          fontFamily: 'Quicksand, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            width: '100%',
            height: photoHeight,
            overflow: 'hidden',
            backgroundColor: brandNavy,
          }}
        >
          {photoUri ? (
            <img
              src={photoUri}
              alt="Destino"
              width={width}
              height={photoHeight}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          ) : null}
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: isStory ? 420 : 340,
              background:
                'linear-gradient(180deg, rgba(10,34,64,0.95) 0%, rgba(10,34,64,0.72) 58%, rgba(10,34,64,0) 100%)',
            }}
          />
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              paddingTop: 44,
              paddingLeft: 48,
              paddingRight: 48,
            }}
          >
            <div style={{ display: 'flex', alignSelf: 'flex-start' }}>
              {buildLogoBadge(logoUri, brand, isStory)}
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: isStory ? 34 : 22,
                fontSize: isStory ? 76 : 64,
                fontWeight: 700,
                lineHeight: 1.02,
                color: '#FFFFFF',
                letterSpacing: -0.5,
              }}
            >
              {(cardData.headline || 'DESTINO DESTACADO').toUpperCase()}
            </div>
            {cardData.topBadge ? (
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  marginTop: 18,
                  backgroundColor: brandOrange,
                  borderRadius: 999,
                  padding: isStory ? '11px 26px' : '9px 22px',
                  color: '#FFFFFF',
                  fontSize: isStory ? 24 : 20,
                  fontWeight: 700,
                }}
              >
                {cardData.topBadge.toUpperCase()}
              </div>
            ) : null}
          </div>
        </div>

        {/* Lower Card with content on right */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            backgroundColor: cardBg,
            marginTop: -64,
            borderTopLeftRadius: 56,
            borderTopRightRadius: 56,
            paddingTop: isStory ? 56 : 36,
            paddingLeft: 44,
            paddingRight: 44,
            paddingBottom: 34,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignSelf: 'flex-end',
              width: '65%',
            }}
          >
            {cardData.subheadline ? (
              <div
                style={{
                  display: 'flex',
                  backgroundColor: '#F5E6D6',
                  borderRadius: 24,
                  padding: isStory ? '14px 22px' : '11px 18px',
                  fontSize: isStory ? 23 : 19,
                  fontWeight: 700,
                  color: '#1E293B',
                  lineHeight: 1.3,
                }}
              >
                {cardData.subheadline}
              </div>
            ) : null}

            {buildAmenitiesRow(cardData.amenities, isStory, true)}

            {cardData.showPriceBox ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginTop: isStory ? 24 : 16,
                  backgroundColor: brandNavy,
                  borderRadius: 26,
                  padding: isStory ? '22px 26px' : '16px 22px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      fontSize: isStory ? 56 : 46,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      lineHeight: 1.05,
                    }}
                  >
                    {cardData.priceMain}
                  </div>
                  {cardData.priceLabel ? (
                    <div
                      style={{
                        display: 'flex',
                        fontSize: isStory ? 21 : 17,
                        fontWeight: 600,
                        color: '#E2E8F0',
                      }}
                    >
                      {cardData.priceLabel}
                    </div>
                  ) : null}
                </div>
                {cardData.installmentsText ? (
                  <div
                    style={{
                      display: 'flex',
                      marginTop: 8,
                      fontSize: isStory ? 22 : 18,
                      fontWeight: 700,
                      color: brandOrangeLight,
                      lineHeight: 1.25,
                    }}
                  >
                    {cardData.installmentsText}
                  </div>
                ) : null}
              </div>
            ) : null}

            {cardData.secondaryPriceNote ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 12,
                  fontSize: isStory ? 20 : 17,
                  fontWeight: 600,
                  color: '#334155',
                }}
              >
                {cardData.secondaryPriceNote}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                alignSelf: 'flex-start',
                marginTop: isStory ? 26 : 16,
                backgroundColor: brandOrange,
                borderRadius: 999,
                padding: isStory ? '16px 32px' : '13px 26px',
                color: '#FFFFFF',
                fontSize: isStory ? 25 : 21,
                fontWeight: 700,
              }}
            >
              {cardData.ctaText || 'Consultá financiación y cuotas →'}
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              marginTop: 10,
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: brandNavy }}>
              {domainText}
            </div>
            {cardData.legalDisclaimer ? (
              <div style={{ display: 'flex', fontSize: 15, color: '#64748B', marginTop: 4 }}>
                {cardData.legalDisclaimer}
              </div>
            ) : null}
          </div>
        </div>

        {/* Travis on bottom-left */}
        {travisUri ? (
          <img
            src={travisUri}
            alt="Travis"
            width={isStory ? 440 : 350}
            height={isStory ? 760 : 600}
            style={{
              position: 'absolute',
              left: -14,
              bottom: 66,
              objectFit: 'contain',
            }}
          />
        ) : null}
      </div>
    );
  } else if (templateStyle === 'curve_left') {
    // Style: Mar del Plata — Photo top, warm card with asymmetric top curve, Travis on left pointing right, combined navy+orange price box on right
    const photoHeight = isStory ? 960 : 620;
    jsx = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          position: 'relative',
          backgroundColor: cardBg,
          fontFamily: 'Quicksand, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            position: 'relative',
            width: '100%',
            height: photoHeight,
            overflow: 'hidden',
            backgroundColor: brandNavy,
          }}
        >
          {photoUri ? (
            <img
              src={photoUri}
              alt="Destino"
              width={width}
              height={photoHeight}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}
          <div style={{ display: 'flex', position: 'absolute', top: 44, left: 48 }}>
            {buildLogoBadge(logoUri, brand, isStory)}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            backgroundColor: cardBg,
            marginTop: -88,
            borderTopRightRadius: 110,
            borderTopLeftRadius: 28,
            paddingTop: isStory ? 54 : 36,
            paddingLeft: 44,
            paddingRight: 44,
            paddingBottom: 32,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignSelf: 'flex-end',
              width: '65%',
            }}
          >
            {cardData.topBadge ? (
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  backgroundColor: brandOrange,
                  borderRadius: 999,
                  padding: isStory ? '10px 24px' : '8px 18px',
                  color: '#FFFFFF',
                  fontSize: isStory ? 22 : 18,
                  fontWeight: 700,
                }}
              >
                {cardData.topBadge.toUpperCase()}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                marginTop: 14,
                fontSize: isStory ? 62 : 48,
                fontWeight: 700,
                lineHeight: 1.05,
                color: brandNavy,
              }}
            >
              {(cardData.headline || 'DESTINO').toUpperCase()}
            </div>

            {cardData.subheadline ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 10,
                  fontSize: isStory ? 23 : 19,
                  fontWeight: 600,
                  color: '#334155',
                  lineHeight: 1.3,
                  paddingBottom: 12,
                  borderBottom: `2px solid ${brandOrange}`,
                }}
              >
                {cardData.subheadline}
              </div>
            ) : null}

            {buildAmenitiesRow(cardData.amenities, isStory)}

            {cardData.showPriceBox ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginTop: isStory ? 22 : 14,
                  borderRadius: 24,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: brandNavy,
                    padding: isStory ? '20px 24px' : '15px 20px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                    <div
                      style={{
                        display: 'flex',
                        fontSize: isStory ? 56 : 46,
                        fontWeight: 700,
                        color: '#FFFFFF',
                        lineHeight: 1.05,
                      }}
                    >
                      {cardData.priceMain}
                    </div>
                    {cardData.priceLabel ? (
                      <div
                        style={{
                          display: 'flex',
                          fontSize: isStory ? 21 : 17,
                          fontWeight: 600,
                          color: '#CBD5E1',
                        }}
                      >
                        {cardData.priceLabel}
                      </div>
                    ) : null}
                  </div>
                  {cardData.secondaryPriceNote ? (
                    <div
                      style={{
                        display: 'flex',
                        marginTop: 6,
                        fontSize: isStory ? 20 : 16,
                        fontWeight: 600,
                        color: '#E2E8F0',
                      }}
                    >
                      {cardData.secondaryPriceNote}
                    </div>
                  ) : null}
                </div>

                {cardData.installmentsText ? (
                  <div
                    style={{
                      display: 'flex',
                      backgroundColor: brandOrange,
                      padding: isStory ? '14px 24px' : '11px 20px',
                      fontSize: isStory ? 22 : 18,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      lineHeight: 1.25,
                    }}
                  >
                    {cardData.installmentsText}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                alignSelf: 'flex-start',
                marginTop: isStory ? 24 : 16,
                backgroundColor: brandOrange,
                borderRadius: 999,
                padding: isStory ? '16px 32px' : '13px 26px',
                color: '#FFFFFF',
                fontSize: isStory ? 25 : 21,
                fontWeight: 700,
              }}
            >
              {cardData.ctaText || 'Consultá financiación y cuotas →'}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              marginTop: 8,
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: brandNavy }}>
              {domainText}
            </div>
            {cardData.legalDisclaimer ? (
              <div style={{ display: 'flex', fontSize: 15, color: '#64748B', marginTop: 4 }}>
                {cardData.legalDisclaimer}
              </div>
            ) : null}
          </div>
        </div>

        {/* Travis on bottom-left pointing right */}
        {travisUri ? (
          <img
            src={travisUri}
            alt="Travis"
            width={isStory ? 390 : 320}
            height={isStory ? 760 : 590}
            style={{
              position: 'absolute',
              left: 0,
              bottom: 62,
              objectFit: 'contain',
            }}
          />
        ) : null}
      </div>
    );
  } else {
    // classic_right (Estilo San Rafael & Isla Margarita): Photo top, floating card bottom with content left & Travis right
    const photoHeight = isStory ? 950 : 610;
    jsx = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          position: 'relative',
          backgroundColor: cardBg,
          fontFamily: 'Quicksand, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            position: 'relative',
            width: '100%',
            height: photoHeight,
            overflow: 'hidden',
            backgroundColor: brandNavy,
          }}
        >
          {photoUri ? (
            <img
              src={photoUri}
              alt="Destino"
              width={width}
              height={photoHeight}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}
          <div style={{ display: 'flex', position: 'absolute', top: 44, left: 48 }}>
            {buildLogoBadge(logoUri, brand, isStory)}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            backgroundColor: cardBg,
            marginTop: -64,
            borderTopLeftRadius: 56,
            borderTopRightRadius: 56,
            paddingTop: isStory ? 54 : 36,
            paddingLeft: 48,
            paddingRight: 48,
            paddingBottom: 32,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '67%',
            }}
          >
            {cardData.topBadge ? (
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  backgroundColor: brandOrange,
                  borderRadius: 999,
                  padding: isStory ? '11px 26px' : '9px 20px',
                  color: '#FFFFFF',
                  fontSize: isStory ? 23 : 19,
                  fontWeight: 700,
                }}
              >
                {cardData.topBadge.toUpperCase()}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                marginTop: 16,
                fontSize: isStory ? 66 : 52,
                fontWeight: 700,
                lineHeight: 1.04,
                color: brandNavy,
              }}
            >
              {(cardData.headline || 'DESTINO').toUpperCase()}
            </div>

            {cardData.subheadline ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 12,
                  fontSize: isStory ? 25 : 20,
                  fontWeight: 600,
                  color: '#1E293B',
                  lineHeight: 1.3,
                }}
              >
                {cardData.subheadline}
              </div>
            ) : null}

            {buildAmenitiesRow(cardData.amenities, isStory)}

            {cardData.showPriceBox ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginTop: isStory ? 24 : 16,
                  backgroundColor: brandNavy,
                  borderRadius: 24,
                  padding: isStory ? '22px 26px' : '16px 22px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      fontSize: isStory ? 56 : 46,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      lineHeight: 1.05,
                    }}
                  >
                    {cardData.priceMain}
                  </div>
                  {cardData.priceLabel ? (
                    <div
                      style={{
                        display: 'flex',
                        fontSize: isStory ? 21 : 17,
                        fontWeight: 600,
                        color: '#E2E8F0',
                      }}
                    >
                      {cardData.priceLabel}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {cardData.installmentsText ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 14,
                  fontSize: isStory ? 22 : 18,
                  fontWeight: 700,
                  color: brandOrange,
                  lineHeight: 1.25,
                }}
              >
                {cardData.installmentsText}
              </div>
            ) : null}

            {cardData.secondaryPriceNote ? (
              <div
                style={{
                  display: 'flex',
                  marginTop: 8,
                  fontSize: isStory ? 19 : 16,
                  fontWeight: 600,
                  color: '#475569',
                }}
              >
                {cardData.secondaryPriceNote}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                alignSelf: 'flex-start',
                marginTop: isStory ? 28 : 18,
                backgroundColor: brandOrange,
                borderRadius: 999,
                padding: isStory ? '17px 34px' : '13px 28px',
                color: '#FFFFFF',
                fontSize: isStory ? 25 : 21,
                fontWeight: 700,
              }}
            >
              {cardData.ctaText || 'Consultá financiación y cuotas →'}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              marginTop: 10,
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: brandNavy }}>
              {domainText}
            </div>
            {cardData.legalDisclaimer ? (
              <div style={{ display: 'flex', fontSize: 15, color: '#64748B', marginTop: 4 }}>
                {cardData.legalDisclaimer}
              </div>
            ) : null}
          </div>
        </div>

        {/* Travis on right */}
        {travisUri ? (
          <img
            src={travisUri}
            alt="Travis"
            width={isStory ? 440 : 350}
            height={isStory ? 760 : 600}
            style={{
              position: 'absolute',
              right: -14,
              bottom: 60,
              objectFit: 'contain',
            }}
          />
        ) : null}
      </div>
    );
  }

  const imageResp = new ImageResponse(jsx, {
    width,
    height,
    ...(fonts.length > 0 ? { fonts } : {}),
  });

  const pngBuffer = Buffer.from(await imageResp.arrayBuffer());
  return { buffer: pngBuffer, mimeType: 'image/png' };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const draftId = searchParams.get('draftId') || '';
    const rawFormat = searchParams.get('format');
    const format: 'feed' | 'story' | 'blog_cover' =
      rawFormat === 'story' ? 'story' : rawFormat === 'blog_cover' ? 'blog_cover' : 'feed';
    const brand = searchParams.get('brand') === 'TravelCab' ? 'TravelCab' : 'TravelApp';
    const engine: CardEngine =
      searchParams.get('engine') === 'fast_template' ? 'fast_template' : 'nano_banana_3';
    const sig = searchParams.get('sig') || '';

    const sigValid =
      draftId && format !== 'blog_cover' && verifyCardSignature(draftId, format, brand, sig);
    if (!sigValid) {
      const authRes = await requireAdmin(req);
      if (authRes.error) return authRes.error;
    }

    if (!draftId) {
      return NextResponse.json({ error: 'draftId is required' }, { status: 400 });
    }

    const draft = await getContentDraftById(draftId);
    if (!draft) {
      return NextResponse.json({ error: 'Draft not found' }, { status: 404 });
    }

    let outBuffer: Buffer;
    let outMime = 'image/jpeg';
    let modelUsed = 'fast_template';
    if (engine === 'nano_banana_3') {
      const nb = await renderWithNanoBanana3({
        cardData: draft.cardData,
        templateStyle: draft.templateStyle,
        travisPose: draft.travisPose,
        brand,
        format,
      });
      outBuffer = nb.buffer;
      outMime = nb.mimeType;
      modelUsed = nb.modelUsed;
    } else {
      const fast = await renderFastCard({
        cardData: draft.cardData,
        templateStyle: draft.templateStyle,
        travisPose: draft.travisPose,
        brand,
        format,
      });
      outBuffer = fast.buffer;
      outMime = fast.mimeType;
    }

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        'Content-Type': outMime,
        'X-Card-Engine': modelUsed,
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (err: any) {
    console.error('[CardRenderer GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error renderizando placa' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json();
    const cardData = body.cardData as ContentCardData;
    const templateStyle = (body.templateStyle as CardTemplateStyle) || 'classic_right';
    const travisPose = (body.travisPose as TravisPose) || 'presenting_left';
    const brand = body.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp';
    const format: 'feed' | 'story' | 'blog_cover' =
      body.format === 'story' ? 'story' : body.format === 'blog_cover' ? 'blog_cover' : 'feed';
    const engine: CardEngine =
      body.engine === 'fast_template' ? 'fast_template' : 'nano_banana_3';

    if (!cardData) {
      return NextResponse.json({ error: 'cardData is required' }, { status: 400 });
    }

    let outBuffer: Buffer;
    let outMime = 'image/jpeg';
    let modelUsed = 'fast_template';
    if (engine === 'nano_banana_3') {
      const nb = await renderWithNanoBanana3({
        cardData,
        templateStyle,
        travisPose,
        brand,
        format,
      });
      outBuffer = nb.buffer;
      outMime = nb.mimeType;
      modelUsed = nb.modelUsed;
    } else {
      const fast = await renderFastCard({
        cardData,
        templateStyle,
        travisPose,
        brand,
        format,
      });
      outBuffer = fast.buffer;
      outMime = fast.mimeType;
    }

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        'Content-Type': outMime,
        'X-Card-Engine': modelUsed,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[CardRenderer POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error renderizando placa' },
      { status: 500 }
    );
  }
}
