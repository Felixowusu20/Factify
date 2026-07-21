import { generateObject } from 'ai';
import { z } from 'zod';
import { getAiModel, getAiProviderName, getGeminiModelIds, getOpenAiFallbackModel, isAiAvailable } from '@/lib/ai/model';
import { gatherEvidence } from '@/lib/news/search';
import { resolveSourceFromUrl } from '@/lib/sources';
import { prisma } from '@/lib/db';
import { buildCombinedSourceReport } from '@/lib/verification/rule-based-report';
import { appendBottomLine, type FinalVerdict } from '@/lib/verification/bottom-line';
import { toDisplayVerdict } from '@/lib/verification/display-verdict';
import {
  buildFactCheckQuery,
  claimLacksSpecificSupport,
  evidenceExplicitlySupportsClaim,
} from '@/lib/verification/claim-specificity';
import type { EvidenceItem, VerificationReport, VerificationSource } from '@/types';

const verificationSchema = z.object({
  summary: z
    .string()
    .describe(
      'Google AI Overview style opening sentence that includes the True/False finding, e.g. "NASA has not confirmed that humans will live on Mars permanently by 2027; this claim is false."'
    ),
  verdict: z.enum(['True', 'False']),
  confidence: z.number().min(0).max(100),
  riskLevel: z.enum(['Low', 'Medium', 'High', 'Critical']),
  sourceCoverage: z.number().min(0).max(100),
  evidenceStrength: z.number().min(0).max(100),
  aiExplanation: z
    .string()
    .describe(
      '2-5 short paragraphs: why the claim is true/false, what is actually true, and clarifying context (timelines, related real programs, common confusion).'
    ),
  recommendations: z.array(z.string()).min(2).max(6),
  category: z.string(),
  claimSpecificSupportFound: z
    .boolean()
    .describe(
      'true ONLY if evidence explicitly affirms this exact claim (same actors, action, and timeframe). Related topic coverage alone must be false.'
    ),
  supportingSources: z
    .array(
      z.object({
        url: z.string(),
        excerpt: z.string().optional(),
      })
    )
    .max(8),
  clarifyingNews: z
    .array(
      z.object({
        url: z.string().optional(),
        title: z.string(),
        summary: z.string(),
        sourceName: z.string().optional(),
      })
    )
    .max(6),
});

