'use client';

import React from 'react';
import Link from 'next/link';

interface PastoralHeaderProps {
  activePage: 'dashboard' | 'simulator';
  gatewayConnected: boolean | null;
  showSimulatorNav?: boolean;
  autoSync?: boolean;
  onToggleAutoSync?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  lastUpdatedLabel?: string | null;
}

/** Shared header for the Pastoral AI Agent Dashboard (and optional backup simulator route). */
export default function PastoralHeader({
  activePage,
  gatewayConnected,
  showSimulatorNav = false,
  autoSync = false,
  onToggleAutoSync,
  onRefresh,
  refreshing = false,
  lastUpdatedLabel,
}: PastoralHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="w-5 h-5"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m-5-11h10" />
            </svg>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              Sistem Analisis Pastoral &amp; Rekomendasi Khotbah
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
              Pastoral AI Agent Dashboard
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {showSimulatorNav && (
            <nav className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
              <Link
                href="/"
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  activePage === 'dashboard'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Dashboard Pastoral
              </Link>
              <Link
                href="/simulator"
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  activePage === 'simulator'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Simulasi WhatsApp
              </Link>
            </nav>
          )}

          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-900 text-white">
            <span
              className={`w-2 h-2 rounded-full ${
                gatewayConnected === false ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
              }`}
            />
            {gatewayConnected === false ? 'Gateway Menunggu Setup' : 'WhatsApp AI Agent Aktif'}
          </span>

          {onToggleAutoSync && (
            <button
              type="button"
              onClick={onToggleAutoSync}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                autoSync
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Sinkronisasi otomatis setiap 8 detik untuk menangkap pesan WhatsApp baru"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  autoSync ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'
                }`}
              />
              {autoSync ? 'Live Sync: Aktif' : 'Live Sync: Nonaktif'}
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition"
            >
              {refreshing ? 'Memperbarui...' : 'Perbarui Data'}
            </button>
          )}

          {lastUpdatedLabel && (
            <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
              {lastUpdatedLabel}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
