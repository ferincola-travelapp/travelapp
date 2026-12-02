import { NextRequest, NextResponse } from 'next/server';
import { processTravisMessage } from '@/lib/travis-engine';

// POST /api/travis/chat
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      message,
      conversationId,
      businessUnit = 'General',
      history = [],
      audioInput,
    } = body;

    if (!message?.trim() && !audioInput) {
      return NextResponse.json({ error: 'Message or audioInput is required' }, { status: 400 });
    }

    const result = await processTravisMessage(
      message || '',
      Array.isArray(history) ? history.slice(-15) : [],
      businessUnit,
      conversationId,
      audioInput
    );
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[Travis Chat API] Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error', detail: error.message },
      { status: 500 }
    );
  }
}
