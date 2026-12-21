import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_WHATSAPP_REPLY,
  getErrorMessage,
  normalizeCategory,
  normalizeUrgency,
  savePrayerWithOptionalAlert,
} from '@/lib/prayer';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickString(...candidates: unknown[]): string {
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim().length > 0) {
      return item.trim();
    }
  }
  return '';
}

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return undefined;
}

function isAuthorized(req: NextRequest): boolean {
  const expectedSecret = process.env.N8N_API_SECRET?.trim();
  if (!expectedSecret) return true;

  const headerSecret =
    req.headers.get('x-api-secret')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';

  const expectedBuf = Buffer.from(expectedSecret);
  const receivedBuf = Buffer.from(headerSecret);
  if (expectedBuf.length !== receivedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized: secret header tidak valid.' }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body request harus berupa JSON valid.' }, { status: 400 });
  }

  if (!isRecord(rawBody)) {
    return NextResponse.json({ error: 'Payload JSON tidak valid.' }, { status: 400 });
  }

  // n8n AI Agent with Structured Output Parser often nests fields inside `output`.
  const payload = isRecord(rawBody.output) ? { ...rawBody, ...rawBody.output } : rawBody;

  const anonymizedText = pickString(
    payload.anonymizedText,
    payload.ringkasanAnonim,
    payload.summary
  );

  if (!anonymizedText) {
    return NextResponse.json(
      { error: 'Field anonymizedText (atau ringkasanAnonim) wajib diisi.' },
      { status: 400 }
    );
  }

  const sender = pickString(payload.sender, payload.from, rawBody.sender, rawBody.from) || 'unknown-sender';
  const category = normalizeCategory(payload.category ?? payload.kategori);
  const urgency = normalizeUrgency(payload.urgency ?? payload.urgensi);
  const isEmergency = parseOptionalBoolean(payload.isEmergency ?? payload.darurat);
  const emergencyReason = pickString(payload.emergencyReason, payload.alasanDarurat) || null;
  const replyToWhatsApp =
    pickString(payload.replyToWhatsApp, payload.reply) || DEFAULT_WHATSAPP_REPLY;

  try {
    const result = await savePrayerWithOptionalAlert({
      sender,
      category,
      urgency,
      anonymizedText,
      isEmergency,
      emergencyReason,
    });

    return NextResponse.json({
      success: true,
      replyToWhatsApp,
      analysis: result.prayer,
      emergencyAlert: result.alert,
      emergencyTriggered: result.emergencyTriggered,
    });
  } catch (error: unknown) {
    console.error('n8n Prayer Intake Error:', error);
    return NextResponse.json(
      {
        error: 'Gagal menyimpan hasil analisis doa dari n8n.',
        detail: getErrorMessage(error),
      },
      { status: 500 }
    );
  }
}
