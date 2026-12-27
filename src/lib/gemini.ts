import { ApiError, GoogleGenAI, type GenerateContentParameters } from '@google/genai';

export const PRIMARY_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_FALLBACK_MODELS = [
  PRIMARY_GEMINI_MODEL,
  'gemini-3.5-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

/** Detect transient Gemini errors (rate limit / high demand 503) worth retrying on a fallback model. */
export function isTransientGeminiError(error: unknown): boolean {
  if (error instanceof ApiError && TRANSIENT_STATUS_CODES.has(error.status)) {
    return true;
  }

  const message = error instanceof Error ? error.message : String(error ?? '');
  return /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(
    message
  );
}

/** Call Gemini generateContent with automatic model fallback on transient 429/5xx errors. */
export async function generateContentWithFallback(
  params: Omit<GenerateContentParameters, 'model'> & { model?: string }
) {
  const ai = getGeminiClient();
  const preferredModel = params.model || PRIMARY_GEMINI_MODEL;
  const modelsToTry = Array.from(new Set([preferredModel, ...GEMINI_FALLBACK_MODELS]));

  let lastError: unknown;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    try {
      const response = await ai.models.generateContent({
        ...params,
        model,
      });
      return { response, modelUsed: model };
    } catch (error: unknown) {
      lastError = error;
      const hasNextModel = i < modelsToTry.length - 1;
      if (!hasNextModel || !isTransientGeminiError(error)) {
        throw error;
      }
      console.warn(`Model ${model} mengalami gangguan sementara, beralih ke fallback berikutnya.`);
    }
  }

  throw lastError;
}
