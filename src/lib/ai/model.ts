import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModelV1 } from 'ai';

function getGeminiKey() {
  return (
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    ''
  );
}

function getOpenAiKey() {
  return process.env.OPENAI_API_KEY?.trim() || '';
}

/** True when either Gemini (preferred) or OpenAI is configured. */
export function isAiAvailable(): boolean {
  return Boolean(getGeminiKey() || getOpenAiKey());
}

export function getAiProviderName(): 'gemini' | 'openai' | 'none' {
  if (getGeminiKey()) return 'gemini';
  if (getOpenAiKey()) return 'openai';
  return 'none';
}

const DEFAULT_GEMINI_MODELS = [
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  // flash-latest often hits high-demand 503s; keep last
  'gemini-flash-latest',
] as const;

export function getGeminiModelIds(): string[] {
  const preferred = process.env.AI_MODEL_ID?.trim();
  if (preferred) {
    return [preferred, ...DEFAULT_GEMINI_MODELS.filter((id) => id !== preferred)];
  }
  return [...DEFAULT_GEMINI_MODELS];
}

export function getAiModel(modelId?: string): LanguageModelV1 {
  const geminiKey = getGeminiKey();
  if (geminiKey) {
    const google = createGoogleGenerativeAI({ apiKey: geminiKey });
    return google(modelId || getGeminiModelIds()[0]);
  }

  const openaiKey = getOpenAiKey();
  if (openaiKey) {
    const openai = createOpenAI({ apiKey: openaiKey });
    return openai('gpt-4o-mini', { structuredOutputs: true });
  }

  const openai = createOpenAI({ apiKey: 'missing-key' });
  return openai('gpt-4o-mini', { structuredOutputs: true });
}

/** Prefer Gemini; if every Gemini attempt fails, callers may use this OpenAI fallback. */
export function getOpenAiFallbackModel(): LanguageModelV1 | null {
  const openaiKey = getOpenAiKey();
  if (!openaiKey) return null;
  const openai = createOpenAI({ apiKey: openaiKey });
  return openai('gpt-4o-mini', { structuredOutputs: true });
}

/** @deprecated Prefer getAiModel() so the key is read at request time. */
export const AI_MODEL = getAiModel();
