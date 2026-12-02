import { NextRequest, NextResponse } from 'next/server';
import { serverGetDoc } from '@/lib/firestore-server';
import { requireAdmin } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 });
  }

  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  const results: any = {
    timestamp: new Date().toISOString(),
    firebaseExperiences: { status: 'pending', durationMs: 0, error: null },
    firebaseConfig: { status: 'pending', durationMs: 0, error: null },
    gemini: { status: 'pending', durationMs: 0, error: null },
  };

  results.firebaseConfigRead = {
    hasApiKey: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'undefined',
  };

  const startExp = Date.now();
  try {
    const docSnap = await serverGetDoc('experiences', 'TOUR-001', auth.idToken);
    results.firebaseExperiences.status = docSnap.exists ? 'success' : 'not_found';
    results.firebaseExperiences.durationMs = Date.now() - startExp;
  } catch (err: any) {
    results.firebaseExperiences.status = 'failed';
    results.firebaseExperiences.error = err.message || err.toString();
    results.firebaseExperiences.durationMs = Date.now() - startExp;
  }

  const startConfig = Date.now();
  try {
    const docSnap = await serverGetDoc('travisConfig', 'main', auth.idToken);
    results.firebaseConfig.status = docSnap.exists ? 'success' : 'not_found';
    results.firebaseConfig.durationMs = Date.now() - startConfig;
    if (docSnap.exists && docSnap.data()) {
      const cfg = docSnap.data();
      results.firebaseConfig.summary = {
        autoReplyEnabled: Boolean(cfg.autoReplyEnabled),
        knowledgeBaseCount: Array.isArray(cfg.knowledgeBase) ? cfg.knowledgeBase.length : 0,
      };
    }
  } catch (err: any) {
    results.firebaseConfig.status = 'failed';
    results.firebaseConfig.error = err.message || err.toString();
    results.firebaseConfig.durationMs = Date.now() - startConfig;
  }

  const startGemini = Date.now();
  try {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      throw new Error('GEMINI_API_KEY is not defined');
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Ping' }] }],
        }),
        signal: AbortSignal.timeout(5000),
      }
    );
    results.gemini.status = `http_${res.status}`;
    results.gemini.durationMs = Date.now() - startGemini;
  } catch (err: any) {
    results.gemini.status = 'failed';
    results.gemini.error = err.message || err.toString();
    results.gemini.durationMs = Date.now() - startGemini;
  }

  return NextResponse.json(results);
}
