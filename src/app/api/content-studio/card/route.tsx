import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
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

async function fetchPhotoDataUri(photoUrl: string, targetW: number, targetH: number): Promise<string> {
  if (!photoUrl) return '';
  if (photoUrl.startsWith('data:image/')) return photoUrl;
  try {
    const res = await fetch(photoUrl, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return '';
    const arrayBuf = await res.arrayBuffer();
    const resized = await sharp(Buffer.from(arrayBuf))
      .resize(targetW, targetH, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 86 })
      .toBuffer();
    return `data:image/jpeg;base64,${resized.toString('base64')}`;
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
  format: 'feed' | 'story';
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

async function renderCardJpeg(params: RenderParams): Promise<Buffer> {
  const { cardData, templateStyle, travisPose, brand, format } = params;
  const isStory = format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  const [fonts, photoUri] = await Promise.all([
    getQuicksandFonts(),
    fetchPhotoDataUri(cardData.photoUrl, width, isStory ? 1150 : 820),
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
  const jpegBuffer = await sharp(pngBuffer).jpeg({ quality: 92 }).toBuffer();
  return jpegBuffer;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const draftId = searchParams.get('draftId') || '';
    const format = searchParams.get('format') === 'story' ? 'story' : 'feed';
    const brand = searchParams.get('brand') === 'TravelCab' ? 'TravelCab' : 'TravelApp';
    const sig = searchParams.get('sig') || '';

    const sigValid = draftId && verifyCardSignature(draftId, format, brand, sig);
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

    const jpeg = await renderCardJpeg({
      cardData: draft.cardData,
      templateStyle: draft.templateStyle,
      travisPose: draft.travisPose,
      brand,
      format,
    });

    return new NextResponse(new Uint8Array(jpeg), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (err: any) {
    console.error('[CardRenderer GET] Error:', err);
    return NextResponse.json(
      { error: 'Error renderizando placa', detail: err?.message },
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
    const format = body.format === 'story' ? 'story' : 'feed';

    if (!cardData) {
      return NextResponse.json({ error: 'cardData is required' }, { status: 400 });
    }

    const jpeg = await renderCardJpeg({
      cardData,
      templateStyle,
      travisPose,
      brand,
      format,
    });

    return new NextResponse(new Uint8Array(jpeg), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[CardRenderer POST] Error:', err);
    return NextResponse.json(
      { error: 'Error renderizando placa', detail: err?.message },
      { status: 500 }
    );
  }
}
