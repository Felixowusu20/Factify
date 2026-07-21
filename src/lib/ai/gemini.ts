import { generateObject, type LanguageModelV1 } from 'ai';
import {
  getGeminiKey,
  getGeminiKeySource,
  getGeminiLanguageModel,
  getGeminiModelId,
} from '@/lib/ai/model';

const DEFAULT_CONCURRENCY = 1;
const DEFAULT_REQUEST_DELAY_MS = 6000;
const DEFAULT_TIMEOUT_MS = 30000;
const RETRY_DELAYS_MS = [0, 2000, 4000, 8000] as const;

type JsonRecord = Record<string, unknown>;

export interface GeminiExecutionContext {
  operationName: string;
  prompt: string;
  schema: unknown;
}

export interface GeminiStructuredError {
  code:
    | 'GEMINI_CONFIG_MISSING'
    | 'GEMINI_RATE_LIMITED'
    | 'GEMINI_UNAVAILABLE'
    | 'GEMINI_TIMEOUT'
    | 'GEMINI_NETWORK'
    | 'GEMINI_INVALID_RESPONSE'
    | 'GEMINI_INTERNAL';
  message: string;
  retryable: boolean;
  statusCode?: number;
}

export class GeminiRequestError extends Error {
  readonly details: GeminiStructuredError;

  constructor(details: GeminiStructuredError) {
    super(details.message);
    this.name = 'GeminiRequestError';
    this.details = details;
  }
}

interface QueueTask<T> {
  id: number;
  label: string;
  enqueuedAt: number;
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

/**
 * Lightweight scheduler that limits Gemini concurrency and enforces a delay
 * between request starts so free-tier RPM limits are less likely to be exceeded.
 */
class GeminiRequestScheduler {
  private readonly queue: Array<QueueTask<unknown>> = [];
  private activeCount = 0;
  private nextTaskId = 1;
  private lastStartedAt = 0;
  private pumping = false;

  constructor(
    private readonly concurrency: number,
    private readonly minDelayMs: number
  ) {}

  enqueue<T>(label: string, run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const task: QueueTask<T> = {
        id: this.nextTaskId++,
        label,
        enqueuedAt: Date.now(),
        run,
        resolve,
        reject,
      };

      this.queue.push(task as QueueTask<unknown>);
      const queuePosition = this.queue.length;
      console.info(`[gemini] queued ${label} position=${queuePosition}`);
      void this.pump();
    });
  }

  private async pump() {
    if (this.pumping) return;
    this.pumping = true;

    try {
      while (this.activeCount < this.concurrency && this.queue.length > 0) {
        const task = this.queue.shift();
        if (!task) break;

        const now = Date.now();
        const waitForDelay = Math.max(0, this.minDelayMs - (now - this.lastStartedAt));
        const queueWaitMs = now - task.enqueuedAt + waitForDelay;
        if (waitForDelay > 0) {
          await sleep(waitForDelay);
        }

        this.lastStartedAt = Date.now();
        this.activeCount += 1;
        console.info(
          `[gemini] starting ${task.label} queueWaitMs=${queueWaitMs} active=${this.activeCount}`
        );

        void this.executeTask(task);
      }
    } finally {
      this.pumping = false;
      if (this.activeCount < this.concurrency && this.queue.length > 0) {
        void this.pump();
      }
    }
  }

  private async executeTask(task: QueueTask<unknown>) {
    try {
      const result = await task.run();
      task.resolve(result);
    } catch (error) {
      task.reject(error);
    } finally {
      this.activeCount = Math.max(0, this.activeCount - 1);
      void this.pump();
    }
  }
}

const scheduler = new GeminiRequestScheduler(
  readPositiveInteger('GEMINI_CONCURRENCY', DEFAULT_CONCURRENCY),
  readPositiveInteger('GEMINI_REQUEST_DELAY_MS', DEFAULT_REQUEST_DELAY_MS)
);

const inflightRequests = new Map<string, Promise<unknown>>();

