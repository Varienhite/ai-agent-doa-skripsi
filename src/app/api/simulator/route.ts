import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_WHATSAPP_REPLY, getErrorMessage } from '@/lib/prayer';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractReplyFromN8n(data: unknown, rawText: string): string {
  if (isRecord(data)) {
    const nestedOutput = isRecord(data.output) ? data.output : null;
    const candidates = [
      data.replyToWhatsApp,
      data.reply,
      nestedOutput?.replyToWhatsApp,
      nestedOutput?.reply,
      data.text,
      data.message,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
  }

  if (Array.isArray(data) && data.length > 0) {
    return extractReplyFromN8n(data[0], rawText);
  }

  const trimmedText = rawText.trim();
  if (trimmedText && !trimmedText.startsWith('{') && !trimmedText.startsWith('[')) {
    return trimmedText;
  }

  return DEFAULT_WHATSAPP_REPLY;
}

export async function GET() {
  return NextResponse.json({
    n8nConfigured: Boolean(process.env.N8N_WEBHOOK_URL?.trim()),
  });
}

export async function POST(req: NextRequest) {
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return NextResponse.json(
      {
        error:
          'N8N_WEBHOOK_URL belum dikonfigurasi di environment server (.env atau Vercel Environment Variables).',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Payload request tidak valid.' }, { status: 400 });
  }

  const payload = isRecord(body) ? body : {};
  const sender =
    typeof payload.sender === 'string' && payload.sender.trim()
      ? payload.sender.trim()
      : 'unknown-sender';
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';

  if (!message) {
    return NextResponse.json({ error: 'Pesan WhatsApp tidak valid atau kosong.' }, { status: 400 });
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const webhookSecret = process.env.N8N_WEBHOOK_SECRET?.trim();
    if (webhookSecret) {
      headers['x-api-secret'] = webhookSecret;
    }

    const n8nResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sender,
        message,
        source: 'dashboard-simulator',
      }),
      signal: AbortSignal.timeout(25000),
    });

    const rawText = await n8nResponse.text();
    let parsed: unknown = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    if (!n8nResponse.ok) {
      const hint =
        n8nResponse.status === 404
          ? ' Pastikan workflow n8n sudah di-Publish (jika pakai Production URL) atau sedang mode Listen (jika pakai Test URL).'
          : '';
      return NextResponse.json(
        {
          error: `Webhook n8n mengembalikan status ${n8nResponse.status}.${hint}`,
          detail: rawText.slice(0, 400),
        },
        { status: 502 }
      );
    }

    const replyToWhatsApp = extractReplyFromN8n(parsed, rawText);

    return NextResponse.json({
      success: true,
      replyToWhatsApp,
      n8nResponse: parsed ?? rawText,
    });
  } catch (error: unknown) {
    console.error('Simulator Proxy Error:', error);
    return NextResponse.json(
      {
        error: 'Gagal menghubungi Webhook n8n.',
        detail: getErrorMessage(error),
      },
      { status: 502 }
    );
  }
}
