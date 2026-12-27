'use client';

import React, { useState, useEffect, useCallback } from 'react';
import PastoralHeader from '@/components/PastoralHeader';

interface PrayerRequest {
  id: string;
  senderHash: string;
  category: string;
  urgency: string;
  anonymizedText: string;
  status: string;
  createdAt: string;
}

interface EmergencyAlert {
  id: string;
  reason: string;
  isResolved: boolean;
  createdAt: string;
  prayerRequest: PrayerRequest;
}

interface SermonTheme {
  title: string;
  bibleVerse: string;
  targetCategory: string;
  outline: string[];
}

interface SermonRecommendation {
  id: string;
  periodLabel: string;
  totalPrayers: number;
  dominantCategory: string;
  trendSummary: string;
  suggestedThemes: SermonTheme[];
  createdAt: string;
}

interface DashboardSummary {
  totalPrayers: number;
  pendingPrayers: number;
  prayedCount: number;
  activeAlerts: number;
}

type PrayerFilter = 'ALL' | 'PENDING' | 'PRAYED' | 'CRITICAL';

function getUrgencyBadgeClass(urgency: string): string {
  if (urgency === 'Kritis') {
    return 'border-rose-300 bg-rose-50 text-rose-800';
  }
  if (urgency === 'Sedang') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-slate-200 bg-slate-50 text-slate-700';
}

