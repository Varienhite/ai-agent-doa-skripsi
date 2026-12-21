'use client';

import React, { useState, useEffect } from 'react';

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

export default function PastoralAIAgentDashboard() {
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [latestSermon, setLatestSermon] = useState<SermonRecommendation | null>(null);
  const [categoryStats, setCategoryStats] = useState<Record<string, number>>({});
  const [n8nConfigured, setN8nConfigured] = useState<boolean | null>(null);

  // State untuk Simulator Input WhatsApp
  const [waSender, setWaSender] = useState('+6281234567890');
  const [waMessage, setWaMessage] = useState('');
  const [waReply, setWaReply] = useState<string | null>(null);
  const [sendingWa, setSendingWa] = useState(false);
  const [useFallbackMode, setUseFallbackMode] = useState(false);

  // State untuk Generator Khotbah & Loading
  const [generatingSermon, setGeneratingSermon] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  const applyDashboardPayload = (data: {
    prayers?: PrayerRequest[];
    alerts?: EmergencyAlert[];
    latestSermon?: SermonRecommendation | null;
    categoryStats?: Record<string, number>;
    n8nConfigured?: boolean;
  }) => {
    if (data.prayers) setPrayers(data.prayers);
    if (data.alerts) setAlerts(data.alerts);
    if (data.latestSermon !== undefined) setLatestSermon(data.latestSermon);
    if (data.categoryStats) setCategoryStats(data.categoryStats);
    if (typeof data.n8nConfigured === 'boolean') setN8nConfigured(data.n8nConfigured);
  };

  const refreshDashboardData = async () => {
    try {
      const res = await fetch('/api/dashboard');
      const data = await res.json();
      applyDashboardPayload(data);
    } catch (err) {
      console.error('Gagal memuat data dashboard:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    const loadInitialDashboard = async () => {
      try {
        const res = await fetch('/api/dashboard');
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
  }, []);

  // Kirim simulasi pesan WA ke Webhook n8n (atau fallback AI Next.js)
  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waMessage.trim()) return;

    setSendingWa(true);
    setWaReply(null);

    const targetEndpoint = useFallbackMode ? '/api/webhook/whatsapp' : '/api/simulator';

    try {
      const res = await fetch(targetEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: waSender, message: waMessage }),
      });
      const data = await res.json();

      if (data.success) {
        setWaReply(data.replyToWhatsApp);
        setWaMessage('');
        await refreshDashboardData();
      } else {
        const detailText = data.detail ? `\n\nDetail: ${data.detail}` : '';
        alert((data.error || 'Gagal memproses pesan.') + detailText);
      }
    } catch {
      alert('Terjadi kesalahan jaringan saat menghubungi AI Agent.');
    } finally {
      setSendingWa(false);
    }
  };

  // Jalankan AI Agent Analisis Khotbah
  const handleGenerateSermon = async () => {
    setGeneratingSermon(true);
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
        alert(data.error || 'Gagal membuat rekomendasi khotbah.');
      }
    } catch {
      alert('Gagal menghubungi AI Agent Khotbah.');
    } finally {
      setGeneratingSermon(false);
    }
  };

  // Update status alert atau doa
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

  const presetMessages = [
    {
      label: 'Kasus Ekonomi',
      text: 'Shalom tim doa, saya Andi. Tolong doakan usaha warung makan saya yang bulan ini sepi sekali, pemasukan turun drastis sampai bingung bayar kontrakan.',
    },
    {
      label: 'Kasus Kritis (ICU)',
      text: 'Shalom pak pendeta, tolong doakan mama saya Ibu Suryani yang barusan masuk ruang ICU karena serangan jantung mendadak. Kami sekeluarga panik sekali.',
    },
    {
      label: 'Kesehatan Mental',
      text: 'Kak, tolong doakan aku dong. Akhir-akhir ini aku sering overthinking, susah tidur, dan cemas banget mikirin masa depan setelah lulus kuliah.',
    },
  ];

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 font-sans">
      {/* Header */}
      <header className="border-b border-neutral-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
              Sistem Analisis Pastoral & Rekomendasi Khotbah
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
              Pastoral AI Agent Dashboard
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-neutral-900 text-white">
              <span
                className={`w-2 h-2 rounded-full ${
                  n8nConfigured === false ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              {n8nConfigured === false
                ? 'n8n Webhook Belum Diset'
                : 'AI Agent n8n Terhubung'}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Banner Peringatan Darurat Pastoral */}
        {alerts.length > 0 && (
          <section className="border-2 border-neutral-950 bg-white rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-950 flex items-center gap-2">
                <span className="px-2 py-0.5 bg-neutral-950 text-white text-xs rounded">
                  DARURAT ({alerts.length})
                </span>
                Peringatan Pendampingan Pastoral Segera
              </h2>
            </div>
            <div className="divide-y divide-neutral-200">
              {alerts.map((alert) => (
                <div key={alert.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-neutral-950">{alert.reason}</p>
                    <p className="text-xs text-neutral-600 mt-1">
                      Ringkasan Anonim: &ldquo;{alert.prayerRequest.anonymizedText}&rdquo;
                    </p>
                  </div>
                  <button
                    onClick={() => handleAction(alert.id, 'RESOLVE_ALERT')}
                    className="shrink-0 px-3.5 py-1.5 text-xs font-semibold border border-neutral-900 text-neutral-900 rounded-lg hover:bg-neutral-900 hover:text-white transition"
                  >
                    Tandai Sudah Ditangani
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Grid Utama: Simulator WA (Kiri) + Statistik & Daftar Doa (Kanan) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Kolom Kiri: Simulator Webhook WhatsApp */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-neutral-950">
                Simulasi Pesan Masuk WhatsApp
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Uji bagaimana AI Agent menyensor identitas, mengklasifikasi kategori, dan menentukan urgensi secara otomatis.
              </p>

              {/* Preset Cepat untuk Demo Sidang */}
              <div className="mt-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Contoh Pesan Cepat:
                </span>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {presetMessages.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setWaMessage(preset.text)}
                      className="text-xs px-2.5 py-1 rounded border border-neutral-300 bg-neutral-50 hover:bg-neutral-200 text-neutral-800 transition"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSendWhatsApp} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Nomor Pengirim (Akan di-Hash SHA-256)
                  </label>
                  <input
                    type="text"
                    value={waSender}
                    onChange={(e) => setWaSender(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-neutral-950 bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-neutral-900"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Isi Permohonan Doa Jemaat
                  </label>
                  <textarea
                    rows={4}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder="Ketik permohonan doa jemaat (boleh mencantumkan nama untuk menguji fitur anonimisasi)..."
                    className="w-full px-3 py-2 text-sm text-neutral-950 bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-neutral-900"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingWa}
                  className="w-full py-2.5 px-4 bg-neutral-950 text-white text-sm font-semibold rounded-lg hover:bg-neutral-800 disabled:opacity-50 transition"
                >
                  {sendingWa
                    ? 'AI Agent Sedang Memproses...'
                    : useFallbackMode
                      ? 'Kirim ke AI Agent Lokal (Cadangan)'
                      : 'Kirim ke Webhook AI Agent n8n'}
                </button>

                <label className="flex items-center gap-2 text-xs text-neutral-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useFallbackMode}
                    onChange={(e) => setUseFallbackMode(e.target.checked)}
                    className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
                  />
                  Gunakan mode cadangan AI Next.js (tanpa lewat n8n)
                </label>

                {!useFallbackMode && n8nConfigured === false && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Environment <code>N8N_WEBHOOK_URL</code> belum diset di server (.env / Vercel). Isi URL Webhook n8n atau centang mode cadangan di atas untuk tes langsung.
                  </p>
                )}
              </form>

              {/* Balasan Otomatis ke WhatsApp */}
              {waReply && (
                <div className="mt-5 p-4 rounded-lg bg-neutral-100 border border-neutral-300">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    Balasan Otomatis Terkirim ke WA Jemaat:
                  </p>
                  <p className="text-sm text-neutral-900 mt-1.5 leading-relaxed">
                    &ldquo;{waReply}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Statistik Kategori */}
            <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-neutral-950 mb-4">
                Distribusi Pergumulan Jemaat
              </h2>
              <div className="space-y-3">
                {Object.entries(categoryStats).map(([category, count]) => {
                  const total = prayers.length || 1;
                  const percentage = Math.round((count / total) * 100);
                  return (
                    <div key={category}>
                      <div className="flex justify-between text-xs font-medium text-neutral-800 mb-1">
                        <span>{category}</span>
                        <span>
                          {count} doa ({prayers.length > 0 ? percentage : 0}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-neutral-900 transition-all duration-500"
                          style={{ width: `${prayers.length > 0 ? percentage : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Data Permohonan Doa Teranonimkan */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm h-full flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-neutral-950">
                    Log Permohonan Doa Teranonimkan ({prayers.length})
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Identitas asli jemaat otomatis dihapus oleh AI Agent sebelum masuk ke database.
                  </p>
                </div>
              </div>

              {loadingData ? (
                <p className="text-sm text-neutral-500 py-10 text-center">Memuat data...</p>
              ) : prayers.length === 0 ? (
                <div className="border border-dashed border-neutral-300 rounded-lg p-10 text-center my-auto">
                  <p className="text-sm font-medium text-neutral-700">Belum ada permohonan doa masuk.</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Gunakan panel Simulasi WhatsApp di sebelah kiri untuk menguji AI Agent.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 overflow-y-auto max-h-[540px] pr-1">
                  {prayers.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 border border-neutral-200 rounded-lg hover:border-neutral-400 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 text-xs font-semibold bg-neutral-900 text-white rounded">
                            {item.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded border ${
                              item.urgency === 'Kritis'
                                ? 'border-neutral-950 bg-neutral-200 text-neutral-950'
                                : 'border-neutral-300 text-neutral-700'
                            }`}
                          >
                            Urgensi: {item.urgency}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-neutral-400">
                          ID Hash: {item.senderHash}
                        </span>
                      </div>

                      <p className="text-sm text-neutral-900 leading-relaxed">
                        {item.anonymizedText}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-neutral-100 flex items-center justify-between text-xs">
                        <span className="text-neutral-500">
                          {new Date(item.createdAt).toLocaleString('id-ID')}
                        </span>
                        {item.status === 'BELUM_DIDOAKAN' ? (
                          <button
                            onClick={() => handleAction(item.id, 'MARK_PRAYED')}
                            className="font-semibold text-neutral-900 underline hover:text-neutral-600"
                          >
                            Tandai Sudah Didoakan
                          </button>
                        ) : (
                          <span className="text-neutral-500 font-medium">✓ Sudah Didoakan</span>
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
        <section className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-200">
            <div>
              <h2 className="text-lg font-bold text-neutral-950">
                Rekomendasi Tema Khotbah Pastoral
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                AI Agent menganalisis seluruh agregasi pergumulan jemaat untuk merumuskan arah khotbah Minggu.
              </p>
            </div>
            <button
              onClick={handleGenerateSermon}
              disabled={generatingSermon || prayers.length === 0}
              className="px-5 py-2.5 bg-neutral-950 text-white text-sm font-semibold rounded-lg hover:bg-neutral-800 disabled:opacity-50 transition shrink-0"
            >
              {generatingSermon
                ? 'Menganalisis Kebutuhan Jemaat...'
                : 'Generate Rekomendasi Khotbah Baru'}
            </button>
          </div>

          {!latestSermon ? (
            <div className="py-12 text-center">
              <p className="text-sm text-neutral-600">
                Belum ada hasil analisis khotbah. Masukkan minimal 1-3 permohonan doa lalu klik tombol{' '}
                <strong>Generate Rekomendasi Khotbah Baru</strong>.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {/* Ringkasan Tren */}
              <div className="p-4 bg-neutral-100 border border-neutral-200 rounded-lg">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-neutral-700 mb-2">
                  <span>Periode: {latestSermon.periodLabel}</span>
                  <span>•</span>
                  <span>Total Data Dianalisis: {latestSermon.totalPrayers} Doa</span>
                  <span>•</span>
                  <span>Kategori Dominan: {latestSermon.dominantCategory}</span>
                </div>
                <p className="text-sm text-neutral-900 leading-relaxed">
                  {latestSermon.trendSummary}
                </p>
              </div>

              {/* 3 Kartu Usulan Tema Khotbah */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {Array.isArray(latestSermon.suggestedThemes) &&
                  latestSermon.suggestedThemes.map((theme, idx) => (
                    <div
                      key={idx}
                      className="border border-neutral-300 rounded-xl p-5 flex flex-col justify-between bg-neutral-50/50"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 bg-neutral-200 text-neutral-900 rounded">
                            Opsi Khotbah #{idx + 1}
                          </span>
                          <span className="text-xs font-medium text-neutral-600">
                            {theme.targetCategory}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-neutral-950 mt-2">
                          {theme.title}
                        </h3>
                        <p className="text-xs font-semibold text-neutral-700 mt-1">
                          Nats: {theme.bibleVerse}
                        </p>

                        <div className="mt-4 pt-3 border-t border-neutral-200">
                          <p className="text-xs font-semibold text-neutral-800 mb-2">
                            Garis Besar & Aplikasi:
                          </p>
                          <ul className="space-y-1.5 text-xs text-neutral-700 list-disc pl-4">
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