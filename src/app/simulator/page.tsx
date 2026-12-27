'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import PastoralHeader from '@/components/PastoralHeader';

interface ChatTranscriptItem {
  id: string;
  sender: string;
  outgoingMessage: string;
  replyMessage: string;
  mode: 'n8n' | 'fallback';
  timestamp: string;
}

const PRESET_MESSAGES = [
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

export default function WhatsAppSimulatorPage() {
  const [n8nConfigured, setN8nConfigured] = useState<boolean | null>(null);
  const [waSender, setWaSender] = useState('+6281234567890');
  const [waMessage, setWaMessage] = useState('');
  const [sendingWa, setSendingWa] = useState(false);
  const [useFallbackMode, setUseFallbackMode] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatTranscriptItem[]>([]);

  useEffect(() => {
    let ignore = false;

    const loadStatus = async () => {
      try {
        const res = await fetch('/api/simulator');
        const data = await res.json();
        if (!ignore && typeof data.n8nConfigured === 'boolean') {
          setN8nConfigured(data.n8nConfigured);
        }
      } catch (err) {
        console.error('Gagal memeriksa status n8n:', err);
      }
    };

    void loadStatus();
    return () => {
      ignore = true;
    };
  }, []);

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = waMessage.trim();
    if (!trimmedMessage) return;

    setSendingWa(true);
    const targetEndpoint = useFallbackMode ? '/api/webhook/whatsapp' : '/api/simulator';

    try {
      const res = await fetch(targetEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: waSender, message: trimmedMessage }),
      });
      const data = await res.json();

      if (data.success) {
        setChatHistory((prev) => [
          {
            id: `${Date.now()}`,
            sender: waSender,
            outgoingMessage: trimmedMessage,
            replyMessage: data.replyToWhatsApp,
            mode: useFallbackMode ? 'fallback' : 'n8n',
            timestamp: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          ...prev,
        ]);
        setWaMessage('');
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

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 font-sans">
      <PastoralHeader
        activePage="simulator"
        gatewayConnected={n8nConfigured}
        showSimulatorNav
      />

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Kolom Kiri: Form Pengirim Pesan Jemaat */}
          <section className="lg:col-span-5">
            <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-neutral-950">
                    Simulasi Pesan Masuk WhatsApp
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Halaman ini bertindak sebagai perangkat WhatsApp jemaat yang mengirim permohonan doa ke AI Agent n8n.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Contoh Pesan Cepat:
                </span>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {PRESET_MESSAGES.map((preset, idx) => (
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

              <form onSubmit={handleSendWhatsApp} className="mt-5 space-y-4">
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
                    rows={5}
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
            </div>
          </section>

          {/* Kolom Kanan: Pratinjau Balasan WhatsApp & Navigasi ke Dashboard */}
          <section className="lg:col-span-7">
            <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm h-full flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
                <div>
                  <h2 className="text-base font-bold text-neutral-950">
                    Pratinjau Percakapan WhatsApp Jemaat
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Menampilkan pesan yang dikirim dan balasan otomatis dari AI Agent pada sesi ini.
                  </p>
                </div>
                <Link
                  href="/"
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white transition"
                >
                  Lihat Hasil di Dashboard →
                </Link>
              </div>

              {chatHistory.length === 0 ? (
                <div className="border border-dashed border-neutral-300 rounded-lg p-10 text-center my-auto mt-6">
                  <p className="text-sm font-medium text-neutral-700">
                    Belum ada simulasi percakapan di sesi ini.
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Pilih contoh pesan cepat di sebelah kiri lalu kirim untuk melihat balasan otomatis dari AI Agent n8n.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-5 overflow-y-auto max-h-[540px] pr-1">
                  {chatHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3"
                    >
                      <div className="flex items-center justify-between text-[11px] text-neutral-500">
                        <span className="font-mono">Pengirim: {item.sender}</span>
                        <span>
                          {item.timestamp} • {item.mode === 'n8n' ? 'via n8n AI Agent' : 'via Fallback Next.js'}
                        </span>
                      </div>

                      {/* Bubble Jemaat */}
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-xl rounded-tr-xs bg-neutral-900 text-white px-4 py-2.5 text-sm leading-relaxed">
                          {item.outgoingMessage}
                        </div>
                      </div>

                      {/* Bubble Balasan AI Agent */}
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-xl rounded-tl-xs bg-white border border-neutral-300 text-neutral-900 px-4 py-2.5 text-sm leading-relaxed shadow-2xs">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                            Balasan Otomatis Tim Pastoral
                          </p>
                          {item.replyMessage}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