export default function PastoralAIAgentDashboard() {
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [latestSermon, setLatestSermon] = useState<SermonRecommendation | null>(null);
  const [categoryStats, setCategoryStats] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [gatewayConnected, setGatewayConnected] = useState<boolean | null>(null);

  const [filter, setFilter] = useState<PrayerFilter>('ALL');
  const [autoSync, setAutoSync] = useState(true);
  const [generatingSermon, setGeneratingSermon] = useState(false);
  const [sermonError, setSermonError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);

  const applyDashboardPayload = useCallback(
    (data: {
      prayers?: PrayerRequest[];
      alerts?: EmergencyAlert[];
      latestSermon?: SermonRecommendation | null;
      categoryStats?: Record<string, number>;
      summary?: DashboardSummary;
      fonnteConfigured?: boolean;
      n8nConfigured?: boolean;
    }) => {
      if (data.prayers) setPrayers(data.prayers);
      if (data.alerts) setAlerts(data.alerts);
      if (data.latestSermon !== undefined) setLatestSermon(data.latestSermon);
      if (data.categoryStats) setCategoryStats(data.categoryStats);
      if (data.summary) setSummary(data.summary);

      if (
        typeof data.fonnteConfigured === 'boolean' ||
        typeof data.n8nConfigured === 'boolean'
      ) {
        setGatewayConnected(Boolean(data.fonnteConfigured || data.n8nConfigured));
      }

      setLastUpdatedLabel(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    },
    []
  );

  const refreshDashboardData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const data = await res.json();
      applyDashboardPayload(data);
    } catch (err) {
      console.error('Gagal memuat data dashboard:', err);
    } finally {
      setLoadingData(false);
      setRefreshing(false);
    }
  }, [applyDashboardPayload]);

  useEffect(() => {
    let ignore = false;

    const loadInitialDashboard = async () => {
      try {
        const res = await fetch('/api/dashboard', { cache: 'no-store' });
        const data = await res.json();
        if (!ignore) {
          applyDashboardPayload(data);
        }
      } catch (err) {
        console.error('Gagal memuat data dashboard:', err);
      } finally {
        if (!ignore) {
          setLoadingData(false);
        }
      }
    };

    void loadInitialDashboard();
    return () => {
      ignore = true;
    };
  }, [applyDashboardPayload]);

  // Sinkronisasi otomatis tiap 8 detik saat tab aktif agar pesan WA baru langsung tampil saat demo
  useEffect(() => {
    if (!autoSync) return;

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshDashboardData();
      }
    }, 8000);

    return () => clearInterval(intervalId);
  }, [autoSync, refreshDashboardData]);

  const handleGenerateSermon = async () => {
    setGeneratingSermon(true);
    setSermonError(null);
    try {
      const res = await fetch('/api/sermon/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();

      if (data.success) {
        setLatestSermon(data.recommendation);
      } else {
        const detailText = data.detail ? ` (${data.detail})` : '';
        setSermonError((data.error || 'Gagal membuat rekomendasi khotbah.') + detailText);
      }
    } catch {
      setSermonError('Gagal menghubungi server AI Agent Khotbah.');
    } finally {
      setGeneratingSermon(false);
    }
  };

  const handleAction = async (id: string, type: 'RESOLVE_ALERT' | 'MARK_PRAYED') => {
    try {
      await fetch('/api/dashboard', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, type }),
      });
      await refreshDashboardData();
    } catch (err) {
      console.error(err);
    }
  };

  const totalPrayersCount = summary?.totalPrayers ?? prayers.length;
  const pendingPrayersCount =
    summary?.pendingPrayers ?? prayers.filter((p) => p.status === 'BELUM_DIDOAKAN').length;
  const prayedCount =
    summary?.prayedCount ?? prayers.filter((p) => p.status === 'SUDAH_DIDOAKAN').length;
  const activeAlertsCount = summary?.activeAlerts ?? alerts.length;

  const sortedCategories = Object.entries(categoryStats).sort((a, b) => b[1] - a[1]);
  const dominantCategoryName =
    sortedCategories.length > 0 && sortedCategories[0][1] > 0 ? sortedCategories[0][0] : '-';

  const filteredPrayers = prayers.filter((item) => {
    if (filter === 'PENDING') return item.status === 'BELUM_DIDOAKAN';
    if (filter === 'PRAYED') return item.status === 'SUDAH_DIDOAKAN';
    if (filter === 'CRITICAL') return item.urgency === 'Kritis';
    return true;
  });

  const filterOptions: { key: PrayerFilter; label: string; count: number }[] = [
    { key: 'ALL', label: 'Semua', count: prayers.length },
    {
      key: 'PENDING',
      label: 'Belum Didoakan',
      count: prayers.filter((p) => p.status === 'BELUM_DIDOAKAN').length,
    },
    {
      key: 'PRAYED',
      label: 'Sudah Didoakan',
      count: prayers.filter((p) => p.status === 'SUDAH_DIDOAKAN').length,
    },
    {
      key: 'CRITICAL',
      label: 'Kritis',
      count: prayers.filter((p) => p.urgency === 'Kritis').length,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <PastoralHeader
        activePage="dashboard"
        gatewayConnected={gatewayConnected}
        autoSync={autoSync}
        onToggleAutoSync={() => setAutoSync((prev) => !prev)}
        onRefresh={refreshDashboardData}
        refreshing={refreshing}
        lastUpdatedLabel={lastUpdatedLabel}
      />

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        {/* Banner Peringatan Darurat Pastoral */}
        {alerts.length > 0 && (
          <section className="border border-rose-300 bg-rose-50/80 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-rose-950 flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 bg-rose-600 text-white text-xs rounded-md">
                  DARURAT ({alerts.length})
                </span>
                Peringatan Pendampingan Pastoral Segera
              </h2>
            </div>
            <div className="divide-y divide-rose-200/80">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-rose-950">{alert.reason}</p>
                    <p className="text-xs text-rose-900/80 mt-1">
                      Ringkasan Anonim: &ldquo;{alert.prayerRequest.anonymizedText}&rdquo;
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAction(alert.id, 'RESOLVE_ALERT')}
                    className="shrink-0 px-3.5 py-1.5 text-xs font-semibold border border-rose-700 bg-white text-rose-800 rounded-lg hover:bg-rose-700 hover:text-white transition"
                  >
                    Tandai Sudah Ditangani
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Kartu Ringkasan KPI */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Permohonan Doa
            </p>
            <p className="text-3xl font-bold text-slate-950 mt-2">{totalPrayersCount}</p>
            <p className="text-xs text-slate-500 mt-1">Masuk melalui WhatsApp Jemaat</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Menunggu Didoakan
            </p>
            <p className="text-3xl font-bold text-amber-700 mt-2">{pendingPrayersCount}</p>
            <p className="text-xs text-slate-500 mt-1">Perlu perhatian tim pendoa</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Sudah Didoakan
            </p>
            <p className="text-3xl font-bold text-emerald-700 mt-2">{prayedCount}</p>
            <p className="text-xs text-slate-500 mt-1">Telah dilayani secara pastoral</p>
          </div>

          <div
            className={`rounded-2xl p-5 shadow-xs border ${
              activeAlertsCount > 0
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Kasus Darurat Aktif
            </p>
            <p
              className={`text-3xl font-bold mt-2 ${
                activeAlertsCount > 0 ? 'text-rose-700' : 'text-slate-950'
              }`}
            >
              {activeAlertsCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {activeAlertsCount > 0 ? 'Butuh pendampingan segera' : 'Tidak ada kondisi kritis aktif'}
            </p>
          </div>
        </section>

        {/* Grid Utama: Distribusi Kategori (Kiri) + Log Permohonan Doa (Kanan) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Kolom Kiri */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Distribusi Pergumulan Jemaat
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kategori dominan saat ini:{' '}
                    <span className="font-semibold text-slate-800">{dominantCategoryName}</span>
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                {sortedCategories.map(([category, count]) => {
                  const total = totalPrayersCount || 1;
                  const percentage = Math.round((count / total) * 100);
                  const isTop = category === dominantCategoryName && count > 0;
                  return (
                    <div key={category}>
                      <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                        <span className={isTop ? 'font-bold text-slate-950' : ''}>{category}</span>
                        <span>
                          {count} doa ({totalPrayersCount > 0 ? percentage : 0}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isTop ? 'bg-slate-950' : 'bg-slate-600'
                          }`}
                          style={{ width: `${totalPrayersCount > 0 ? percentage : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3.5">
              <h2 className="text-base font-bold text-slate-950">
                Standar Privasi &amp; Alur Sistem
              </h2>
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <span>
                    <strong className="text-slate-900">Kanal Resmi WhatsApp:</strong> Pesan masuk
                    jemaat langsung dianalisis oleh AI Agent dan dibalas otomatis secara empatik.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-800 mt-1.5 shrink-0" />
                  <span>
                    <strong className="text-slate-900">Anonimisasi Identitas:</strong> Nama orang,
                    gelar, dan informasi personal otomatis disensor sebelum disimpan ke database.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-800 mt-1.5 shrink-0" />
                  <span>
                    <strong className="text-slate-900">Enkripsi Hash SHA-256:</strong> Nomor WhatsApp
                    jemaat dikonversi menjadi ID hash satu arah demi kerahasiaan data.
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Kolom Kanan: Data Permohonan Doa Teranonimkan */}
          <div className="lg:col-span-8">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs h-full flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Log Permohonan Doa Teranonimkan ({filteredPrayers.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Menampilkan maksimal 30 permohonan doa terbaru dari WhatsApp jemaat.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {filterOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilter(opt.key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        filter === opt.key
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label} ({opt.count})
                    </button>
                  ))}
                </div>
              </div>

              {loadingData ? (
                <p className="text-sm text-slate-500 py-14 text-center">Memuat data doa jemaat...</p>
              ) : filteredPrayers.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center my-auto mt-6">
                  <p className="text-sm font-medium text-slate-700">
                    {prayers.length === 0
                      ? 'Belum ada permohonan doa masuk dari WhatsApp jemaat.'
                      : 'Tidak ada permohonan doa yang cocok dengan filter ini.'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Pesan baru yang dikirim ke nomor WhatsApp pastoral akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 overflow-y-auto max-h-[560px] pr-1 mt-4">
                  {filteredPrayers.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 border border-slate-200 rounded-xl hover:border-slate-400 bg-white transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 text-xs font-semibold bg-slate-900 text-white rounded-md">
                            {item.category}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 text-xs font-semibold rounded-md border ${getUrgencyBadgeClass(
                              item.urgency
                            )}`}
                          >
                            Urgensi: {item.urgency}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          ID Hash: {item.senderHash}
                        </span>
                      </div>

                      <p className="text-sm text-slate-800 leading-relaxed">
                        {item.anonymizedText}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                          {new Date(item.createdAt).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        {item.status === 'BELUM_DIDOAKAN' ? (
                          <button
                            type="button"
                            onClick={() => handleAction(item.id, 'MARK_PRAYED')}
                            className="font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-600"
                          >
                            Tandai Sudah Didoakan
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">
                            ✓ Sudah Didoakan
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bagian Bawah: AI Agent Rekomendasi Tema Khotbah */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                Rekomendasi Tema Khotbah Pastoral
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                AI Agent menganalisis agregasi pergumulan jemaat untuk merumuskan arah khotbah Minggu yang relevan.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateSermon}
              disabled={generatingSermon || prayers.length === 0}
              className="px-5 py-2.5 bg-slate-950 text-white text-sm font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-50 transition shrink-0"
            >
              {generatingSermon
                ? 'Menganalisis Kebutuhan Jemaat...'
                : 'Generate Rekomendasi Khotbah Baru'}
            </button>
          </div>

          {sermonError && (
            <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {sermonError}
            </div>
          )}

          {!latestSermon ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-600">
                Belum ada hasil analisis khotbah. Setelah ada permohonan doa masuk, klik tombol{' '}
                <strong>Generate Rekomendasi Khotbah Baru</strong>.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {/* Ringkasan Tren */}
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700 mb-2">
                  <span>Periode: {latestSermon.periodLabel}</span>
                  <span>•</span>
                  <span>Total Data Dianalisis: {latestSermon.totalPrayers} Doa</span>
                  <span>•</span>
                  <span>Kategori Dominan: {latestSermon.dominantCategory}</span>
                </div>
                <p className="text-sm text-slate-900 leading-relaxed">
                  {latestSermon.trendSummary}
                </p>
              </div>

              {/* 3 Kartu Usulan Tema Khotbah */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {Array.isArray(latestSermon.suggestedThemes) &&
                  latestSermon.suggestedThemes.map((theme, idx) => (
                    <div
                      key={idx}
                      className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between bg-slate-50/50 hover:border-slate-300 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 bg-slate-200 text-slate-900 rounded-md">
                            Opsi Khotbah #{idx + 1}
                          </span>
                          <span className="text-xs font-medium text-slate-600">
                            {theme.targetCategory}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-950 mt-2">
                          {theme.title}
                        </h3>
                        <p className="text-xs font-semibold text-slate-700 mt-1">
                          Nats: {theme.bibleVerse}
                        </p>

                        <div className="mt-4 pt-3 border-t border-slate-200">
                          <p className="text-xs font-semibold text-slate-800 mb-2">
                            Garis Besar &amp; Aplikasi:
                          </p>
                          <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                            {theme.outline.map((point, pIdx) => (
                              <li key={pIdx} className="leading-relaxed">
                                {point}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
