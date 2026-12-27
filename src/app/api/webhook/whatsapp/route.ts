import { NextRequest, NextResponse } from 'next/server';
import { Type, FunctionDeclaration } from '@google/genai';
import type { PrayerRequest } from '@prisma/client';
import { generateContentWithFallback } from '@/lib/gemini';
import { sendFonnteMessage } from '@/lib/fonnte';
import {
  DEFAULT_WHATSAPP_REPLY,
  getErrorMessage,
  normalizeCategory,
  normalizeUrgency,
  savePrayerWithOptionalAlert,
} from '@/lib/prayer';

// Definisi Tools untuk AI Agent
const simpanDoaTool: FunctionDeclaration = {
  name: 'simpanPermohonanDoa',
  description: 'Menyimpan hasil analisis dan anonimisasi permohonan doa ke database gereja.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      kategori: {
        type: Type.STRING,
        description: 'Pilih satu: Ekonomi, Kesehatan, Keluarga, Pekerjaan, atau Kesehatan Mental',
      },
      urgensi: {
        type: Type.STRING,
        description: 'Tingkat urgensi: Rendah, Sedang, atau Kritis',
      },
      ringkasanAnonim: {
        type: Type.STRING,
        description: 'Ringkasan inti pergumulan TANPA menyebut nama asli, gelar, alamat, atau identitas pribadi jemaat.',
      },
      balasanUntukJemaat: {
        type: Type.STRING,
        description: 'Balasan singkat, hangat, sopan, dan empatik dalam Bahasa Indonesia yang dikirim kembali ke WhatsApp jemaat.',
      },
    },
    required: ['kategori', 'urgensi', 'ringkasanAnonim', 'balasanUntukJemaat'],
  },
};

const notifDaruratTool: FunctionDeclaration = {
  name: 'kirimNotifikasiDaruratPendeta',
  description: 'Mengirim peringatan khusus ke pendeta jika permohonan doa mengandung krisis berat (sakit kritis/ICU, duka cita, ancaman keselamatan, atau putus asa berat).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      alasanDarurat: {
        type: Type.STRING,
        description: 'Alasan singkat mengapa kasus ini butuh pendampingan pastoral segera (tanpa menyebut nama asli).',
      },
    },
    required: ['alasanDarurat'],
  },
};

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'Pastoral AI Agent WhatsApp Webhook',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    // Mendukung format umum gateway WA (misal Fonnte: device, sender, message, member, inboxid) maupun input custom
    const senderRaw = body.sender ?? body.from ?? 'unknown-sender';
    const sender = typeof senderRaw === 'string' ? senderRaw.trim() : 'unknown-sender';
    const messageRaw = body.message ?? body.text;
    const message = typeof messageRaw === 'string' ? messageRaw.trim() : '';
    const device = typeof body.device === 'string' ? body.device.trim() : '';
    const member = typeof body.member === 'string' ? body.member.trim() : '';
    const inboxid = typeof body.inboxid === 'string' ? body.inboxid.trim() : undefined;
    const isFonntePayload = Boolean(device || inboxid || body.channel === 'fonnte');

    // Abaikan pesan grup WA, status broadcast, atau pesan dari nomor bot sendiri agar tidak looping
    if (member || sender === 'status@broadcast' || (device && sender === device)) {
      return NextResponse.json({
        success: true,
        ignored: true,
        reason: 'Pesan grup, status, atau pengirim sendiri diabaikan.',
      });
    }

    if (!message) {
      if (isFonntePayload) {
        return NextResponse.json({
          success: true,
          ignored: true,
          reason: 'Pesan teks kosong atau hanya media tanpa teks.',
        });
      }
      return NextResponse.json({ error: 'Pesan WhatsApp tidak valid atau kosong.' }, { status: 400 });
    }

    // Panggil AI Agent dengan model utama gemini-3.5-flash-lite + auto-fallback bila 503/429
    const { response, modelUsed } = await generateContentWithFallback({
      contents: message,
      config: {
        systemInstruction: `Kamu adalah AI Agent Pastoral Gereja yang bertugas memproses pesan permohonan doa dari WhatsApp.
Aturan kerja wajib:
1. Analisis isi pesan dan wajib panggil tool 'simpanPermohonanDoa'. Pastikan semua nama orang dan identitas pribadi disensor/dihapus pada bagian ringkasanAnonim demi kerahasiaan jemaat, dan isi balasanUntukJemaat dengan pesan empatik untuk jemaat.
2. Evaluasi tingkat urgensi. Jika ada kondisi kritis (seperti masuk ICU, kematian/duka cita, kebangkrutan mendadak, atau depresi berat), wajib panggil juga tool 'kirimNotifikasiDaruratPendeta'.`,
        tools: [{ functionDeclarations: [simpanDoaTool, notifDaruratTool] }],
      },
    });

    let emergencyTriggered = false;
    let agentAnalysis: PrayerRequest | null = null;
    let toolReplyText = '';

    // Eksekusi otonom berdasarkan tool yang dipilih AI Agent
    if (response.functionCalls && response.functionCalls.length > 0) {
      const saveCall = response.functionCalls.find((c) => c.name === 'simpanPermohonanDoa');
      const alertCall = response.functionCalls.find((c) => c.name === 'kirimNotifikasiDaruratPendeta');

      if (saveCall) {
        const args = saveCall.args as {
          kategori?: string;
          urgensi?: string;
          ringkasanAnonim?: string;
          balasanUntukJemaat?: string;
        };
        const alertArgs = alertCall?.args as { alasanDarurat?: string } | undefined;

        toolReplyText = typeof args.balasanUntukJemaat === 'string' ? args.balasanUntukJemaat.trim() : '';

        const saved = await savePrayerWithOptionalAlert({
          sender,
          category: normalizeCategory(args.kategori),
          urgency: normalizeUrgency(args.urgensi),
          anonymizedText: args.ringkasanAnonim || message,
          isEmergency: Boolean(alertCall),
          emergencyReason: alertArgs?.alasanDarurat ?? null,
        });

        agentAnalysis = saved.prayer;
        emergencyTriggered = saved.emergencyTriggered;
      }
    }

    const replyToWhatsApp = response.text?.trim() || toolReplyText || DEFAULT_WHATSAPP_REPLY;

    let fonnteResult: { sent: boolean; reason?: string } | null = null;
    if (isFonntePayload && sender && sender !== 'unknown-sender') {
      fonnteResult = await sendFonnteMessage({
        target: sender,
        message: replyToWhatsApp,
        inboxid,
      });
    }

    return NextResponse.json({
      success: true,
      replyToWhatsApp,
      modelUsed,
      analysis: agentAnalysis,
      emergencyTriggered,
      ...(fonnteResult ? { fonnteReply: fonnteResult } : {}),
    });
  } catch (error: unknown) {
    console.error('Webhook AI Agent Error:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada AI Agent.', detail: getErrorMessage(error) },
      { status: 500 }
    );
  }
}