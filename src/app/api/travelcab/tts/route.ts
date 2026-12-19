import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';

export const maxDuration = 60;

const ALLOWED_VOICES = new Set([
  'Aoede',
  'Kore',
  'Leda',
  'Zephyr',
  'Puck',
  'Charon',
  'Fenrir',
  'Orus',
]);

function pcmToWavBuffer(
  pcm: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

// POST /api/travelcab/tts
// Genera locuciones HD con Google Gemini TTS (voces naturales de estudio) para TravelCab.
export async function POST(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const rawText = String(body?.text || '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'El texto para generar la voz es obligatorio.' },
        { status: 400 }
      );
    }
    const cleanText = rawText.slice(0, 600);

    const requestedVoice = String(body?.voiceName || 'Aoede').trim();
    const safeVoice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Aoede';

    const styleInstruction = String(
      body?.stylePrompt ||
        'Leé con tono cálido, claro, profesional y español argentino suave'
    )
      .trim()
      .slice(0, 200);

    const geminiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
      ''
    ).trim();
    if (!geminiKey || geminiKey.includes('TU_')) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY no está configurada en el servidor.' },
        { status: 500 }
      );
    }

    const ttsRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
        geminiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `${styleInstruction}:\n\n${cleanText}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: safeVoice,
                },
              },
            },
          },
        }),
      }
    );

    const payload = await ttsRes.json().catch(() => ({}));
    if (!ttsRes.ok) {
      const msg =
        payload?.error?.message ||
        `Gemini TTS respondió con error (${ttsRes.status})`;
      return NextResponse.json({ error: msg }, { status: ttsRes.status });
    }

    const parts: any[] = payload?.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find((p) => p?.inlineData?.data);
    if (!audioPart?.inlineData?.data) {
      return NextResponse.json(
        { error: 'Gemini TTS no devolvió datos de audio.' },
        { status: 502 }
      );
    }

    const inlineMime = String(
      audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000'
    );
    const rawBuffer: Buffer = Buffer.from(String(audioPart.inlineData.data), 'base64');

    let outBuffer: Buffer = rawBuffer;
    let outMimeType = inlineMime.split(';')[0].trim() || 'audio/wav';

    if (/pcm|L16/i.test(inlineMime)) {
      const rateMatch = inlineMime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
      outBuffer = pcmToWavBuffer(rawBuffer, sampleRate, 1, 16);
      outMimeType = 'audio/wav';
    }

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        'Content-Type': outMimeType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[TravelCab TTS Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Error interno al generar voz con Gemini TTS.' },
      { status: 500 }
    );
  }
}
