import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';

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

// Fungsi hashing nomor telepon agar tidak ada nomor WA mentah tersimpan di DB
function hashPhoneNumber(phone: string): string {
  return crypto.createHash('sha256').update(phone.trim()).digest('hex').substring(0, 16);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Mendukung format umum gateway WA (misal Fonnte: sender & message) maupun input custom
    const sender = body.sender || body.from || 'unknown-sender';
    const message = body.message || body.text;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Pesan WhatsApp tidak valid atau kosong.' }, { status: 400 });
    }

    const senderHash = hashPhoneNumber(sender);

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

    let savedPrayerId: string | null = null;
    let emergencyTriggered = false;
    let agentAnalysis: any = null;

    // Eksekusi otonom berdasarkan tool yang dipilih AI Agent
    if (response.functionCalls && response.functionCalls.length > 0) {
      // 1. Proses simpanPermohonanDoa terlebih dahulu agar mendapat ID record
      const saveCall = response.functionCalls.find((c) => c.name === 'simpanPermohonanDoa');
      if (saveCall) {
        const args = saveCall.args as {
          kategori: string;
          urgensi: string;
          ringkasanAnonim: string;
        };

        const created = await prisma.prayerRequest.create({
          data: {
            senderHash,
            category: args.kategori,
            urgency: args.urgensi,
            anonymizedText: args.ringkasanAnonim,
          },
        });

        savedPrayerId = created.id;
        agentAnalysis = created;
      }

      // 2. Proses kirimNotifikasiDaruratPendeta jika dipanggil oleh AI Agent
      const alertCall = response.functionCalls.find((c) => c.name === 'kirimNotifikasiDaruratPendeta');
      if (alertCall && savedPrayerId) {
        const alertArgs = alertCall.args as { alasanDarurat: string };
        await prisma.emergencyAlert.create({
          data: {
            prayerRequestId: savedPrayerId,
            reason: alertArgs.alasanDarurat,
          },
        });
        emergencyTriggered = true;
      }
    }

    return NextResponse.json({
      success: true,
      replyToWhatsApp: response.text || 'Shalom, permohonan doa Anda telah kami terima dan dicatat untuk didoakan tim pastoral.',
      analysis: agentAnalysis,
      emergencyTriggered,
    });
  } catch (error: any) {
    console.error('Webhook AI Agent Error:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada AI Agent.', detail: error.message },
      { status: 500 }
    );
  }
}