function readPositiveInteger(envName: string, fallback: number): number {
  const raw = process.env[envName]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function getGeminiTimeoutMs(): number {
  return readPositiveInteger('GEMINI_TIMEOUT_MS', DEFAULT_TIMEOUT_MS);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function errorStatusCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) return undefined;
  const statusCode = Number((error as { statusCode?: number }).statusCode);
  return Number.isFinite(statusCode) ? statusCode : undefined;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function isRetryableGeminiError(error: unknown): boolean {
  const statusCode = errorStatusCode(error);
  const message = errorMessage(error);
  return (
    statusCode === 429 ||
    statusCode === 503 ||
    statusCode === 500 ||
    /too many requests|rate.?limit|resource.?exhausted|high demand|service unavailable|temporarily unavailable|network|fetch failed|econnreset|etimedout|socket hang up/i.test(
      message
    )
  );
}

function sanitizeGeminiError(error: unknown): GeminiStructuredError {
  const statusCode = errorStatusCode(error);
  const message = errorMessage(error);

  if (isAbortError(error)) {
    return {
      code: 'GEMINI_TIMEOUT',
      message: 'Gemini took too long to respond. Please try again in a moment.',
      retryable: true,
      statusCode,
    };
  }

  if (statusCode === 429 || /too many requests|rate.?limit|resource.?exhausted/i.test(message)) {
    return {
      code: 'GEMINI_RATE_LIMITED',
      message: 'Gemini is currently rate limited. Please try again shortly.',
      retryable: true,
      statusCode: statusCode ?? 429,
    };
  }

  if (statusCode === 503 || /service unavailable|high demand|temporarily unavailable/i.test(message)) {
    return {
      code: 'GEMINI_UNAVAILABLE',
      message: 'Gemini is temporarily unavailable. Please try again shortly.',
      retryable: true,
      statusCode: statusCode ?? 503,
    };
  }

  if (statusCode === 500) {
    return {
      code: 'GEMINI_INTERNAL',
      message: 'Gemini returned a temporary server error. Please try again shortly.',
      retryable: true,
      statusCode,
    };
  }

  if (/network|fetch failed|econnreset|etimedout|socket hang up/i.test(message)) {
    return {
      code: 'GEMINI_NETWORK',
      message: 'A temporary network error occurred while contacting Gemini.',
      retryable: true,
      statusCode,
    };
  }

  if (/invalid|schema|json|response/i.test(message)) {
    return {
      code: 'GEMINI_INVALID_RESPONSE',
      message: 'Gemini returned an invalid response for this verification request.',
      retryable: false,
      statusCode,
    };
  }

  return {
    code: 'GEMINI_INTERNAL',
    message: 'Gemini verification failed due to a temporary error.',
    retryable: isRetryableGeminiError(error),
    statusCode,
  };
}

function createCacheKey(input: GeminiExecutionContext): string {
  return JSON.stringify({
    operationName: input.operationName,
    prompt: input.prompt,
  });
}

/**
 * Executes a Gemini structured-output request with queuing, retries, timeout
 * protection, and in-flight deduplication.
 */
export async function executeGeminiObject<T extends JsonRecord>(
  input: GeminiExecutionContext
): Promise<T> {
  const geminiKey = getGeminiKey();
  if (!geminiKey) {
    throw new GeminiRequestError({
      code: 'GEMINI_CONFIG_MISSING',
      message:
        'GOOGLE_GENERATIVE_AI_API_KEY is missing. Add your Google AI Studio key to .env before verifying claims.',
      retryable: false,
    });
  }

  const operationStartedAt = Date.now();
  const modelId = getGeminiModelId();
  console.info(
    `[gemini] verification started operation=${input.operationName} keySource=${getGeminiKeySource()} model=${modelId}`
  );

  const cacheKey = createCacheKey(input);
  const cached = inflightRequests.get(cacheKey) as Promise<T> | undefined;
  if (cached) {
    console.info(`[gemini] cache hit operation=${input.operationName}`);
    return cached;
  }

  console.info(`[gemini] cache miss operation=${input.operationName}`);

  const operationPromise = scheduler.enqueue<T>(`${input.operationName}:${modelId}`, async () => {
    const modelStartedAt = Date.now();
    // Always build the model from GOOGLE_GENERATIVE_AI_API_KEY via the singleton client.
    const model = getGeminiLanguageModel(modelId) as LanguageModelV1;
    let lastStructuredError: GeminiStructuredError | null = null;

    for (let index = 0; index < RETRY_DELAYS_MS.length; index += 1) {
      const attempt = index + 1;
      const retryDelayMs = RETRY_DELAYS_MS[index];
      console.info(`[gemini] api request attempt=${attempt} model=${modelId}`);

      if (retryDelayMs > 0) {
        console.info(`[gemini] retry attempt=${attempt} model=${modelId} delayMs=${retryDelayMs}`);
        await sleep(retryDelayMs);
      }

      try {
        const timeoutMs = getGeminiTimeoutMs();
        const result = await generateObject({
          model,
          schema: input.schema as never,
          maxRetries: 0,
          prompt: input.prompt,
          abortSignal: AbortSignal.timeout(timeoutMs),
        });

        console.info(
          `[gemini] verification completed model=${modelId} attempt=${attempt} totalMs=${
            Date.now() - modelStartedAt
          }`
        );
        return result.object as T;
      } catch (error) {
        const structuredError = sanitizeGeminiError(error);
        lastStructuredError = structuredError;

        if (structuredError.code === 'GEMINI_TIMEOUT') {
          console.warn(`[gemini] timeout model=${modelId} attempt=${attempt}`);
        }
        if (structuredError.code === 'GEMINI_RATE_LIMITED') {
          console.warn(`[gemini] 429 received model=${modelId} attempt=${attempt}`);
        }
        if (structuredError.code === 'GEMINI_UNAVAILABLE') {
          console.warn(`[gemini] 503 received model=${modelId} attempt=${attempt}`);
        }

        if (!structuredError.retryable || attempt >= RETRY_DELAYS_MS.length) {
          throw new GeminiRequestError(structuredError);
        }
      }
    }

    throw new GeminiRequestError(
      lastStructuredError ?? {
        code: 'GEMINI_INTERNAL',
        message: 'Gemini verification failed due to a temporary error.',
        retryable: false,
      }
    );
  });

  inflightRequests.set(cacheKey, operationPromise);

  try {
    const result = await operationPromise;
    console.info(
      `[gemini] total execution time operation=${input.operationName} totalMs=${
        Date.now() - operationStartedAt
      }`
    );
    return result;
  } catch (error) {
    console.warn(
      `[gemini] total execution time operation=${input.operationName} totalMs=${
        Date.now() - operationStartedAt
      } success=false`
    );
    throw error;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}
