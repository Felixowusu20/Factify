import { createGoogleGenerativeAI, type GoogleGenerativeAIProvider } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModelV1 } from 'ai';

let geminiClient: GoogleGenerativeAIProvider | null = null;
let geminiClientKeyFingerprint: string | null = null;

/**
 * Reads the Gemini API key.
 * Primary (required for Gemini): GOOGLE_GENERATIVE_AI_API_KEY
 * Optional alias: GEMINI_API_KEY
 */
export function getGeminiKey(): string {
  const primary = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || '';
  if (primary) return primary;
  return process.env.GEMINI_API_KEY?.trim() || '';
}

/** Short non-secret fingerprint so logs can confirm which key source is active. */
export function getGeminiKeySource(): 'GOOGLE_GENERATIVE_AI_API_KEY' | 'GEMINI_API_KEY' | 'none' {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) return 'GOOGLE_GENERATIVE_AI_API_KEY';
  if (process.env.GEMINI_API_KEY?.trim()) return 'GEMINI_API_KEY';
  return 'none';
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

/**
 * Single Gemini model used by Factify.
 * gemini-flash-latest is the working free-tier model for current Google AI keys.
 * Override with AI_MODEL_ID when needed.
 */
const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

/** Returns the one Gemini model Factify uses for verification. */
export function getGeminiModelId(): string {
  return process.env.AI_MODEL_ID?.trim() || DEFAULT_GEMINI_MODEL;
}

function keyFingerprint(key: string): string {
  return `${key.slice(0, 4)}…${key.slice(-4)} (len=${key.length})`;
}

/**
 * Reusable singleton Gemini provider backed by GOOGLE_GENERATIVE_AI_API_KEY.
 * Recreates the client if the env key changes (e.g. after restart with a new key).
 */
export function getGeminiClient(): GoogleGenerativeAIProvider {
  const geminiKey = getGeminiKey();
  if (!geminiKey) {
    throw new Error(
      'GOOGLE_GENERATIVE_AI_API_KEY is missing. Set it in your .env file (Google AI Studio API key).'
    );
  }

  const fingerprint = keyFingerprint(geminiKey);
  if (geminiClient && geminiClientKeyFingerprint === fingerprint) {
    return geminiClient;
  }

  // Keep the official AI SDK env name populated so the Google provider always sees it.
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = geminiKey;
  }

  geminiClient = createGoogleGenerativeAI({ apiKey: geminiKey });
  geminiClientKeyFingerprint = fingerprint;

  console.info(
    `[gemini] client ready keySource=${getGeminiKeySource()} key=${fingerprint} model=${getGeminiModelId()}`
  );

  return geminiClient;
}

/** Language model bound to GOOGLE_GENERATIVE_AI_API_KEY + the single configured Gemini model. */
export function getGeminiLanguageModel(modelId?: string): LanguageModelV1 {
  return getGeminiClient()(modelId || getGeminiModelId());
}

export function getAiModel(modelId?: string): LanguageModelV1 {
  if (getGeminiKey()) {
    return getGeminiLanguageModel(modelId);
  }

  const openaiKey = getOpenAiKey();
  if (openaiKey) {
    const openai = createOpenAI({ apiKey: openaiKey });
    return openai('gpt-4o-mini', { structuredOutputs: true });
  }

  const openai = createOpenAI({ apiKey: 'missing-key' });
  return openai('gpt-4o-mini', { structuredOutputs: true });
}

/** Prefer Gemini; if Gemini fails, callers may use this OpenAI fallback when configured. */
export function getOpenAiFallbackModel(): LanguageModelV1 | null {
  const openaiKey = getOpenAiKey();
  if (!openaiKey) return null;
  const openai = createOpenAI({ apiKey: openaiKey });
  return openai('gpt-4o-mini', { structuredOutputs: true });
}
