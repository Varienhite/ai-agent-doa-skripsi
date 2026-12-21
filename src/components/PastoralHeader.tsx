'use client';

import React from 'react';
import Link from 'next/link';

interface PastoralHeaderProps {
  activePage: 'dashboard' | 'simulator';
  n8nConfigured: boolean | null;
}

/** Shared top navigation header for Dashboard Pastoral and Simulator WhatsApp pages. */
export default function PastoralHeader({ activePage, n8nConfigured }: PastoralHeaderProps) {
  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
            Sistem Analisis Pastoral & Rekomendasi Khotbah
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
            Pastoral AI Agent Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <nav className="inline-flex items-center p-1 rounded-lg bg-neutral-100 border border-neutral-200">
            <Link
              href="/"
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                activePage === 'dashboard'
                  ? 'bg-neutral-950 text-white shadow-xs'
                  : 'text-neutral-700 hover:text-neutral-950'
              }`}
            >
              Dashboard Pastoral
            </Link>
            <Link
              href="/simulator"
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                activePage === 'simulator'
                  ? 'bg-neutral-950 text-white shadow-xs'
                  : 'text-neutral-700 hover:text-neutral-950'
              }`}
            >
              Simulasi WhatsApp
            </Link>
          </nav>

          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-neutral-900 text-white">
            <span
              className={`w-2 h-2 rounded-full ${
                n8nConfigured === false ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
              }`}
            />
            {n8nConfigured === false ? 'n8n Webhook Belum Diset' : 'AI Agent n8n Terhubung'}
          </span>
        </div>
      </div>
    </header>
  );
}
