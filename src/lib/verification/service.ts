import { generateObject } from 'ai';
import { z } from 'zod';
import { getAiModel, getAiProviderName, getOpenAiFallbackModel, isAiAvailable } from '@/lib/ai/model';
import { executeGeminiObject, GeminiRequestError } from '@/lib/ai/gemini';
import { gatherEvidence } from '@/lib/news/search';
import { resolveSourceFromUrl } from '@/lib/sources';
import { prisma } from '@/lib/db';
import { buildCombinedSourceReport } from '@/lib/verification/rule-based-report';
import { appendBottomLine, type FinalVerdict } from '@/lib/verification/bottom-line';
import { toDisplayVerdict } from '@/lib/verification/display-verdict';
import {
  buildFactCheckQuery,
  claimLacksSpecificSupport,
  evidenceCorroboratesClaim,
  evidenceExplicitlySupportsClaim,
  metricsIndicateTrueSupport,
} from '@/lib/verification/claim-specificity';
import type { EvidenceItem, RiskLevel, VerificationReport, VerificationSource } from '@/types';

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
  evidence: EvidenceItem[],
  trustMetrics = false
): VerificationSource[] {
  if (verdict === 'True') {
    // Prefer strict claim-specific support; when metrics already look strong, also keep
    // recognized corroborating outlets so real news is not emptied into a False override.
    const fromAi = analysis.supportingSources
      .filter((s) => s.url)
      .map((s) => {
        const matched = evidence.find((e) => e.url.split('?')[0] === s.url.split('?')[0]);
        return { source: s, matched };
      })
      .filter(({ matched }) => {
        if (!matched) return false;
        if (evidenceExplicitlySupportsClaim(claim, matched)) return true;
        if (trustMetrics && evidenceCorroboratesClaim(claim, matched)) return true;
        return false;
      })
      .map(({ source }, i) =>
        toVerificationSource(
          { url: source.url, stance: 'Supports Claim', excerpt: source.excerpt },
          evidence,
          i
        )
      );

    if (fromAi.length > 0) return fromAi;

    if (trustMetrics) {
      const fromEvidence = evidence
        .filter(
          (item) =>
            evidenceExplicitlySupportsClaim(claim, item) || evidenceCorroboratesClaim(claim, item)
        )
        .slice(0, 8)
        .map((item, i) =>
          toVerificationSource(
            { url: item.url, stance: 'Supports Claim', excerpt: item.excerpt || item.title },
            evidence,
            i
          )
        );
      if (fromEvidence.length > 0) return fromEvidence;
    }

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
14. Keep metrics consistent with the verdict:
   - True + Low risk → confidence, sourceCoverage, and evidenceStrength should usually be high (typically 70+).
   - False → do not report very high confidence/coverage/evidence with Low risk unless clarifying sources are strong but the exact claim is still unsupported.
15. Do not invent quotes. Prefer mainstream/government/official sources when present.`;
}

/**
 * Guard True verdicts without discarding well-corroborated real news.
 * Strong Confidence / Coverage / Evidence / Low Risk can keep True when sources back the claim.
 * High-specificity fee/date rumors still require exact matching evidence.
 */
function finalizeVerdict(
  analysis: z.infer<typeof verificationSchema>,
  claim: string,
  evidence: EvidenceItem[]
): FinalVerdict {
  if (analysis.verdict !== 'True') return analysis.verdict;

  const metricsStrong = metricsIndicateTrueSupport({
    confidence: analysis.confidence,
    sourceCoverage: analysis.sourceCoverage,
    evidenceStrength: analysis.evidenceStrength,
    riskLevel: analysis.riskLevel,
  });

  // Hard safety net: fee/date rumors with no exact-matching evidence stay False
  if (claimLacksSpecificSupport(claim, evidence)) {
    return 'False';
  }

  const explicitSupport = evidence.filter((item) => evidenceExplicitlySupportsClaim(claim, item));
  const corroboratingSupport = evidence.filter((item) => evidenceCorroboratesClaim(claim, item));
  const hasSupport = explicitSupport.length > 0 || corroboratingSupport.length > 0;

  // When metrics already indicate a well-supported true claim, trust sources + metrics
  // instead of brittle wording flags that flip real news to False.
  if (metricsStrong && hasSupport) {
    return 'True';
  }

  if (analysis.claimSpecificSupportFound === false) {
    return 'False';
  }
  if (analysis.supportingSources.length === 0 && analysis.clarifyingNews.length > 0) {
    return 'False';
  }
  // Old / loosely related evidence must not flip a claim to True
  if (explicitSupport.length === 0 && corroboratingSupport.length === 0) {
    return 'False';
  }
  return 'True';
}

function metricsForVerdict(
  verdict: FinalVerdict,
  analysis: z.infer<typeof verificationSchema>,
  overridden: boolean
): { confidence: number; riskLevel: RiskLevel; sourceCredibility: number; evidenceStrength: number } {
  if (!overridden || verdict === analysis.verdict) {
    return {
      confidence: analysis.confidence,
      riskLevel: analysis.riskLevel,
      sourceCredibility: analysis.sourceCoverage,
      evidenceStrength: analysis.evidenceStrength,
    };
  }

  // Keep displayed metrics consistent with the final True/False decision.
  if (verdict === 'False') {
    return {
      confidence: Math.min(analysis.confidence, 68),
      riskLevel: analysis.riskLevel === 'Low' ? 'Medium' : analysis.riskLevel,
      sourceCredibility: Math.min(analysis.sourceCoverage, 55),
      evidenceStrength: Math.min(analysis.evidenceStrength, 50),
    };
  }

  return {
    confidence: Math.max(analysis.confidence, 78),
    riskLevel: 'Low',
    sourceCredibility: Math.max(analysis.sourceCoverage, 72),
    evidenceStrength: Math.max(analysis.evidenceStrength, 72),
  };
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
    return persistReport(buildCombinedSourceReport(claim, evidence), mode);
  }

  const evidenceContext = evidence
    .map(
      (item, i) =>
        `[${i + 1}] Title: ${item.title}\nURL: ${item.url}\nSource: ${item.source}\nDate: ${item.publishedAt}\nExcerpt: ${item.excerpt}\nProvider: ${item.provider}`
    )
    .join('\n\n');

  let analysis: z.infer<typeof verificationSchema> | null = null;
  let lastError: unknown;

  try {
    console.info(`[verifyClaim] provider=${provider} evidence=${evidence.length}`);
    if (provider === 'gemini') {
      try {
        const object = await executeGeminiObject<z.infer<typeof verificationSchema>>({
          operationName: 'verifyClaim',
          schema: verificationSchema,
          prompt: buildVerificationPrompt({
            claim,
            mode,
            evidenceContext,
            evidenceCount: evidence.length,
            provider: 'Google Gemini',
          }),
        });
        analysis = object;
      } catch (error) {
        lastError = error;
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
  }

  if (!analysis) {
    if (lastError instanceof GeminiRequestError) {
      console.warn(
        `[verifyClaim] gemini structured error code=${lastError.details.code} retryable=${lastError.details.retryable}`
      );
    }
    console.error(
      `[verifyClaim] ${provider} unavailable; combining ${evidence.length} sources for conclusion:`,
      lastError
    );
    return persistReport(buildCombinedSourceReport(claim, evidence), mode);
  }

  const metricsStrong = metricsIndicateTrueSupport({
    confidence: analysis.confidence,
    sourceCoverage: analysis.sourceCoverage,
    evidenceStrength: analysis.evidenceStrength,
    riskLevel: analysis.riskLevel,
  });

  let verdict = finalizeVerdict(analysis, claim, evidence);
  let sources = buildSourcesForVerdict(verdict, analysis, claim, evidence, metricsStrong);

  // If True but no support survived filtering, only force False when metrics are weak
  // or the claim is a high-specificity rumor without exact matches.
  if (verdict === 'True' && sources.length === 0) {
    if (metricsStrong && !claimLacksSpecificSupport(claim, evidence)) {
      sources = buildSourcesForVerdict(verdict, analysis, claim, evidence, true);
    }
    if (sources.length === 0) {
      verdict = 'False';
      sources = buildSourcesForVerdict(verdict, analysis, claim, evidence, false);
    }
  }

  const overridden = verdict !== analysis.verdict;
  const synced = metricsForVerdict(verdict, analysis, overridden);

  const explanationBody =
    verdict === 'True' && metricsStrong
      ? [
          analysis.aiExplanation,
          `Source check: Confidence ${synced.confidence}%, Recognized-Source Coverage ${synced.sourceCredibility}%, Evidence Strength ${synced.evidenceStrength}%, Risk Level ${synced.riskLevel}. These metrics align with a True verdict based on the outlets reviewed.`,
        ]
          .filter(Boolean)
          .join('\n\n')
      : analysis.aiExplanation;
  const aiExplanation = appendBottomLine(explanationBody, verdict);

  // Keep overview sentence consistent if we corrected True -> False
  let summary = analysis.summary;
  if (verdict === 'False' && analysis.verdict === 'True') {
    summary = `${claim.replace(/\.$/, '')} is not supported by available evidence; this claim is false.`;
  } else if (verdict === 'True' && analysis.verdict === 'False' && metricsStrong) {
    summary = `Available reporting and source metrics support this claim; this claim is true.`;
  }

  return persistReport(
    {
      claim,
      summary,
      verdict,
      confidence: synced.confidence,
      riskLevel: synced.riskLevel,
      sourceCredibility: synced.sourceCredibility,
      evidenceStrength: synced.evidenceStrength,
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