function buildSearchQuery(content: string, mode: string): string {
  const trimmed = content.trim();
  if (mode === 'url') {
    try {
      const url = new URL(trimmed);
      const slug = url.pathname
        .split('/')
        .filter(Boolean)
        .pop()
        ?.replace(/\.[a-z]+$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      return slug && slug.length > 3 ? slug : `${url.hostname} news`;
    } catch {
      return trimmed.slice(0, 200);
    }
  }
  if (mode === 'article') return trimmed.slice(0, 280);
  return trimmed.slice(0, 220);
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isQuotaError(message: string): boolean {
  return /quota|rate.?limit|resource.?exhausted|insufficient_quota/i.test(message);
}

/** Gemini 503 / high demand / temporary unavailable — worth a short retry. */
function isTransientAiError(error: unknown): boolean {
  const message = errorMessage(error);
  const status =
    typeof error === 'object' && error && 'statusCode' in error
      ? Number((error as { statusCode?: number }).statusCode)
      : undefined;
  return (
    status === 503 ||
    status === 429 ||
    /high demand|try again later|unavailable|overloaded|temporarily/i.test(message)
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toVerificationSource(
  item: {
    url: string;
    stance: VerificationSource['stance'];
    excerpt?: string;
    title?: string;
  },
  evidence: EvidenceItem[],
  index: number
): VerificationSource {
  const evidenceItem = evidence.find((e) => e.url.split('?')[0] === item.url.split('?')[0]);
  const { sourceId, category } = resolveSourceFromUrl(item.url || evidenceItem?.url || '');

  return {
    id: `src-${index + 1}`,
    sourceId,
    url: item.url || evidenceItem?.url || '#',
    publishedAt: formatDate(evidenceItem?.publishedAt ?? new Date().toISOString()),
    stance: item.stance,
    category,
    excerpt: item.excerpt ?? item.title ?? evidenceItem?.excerpt,
  };
}

function buildSourcesForVerdict(
  verdict: FinalVerdict,
  analysis: z.infer<typeof verificationSchema>,
  claim: string,
  evidence: EvidenceItem[]
): VerificationSource[] {
  if (verdict === 'True') {
    // Only keep fresh, claim-specific support — never old/related coverage.
    const fromAi = analysis.supportingSources
      .filter((s) => s.url)
      .map((s) => {
        const matched = evidence.find((e) => e.url.split('?')[0] === s.url.split('?')[0]);
        return { source: s, matched };
      })
      .filter(({ matched }) => matched && evidenceExplicitlySupportsClaim(claim, matched))
      .map(({ source }, i) =>
        toVerificationSource(
          { url: source.url, stance: 'Supports Claim', excerpt: source.excerpt },
          evidence,
          i
        )
      );
    return fromAi;
  }

  const fromAi = analysis.clarifyingNews.map((item, i) => {
    const matched = item.url
      ? evidence.find((e) => e.url.split('?')[0] === item.url!.split('?')[0])
      : evidence.find(
          (e) =>
            e.title.toLowerCase().includes(item.title.slice(0, 24).toLowerCase()) ||
            item.title.toLowerCase().includes(e.title.slice(0, 24).toLowerCase())
        );

    return toVerificationSource(
      {
        url: item.url || matched?.url || '#',
        stance: 'Clarifies Context',
        excerpt: item.summary,
        title: item.title,
      },
      evidence,
      i
    );
  });

  if (fromAi.length > 0) return fromAi;

  return evidence.slice(0, 4).map((item, i) =>
    toVerificationSource(
      {
        url: item.url,
        stance: 'Clarifies Context',
        excerpt: item.excerpt || item.title,
        title: item.title,
      },
      evidence,
      i
    )
  );
}

function buildVerificationPrompt(input: {
  claim: string;
  mode: string;
  evidenceContext: string;
  evidenceCount: number;
  provider: string;
}) {
  return `You are Factify, a strict fact-checking assistant powered by ${input.provider}.
Write like a Google AI Overview fact check. Be accurate. Do not confuse related news with proof.

CLAIM (${input.mode}):
${input.claim}

EVIDENCE (${input.evidenceCount} items from live news/search APIs):
${input.evidenceContext || 'No external evidence was retrieved.'}

CRITICAL ACCURACY RULES:
1. Verdict must be exactly "True" or "False".
2. Mark True ONLY when evidence explicitly supports THIS exact claim
   (same actor + same action + same timeframe/details).
3. Related topic coverage is NOT support.
   Example: articles about NASA Mars plans, Artemis, Moon missions, or CHAPEA Mars habitat simulations
   do NOT prove "NASA confirms humans will live on Mars permanently by 2027".
   For that claim, verdict must be False unless an official source explicitly confirms permanent Mars habitation by 2027.
4. If evidence discusses similar programs with different timelines/scope, mark False and put those items in clarifyingNews.
5. Sensational absolute claims ("confirms", "permanently", exact fees like "$5/month", exact months/years) require EXPLICIT matching confirmation. If missing, mark False.
6. Viral platform-fee rumors are usually False. Example: "WhatsApp will start charging users $5 every month from August 2026" is False unless an official WhatsApp/Meta source states that exact fee and date. Related subscription/ad experiments or different prices (e.g. $2.99 WhatsApp Plus) are clarifying context, NOT support.
7. NEVER treat old news, outdated articles, or previously circulating rumors as supportingSources.
   Only recent evidence that affirms THIS claim can support True. Older related coverage belongs in clarifyingNews for False claims.
8. claimSpecificSupportFound = true only when fresh evidence explicitly affirms the exact claim details; otherwise false.
9. If verdict is True:
   - supportingSources = only fresh evidence URLs that explicitly back the claim
   - clarifyingNews = []
10. If verdict is False:
   - supportingSources = [] (never keep old/related articles as support)
   - clarifyingNews = 2-5 related REAL items that explain the truth/context (prefer evidence URLs)
11. summary style examples:
   - False: "WhatsApp has not announced a \$5 monthly fee starting August 2026; this claim is false."
   - True: "Multiple trusted outlets confirm the reported event; this claim is true."
12. aiExplanation: short overview explaining the finding and what is actually happening.
13. confidence/sourceCoverage/evidenceStrength are integers 0-100.
14. Do not invent quotes. Prefer mainstream/government/official sources when present.`;
}

/**
 * Never promote True unless the model found claim-specific support.
 * This prevents related Mars/NASA coverage from flipping False claims to True.
 */
function finalizeVerdict(
  analysis: z.infer<typeof verificationSchema>,
  claim: string,
  evidence: EvidenceItem[]
): FinalVerdict {
  if (analysis.verdict === 'True' && analysis.claimSpecificSupportFound === false) {
    return 'False';
  }
  if (
    analysis.verdict === 'True' &&
    analysis.supportingSources.length === 0 &&
    analysis.clarifyingNews.length > 0
  ) {
    return 'False';
  }
  // Hard safety net: fee/date rumors with no exact-matching evidence stay False
  if (analysis.verdict === 'True' && claimLacksSpecificSupport(claim, evidence)) {
    return 'False';
  }
  // Old / loosely related evidence must not flip a claim to True
  if (analysis.verdict === 'True') {
    const freshSupport = evidence.filter((item) => evidenceExplicitlySupportsClaim(claim, item));
    if (freshSupport.length === 0) return 'False';
  }
  return analysis.verdict;
}

async function persistReport(
  report: Omit<VerificationReport, 'id' | 'createdAt'>,
  mode: string
): Promise<VerificationReport> {
  const saved = await prisma.verificationReport.create({
    data: {
      ...report,
      mode,
      recommendations: report.recommendations as object,
      sources: report.sources as object,
    },
  });
  return {
    ...report,
    id: saved.id,
    createdAt: formatDate(saved.createdAt.toISOString()),
  };
}

export async function verifyClaim(content: string, mode: string): Promise<VerificationReport> {
  const claim = content.trim();
  const searchQuery = buildSearchQuery(claim, mode);

  // Dual search: claim itself + fact-check phrasing for better debunk/context hits
  const [primaryEvidence, factCheckEvidence] = await Promise.all([
    gatherEvidence(searchQuery),
    gatherEvidence(buildFactCheckQuery(searchQuery)),
  ]);

  const byUrl = new Map<string, EvidenceItem>();
  for (const item of [...primaryEvidence, ...factCheckEvidence]) {
    const key = item.url.split('?')[0];
    if (!byUrl.has(key)) byUrl.set(key, item);
  }
  const evidence = Array.from(byUrl.values());
  const provider = getAiProviderName();

  if (!isAiAvailable()) {
    console.warn('[verifyClaim] No AI key configured; combining live sources for conclusion');
    return persistReport(buildCombinedSourceReport(claim, evidence, { reason: 'no-ai' }), mode);
  }

  const evidenceContext = evidence
    .map(
      (item, i) =>
        `[${i + 1}] Title: ${item.title}\nURL: ${item.url}\nSource: ${item.source}\nDate: ${item.publishedAt}\nExcerpt: ${item.excerpt}\nProvider: ${item.provider}`
    )
    .join('\n\n');

  let analysis: z.infer<typeof verificationSchema> | null = null;
  let lastError: unknown;
  let usedQuotaFallback = false;

  try {
    console.info(`[verifyClaim] provider=${provider} evidence=${evidence.length}`);
    if (provider === 'gemini') {
      for (const modelId of getGeminiModelIds()) {
        const attempts = 2;
        for (let attempt = 1; attempt <= attempts; attempt++) {
          try {
            const { object } = await generateObject({
              model: getAiModel(modelId),
              schema: verificationSchema,
              maxRetries: 0,
              prompt: buildVerificationPrompt({
                claim,
                mode,
                evidenceContext,
                evidenceCount: evidence.length,
                provider: 'Google Gemini',
              }),
            });
            analysis = object;
            console.info(`[verifyClaim] gemini model ok: ${modelId}`);
            break;
          } catch (error) {
            lastError = error;
            const message = errorMessage(error);
            if (isQuotaError(message)) {
              usedQuotaFallback = true;
            }
            const retryable = isTransientAiError(error);
            console.warn(
              `[verifyClaim] gemini model failed (${modelId}, attempt ${attempt}/${attempts})${
                retryable && attempt < attempts ? ', retrying…' : ', trying next…'
              }`
            );
            if (retryable && attempt < attempts) {
              await sleep(900 * attempt);
              continue;
            }
            break;
          }
        }
        if (analysis) break;
      }

      // Any Gemini failure (quota, 503 high demand, etc.) → try OpenAI when configured
      if (!analysis) {
        const openaiModel = getOpenAiFallbackModel();
        if (openaiModel) {
          try {
            const { object } = await generateObject({
              model: openaiModel,
              schema: verificationSchema,
              maxRetries: 1,
              prompt: buildVerificationPrompt({
                claim,
                mode,
                evidenceContext,
                evidenceCount: evidence.length,
                provider: 'OpenAI',
              }),
            });
            analysis = object;
            console.info('[verifyClaim] openai fallback ok');
          } catch (error) {
            lastError = error;
            console.warn('[verifyClaim] openai fallback failed');
          }
        }
      }
    } else {
      const { object } = await generateObject({
        model: getAiModel(),
        schema: verificationSchema,
        maxRetries: 1,
        prompt: buildVerificationPrompt({
          claim,
          mode,
          evidenceContext,
          evidenceCount: evidence.length,
          provider: 'OpenAI',
        }),
      });
      analysis = object;
    }
  } catch (error) {
    lastError = error;
    if (isQuotaError(errorMessage(error))) {
      usedQuotaFallback = true;
    }
  }

  if (!analysis) {
    console.error(
      `[verifyClaim] ${provider} unavailable; combining ${evidence.length} sources for conclusion:`,
      lastError
    );
    return persistReport(
      buildCombinedSourceReport(claim, evidence, {
        reason: usedQuotaFallback ? 'quota' : 'ai-error',
      }),
      mode
    );
  }

  let verdict = finalizeVerdict(analysis, claim, evidence);
  let sources = buildSourcesForVerdict(verdict, analysis, claim, evidence);

  // If True but no fresh claim-specific support survived filtering, force False.
  if (verdict === 'True' && sources.length === 0) {
    verdict = 'False';
    sources = buildSourcesForVerdict(verdict, analysis, claim, evidence);
  }

  const aiExplanation = appendBottomLine(analysis.aiExplanation, verdict);

  // Keep overview sentence consistent if we corrected True -> False
  let summary = analysis.summary;
  if (verdict === 'False' && analysis.verdict === 'True') {
    summary = `${claim.replace(/\.$/, '')} is not supported by available evidence; this claim is false.`;
  }

  return persistReport(
    {
      claim,
      summary,
      verdict,
      confidence: analysis.confidence,
      riskLevel: analysis.riskLevel,
      sourceCredibility: analysis.sourceCoverage,
      evidenceStrength: analysis.evidenceStrength,
      aiExplanation,
      recommendations: analysis.recommendations,
      sources,
      category: analysis.category,
    },
    mode
  );
}

export async function getReportById(id: string): Promise<VerificationReport | null> {
  const report = await prisma.verificationReport.findUnique({ where: { id } });
  if (!report) return null;

  return {
    id: report.id,
    claim: report.claim,
    summary: report.summary,
    verdict: toDisplayVerdict(report.verdict),
    confidence: report.confidence,
    riskLevel: report.riskLevel as VerificationReport['riskLevel'],
    sourceCredibility: report.sourceCredibility,
    evidenceStrength: report.evidenceStrength,
    aiExplanation: report.aiExplanation,
    recommendations: report.recommendations as unknown as string[],
    sources: report.sources as unknown as VerificationSource[],
    category: report.category,
    createdAt: formatDate(report.createdAt.toISOString()),
  };
}
