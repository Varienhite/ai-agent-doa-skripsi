import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { prisma } from '@/lib/prisma';
import { generateContentWithFallback } from '@/lib/gemini';
import { getErrorMessage } from '@/lib/prayer';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const periodLabel = body.periodLabel || `Analisis ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`;

    // Ambil 50 permohonan doa terbaru yang sudah teranonimkan
    const prayers = await prisma.prayerRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    if (prayers.length === 0) {
      return NextResponse.json(
        { error: 'Belum ada data permohonan doa di database untuk dianalisis.' },
        { status: 400 }
      );
    }

    // Hitung kategori dominan secara statistik
    const categoryCount: Record<string, number> = {};
    prayers.forEach((p) => {
      categoryCount[p.category] = (categoryCount[p.category] || 0) + 1;
    });

    const dominantCategory = Object.entries(categoryCount).sort((a, b) => b[1] - a[1])[0][0];

    const datasetRingkas = prayers.map((p) => ({
      kategori: p.category,
      urgensi: p.urgency,
      pergumulan: p.anonymizedText,
    }));

    // Minta AI Agent menghasilkan analisis & rekomendasi terstruktur (dengan auto-fallback model bila 503/429)
    const { response, modelUsed } = await generateContentWithFallback({
      contents: `Berikut adalah ${prayers.length} data permohonan doa jemaat yang sudah dianonimkan:\n${JSON.stringify(datasetRingkas)}`,
      config: {
        systemInstruction: `Kamu adalah Asisten Riset Pastoral gereja. Analisis kumpulan permohonan doa jemaat tersebut dan susun rekomendasi tema khotbah Minggu yang relevan, teologis, dan aplikatif untuk menjawab pergumulan nyata jemaat.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trendSummary: {
              type: Type.STRING,
              description: 'Ringkasan analisis tren kebutuhan dan kondisi rohani/emosional jemaat dalam 1 paragraf padat.',
            },
            suggestedThemes: {
              type: Type.ARRAY,
              description: 'Berikan 3 rekomendasi tema khotbah utama.',
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Judul khotbah yang menarik dan pastoral' },
                  bibleVerse: { type: Type.STRING, description: 'Referensi ayat Alkitab utama' },
                  targetCategory: { type: Type.STRING, description: 'Kategori masalah jemaat yang dijawab oleh tema ini' },
                  outline: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3 poin garis besar khotbah dan aplikasi praktis',
                  },
                },
                required: ['title', 'bibleVerse', 'targetCategory', 'outline'],
              },
            },
          },
          required: ['trendSummary', 'suggestedThemes'],
        },
      },
    });

    const parsedResult = JSON.parse(response.text || '{}');

    // Simpan hasil rekomendasi khotbah ke database
    const savedRecommendation = await prisma.sermonRecommendation.create({
      data: {
        periodLabel,
        totalPrayers: prayers.length,
        dominantCategory,
        trendSummary: parsedResult.trendSummary,
        suggestedThemes: parsedResult.suggestedThemes,
      },
    });

    return NextResponse.json({
      success: true,
      modelUsed,
      recommendation: savedRecommendation,
    });
  } catch (error: unknown) {
    console.error('Sermon Generator Error:', error);
    return NextResponse.json(
      { error: 'Gagal menghasilkan rekomendasi khotbah.', detail: getErrorMessage(error) },
      { status: 500 }
    );
  }
}