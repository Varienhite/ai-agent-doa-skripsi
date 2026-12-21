import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import type { PrayerRequest } from '@prisma/client';
import {
  DEFAULT_WHATSAPP_REPLY,
  getErrorMessage,
  normalizeCategory,
  normalizeUrgency,
  savePrayerWithOptionalAlert,
} from '@/lib/prayer';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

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
    },
    required: ['kategori', 'urgensi', 'ringkasanAnonim'],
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Mendukung format umum gateway WA (misal Fonnte: sender & message) maupun input custom
    const sender = body.sender || body.from || 'unknown-sender';
    const message = body.message || body.text;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Pesan WhatsApp tidak valid atau kosong.' }, { status: 400 });
    }

    // Panggil AI Agent dengan model aktif gemini-3.5-flash-lite
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: message,
      config: {
        systemInstruction: `Kamu adalah AI Agent Pastoral Gereja yang bertugas memproses pesan permohonan doa dari WhatsApp.
Aturan kerja wajib:
1. Analisis isi pesan dan wajib panggil tool 'simpanPermohonanDoa'. Pastikan semua nama orang dan identitas pribadi disensor/dihapus pada bagian ringkasanAnonim demi kerahasiaan jemaat.
2. Evaluasi tingkat urgensi. Jika ada kondisi kritis (seperti masuk ICU, kematian/duka cita, kebangkrutan mendadak, atau depresi berat), wajib panggil juga tool 'kirimNotifikasiDaruratPendeta'.
3. Berikan balasan singkat, sopan, dan empatik yang akan dikirim kembali ke WhatsApp jemaat.`,
        tools: [{ functionDeclarations: [simpanDoaTool, notifDaruratTool] }],
      },
    });

    let emergencyTriggered = false;
    let agentAnalysis: PrayerRequest | null = null;

    // Eksekusi otonom berdasarkan tool yang dipilih AI Agent
    if (response.functionCalls && response.functionCalls.length > 0) {
      const saveCall = response.functionCalls.find((c) => c.name === 'simpanPermohonanDoa');
      const alertCall = response.functionCalls.find((c) => c.name === 'kirimNotifikasiDaruratPendeta');

      if (saveCall) {
        const args = saveCall.args as {
          kategori?: string;
          urgensi?: string;
          ringkasanAnonim?: string;
        };
        const alertArgs = alertCall?.args as { alasanDarurat?: string } | undefined;

        const saved = await savePrayerWithOptionalAlert({
          sender: String(sender),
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

    return NextResponse.json({
      success: true,
      replyToWhatsApp: response.text || DEFAULT_WHATSAPP_REPLY,
      analysis: agentAnalysis,
      emergencyTriggered,
    });
  } catch (error: unknown) {
    console.error('Webhook AI Agent Error:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada AI Agent.', detail: getErrorMessage(error) },
      { status: 500 }
    );
  }
}