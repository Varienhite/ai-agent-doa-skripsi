export interface SendFonnteInput {
  target: string;
  message: string;
  inboxid?: string;
}

export interface SendFonnteResult {
  sent: boolean;
  reason?: string;
}

/** Send a WhatsApp reply message via Fonnte API when FONNTE_TOKEN is configured. */
export async function sendFonnteMessage(input: SendFonnteInput): Promise<SendFonnteResult> {
  const token = process.env.FONNTE_TOKEN?.trim();
  if (!token) {
    return { sent: false, reason: 'FONNTE_TOKEN belum dikonfigurasi.' };
  }

  const target = input.target.trim();
  const message = input.message.trim();
  if (!target || !message) {
    return { sent: false, reason: 'Target atau isi pesan Fonnte kosong.' };
  }

  try {
    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
      },
      body: JSON.stringify({
        target,
        message,
        ...(input.inboxid ? { inboxid: input.inboxid } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Fonnte Send Error:', response.status, errText);
      return { sent: false, reason: `HTTP ${response.status}` };
    }

    const result = (await response.json().catch(() => null)) as {
      status?: boolean;
      reason?: string;
    } | null;

    if (result && result.status === false) {
      return { sent: false, reason: result.reason || 'Fonnte menolak pengiriman.' };
    }

    return { sent: true };
  } catch (error: unknown) {
    console.error('Fonnte Request Error:', error);
    return {
      sent: false,
      reason: error instanceof Error ? error.message : 'Gagal menghubungi API Fonnte.',
    };
  }
}
