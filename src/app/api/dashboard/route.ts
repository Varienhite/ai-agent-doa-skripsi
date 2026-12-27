import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PRAYER_CATEGORIES, getErrorMessage } from '@/lib/prayer';

export async function GET() {
  try {
    const [prayers, alerts, latestSermon, categoryGroups, statusGroups] = await Promise.all([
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
      prisma.prayerRequest.groupBy({
        by: ['category'],
        _count: { _all: true },
      }),
      prisma.prayerRequest.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    // Agregasi jumlah per kategori dari seluruh data database
    const categoryStats: Record<string, number> = Object.fromEntries(
      PRAYER_CATEGORIES.map((category) => [category, 0])
    );

    let totalPrayers = 0;
    categoryGroups.forEach((group) => {
      const count = group._count._all;
      categoryStats[group.category] = (categoryStats[group.category] || 0) + count;
      totalPrayers += count;
    });

    const statusCountMap: Record<string, number> = {};
    statusGroups.forEach((group) => {
      statusCountMap[group.status] = group._count._all;
    });

    return NextResponse.json({
      prayers,
      alerts,
      latestSermon,
      categoryStats,
      summary: {
        totalPrayers,
        pendingPrayers: statusCountMap.BELUM_DIDOAKAN ?? 0,
        prayedCount: statusCountMap.SUDAH_DIDOAKAN ?? 0,
        activeAlerts: alerts.length,
      },
      fonnteConfigured: Boolean(process.env.FONNTE_TOKEN?.trim()),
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