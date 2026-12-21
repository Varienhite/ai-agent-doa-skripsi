import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PRAYER_CATEGORIES, getErrorMessage } from '@/lib/prayer';

export async function GET() {
  try {
    const [prayers, alerts, latestSermon] = await Promise.all([
      prisma.prayerRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.emergencyAlert.findMany({
        where: { isResolved: false },
        include: { prayerRequest: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.sermonRecommendation.findFirst({
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    // Agregasi jumlah per kategori untuk grafik/ringkasan
    const categoryStats: Record<string, number> = Object.fromEntries(
      PRAYER_CATEGORIES.map((category) => [category, 0])
    );

    prayers.forEach((p) => {
      categoryStats[p.category] = (categoryStats[p.category] || 0) + 1;
    });

    return NextResponse.json({
      prayers,
      alerts,
      latestSermon,
      categoryStats,
      n8nConfigured: Boolean(process.env.N8N_WEBHOOK_URL?.trim()),
    });
  } catch (error: unknown) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, type } = await req.json();

    if (type === 'RESOLVE_ALERT') {
      await prisma.emergencyAlert.update({
        where: { id },
        data: { isResolved: true },
      });
    } else if (type === 'MARK_PRAYED') {
      await prisma.prayerRequest.update({
        where: { id },
        data: { status: 'SUDAH_DIDOAKAN' },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}