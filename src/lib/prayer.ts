import crypto from 'crypto';
import { prisma } from '@/lib/prisma';

export const PRAYER_CATEGORIES = [
  'Ekonomi',
  'Kesehatan',
  'Keluarga',
  'Pekerjaan',
  'Kesehatan Mental',
] as const;

export const PRAYER_URGENCIES = ['Rendah', 'Sedang', 'Kritis'] as const;

export type PrayerUrgency = (typeof PRAYER_URGENCIES)[number];

export const DEFAULT_WHATSAPP_REPLY =
  'Shalom, permohonan doa Anda telah kami terima dan dicatat untuk didoakan tim pastoral.';

const URGENCY_ALIASES: Record<string, PrayerUrgency> = {
  rendah: 'Rendah',
  low: 'Rendah',
  sedang: 'Sedang',
  medium: 'Sedang',
  normal: 'Sedang',
  kritis: 'Kritis',
  critical: 'Kritis',
  darurat: 'Kritis',
  high: 'Kritis',
  tinggi: 'Kritis',
};

/** Hash WhatsApp phone number with SHA-256 (16 hex chars) so raw numbers are never persisted. */
export function hashPhoneNumber(phone: string): string {
  const normalized = phone.trim() || 'unknown-sender';
  return crypto.createHash('sha256').update(normalized).digest('hex').substring(0, 16);
}

/** Normalize category names to match the canonical dashboard categories when possible. */
export function normalizeCategory(value: unknown): string {
  if (typeof value !== 'string') return 'Lainnya';
  const trimmed = value.trim();
  if (!trimmed) return 'Lainnya';

  const matched = PRAYER_CATEGORIES.find(
    (category) => category.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? trimmed;
}

/** Normalize urgency values into Rendah, Sedang, or Kritis. */
export function normalizeUrgency(value: unknown): PrayerUrgency {
  if (typeof value !== 'string') return 'Sedang';
  const key = value.trim().toLowerCase();
  return URGENCY_ALIASES[key] ?? 'Sedang';
}

/** Extract a safe error message from an unknown thrown value. */
export function getErrorMessage(error: unknown, fallback = 'Terjadi kesalahan pada server.'): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export interface SavePrayerInput {
  sender: string;
  category: string;
  urgency: PrayerUrgency;
  anonymizedText: string;
  isEmergency?: boolean;
  emergencyReason?: string | null;
}

/** Persist an anonymized prayer request and an optional emergency alert in one transaction. */
export async function savePrayerWithOptionalAlert(input: SavePrayerInput) {
  const senderHash = hashPhoneNumber(input.sender);
  const trimmedReason = input.emergencyReason?.trim() || '';
  const shouldAlert =
    input.isEmergency === true ||
    (input.isEmergency !== false && input.urgency === 'Kritis') ||
    trimmedReason.length > 0;

  return prisma.$transaction(async (tx) => {
    const prayer = await tx.prayerRequest.create({
      data: {
        senderHash,
        category: input.category,
        urgency: input.urgency,
        anonymizedText: input.anonymizedText.trim(),
      },
    });

    if (!shouldAlert) {
      return { prayer, alert: null, emergencyTriggered: false };
    }

    const alert = await tx.emergencyAlert.create({
      data: {
        prayerRequestId: prayer.id,
        reason: trimmedReason || 'Terdeteksi permohonan doa dengan tingkat urgensi kritis oleh AI Agent.',
      },
    });

    return { prayer, alert, emergencyTriggered: true };
  });
}
