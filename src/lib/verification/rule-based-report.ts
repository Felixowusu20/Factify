import type { EvidenceItem, VerificationReport, VerificationSource } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';
import { appendBottomLine } from '@/lib/verification/bottom-line';
import { concludeVerdictFromEvidence } from '@/lib/verification/claim-specificity';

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

function providerLabel(evidence: EvidenceItem[]): string {
  const providers = [...new Set(evidence.map((e) => e.provider))];
  if (providers.length === 0) return 'available news searches';
  return providers.join(', ');
}

function toSource(
  item: EvidenceItem,
  stance: VerificationSource['stance'],
  index: number
): VerificationSource {
  const { sourceId, category } = resolveSourceFromUrl(item.url);
  return {
    id: `src-${index + 1}`,
    sourceId,
    url: item.url,
    publishedAt: formatDate(item.publishedAt),
    stance,
    category,
    excerpt: item.excerpt || item.title,
  };
}

/**
 * Offline/quota/high-demand fallback analyzer:
 * combine all retrieved sources, check whether THIS statement is actually supported,
 * then conclude True or False without Gemini/OpenAI.
 * Defaults to False when related news exists but does not affirm the exact claim.
 */
export function buildCombinedSourceReport(
  claim: string,
  evidence: EvidenceItem[],
  options?: { reason?: 'quota' | 'no-ai' | 'ai-error' }
): Omit<VerificationReport, 'id' | 'createdAt'> {
  const { verdict, supporting, debunking, clarifying, lacksSpecific } = concludeVerdictFromEvidence(
    claim,
    evidence
  );

  const recognizedSupport = supporting.filter((item) => resolveSourceFromUrl(item.url).recognized);

  const sourceCoverage =
    evidence.length === 0
      ? 0
      : Math.round(
          (evidence.filter((e) => resolveSourceFromUrl(e.url).recognized).length / evidence.length) *
            100
        );

  const evidenceStrength =
    verdict === 'True'
      ? Math.min(100, supporting.length * 22 + recognizedSupport.length * 10)
      : Math.min(100, Math.max(45, clarifying.length * 8 + debunking.length * 18));

  const confidence =
    verdict === 'True'
      ? Math.min(92, 55 + supporting.length * 10 + recognizedSupport.length * 8)
      : Math.min(92, 62 + debunking.length * 8 + (lacksSpecific ? 12 : 0) + (supporting.length === 0 ? 8 : 0));

  const riskLevel =
    verdict === 'False' ? (debunking.length > 0 || lacksSpecific || supporting.length === 0 ? 'High' : 'Medium') : 'Low';

  const sources: VerificationSource[] =
    verdict === 'True'
      ? supporting.slice(0, 8).map((item, i) => toSource(item, 'Supports Claim', i))
      : clarifying.slice(0, 6).map((item, i) => toSource(item, 'Clarifies Context', i));

  const providers = providerLabel(evidence);
  const reasonNote =
    options?.reason === 'quota'
      ? 'Gemini free-tier quota was unavailable, so Factify combined live sources and concluded without the AI model.'
      : options?.reason === 'ai-error'
        ? 'The AI model was temporarily unavailable (high demand or error), so Factify combined live sources and checked whether this statement is true.'
        : 'Factify combined live sources and checked whether this statement is true.';

  const summary =
    verdict === 'True'
      ? `Available reporting supports this specific claim; this claim is true.`
      : `${claim.replace(/\.$/, '')} is not supported by the combined evidence; this claim is false.`;

  const supportList =
    supporting.length > 0
      ? supporting
          .slice(0, 3)
          .map((s) => s.source)
          .join(', ')
      : 'none';
  const clarifyList =
    clarifying.length > 0
      ? clarifying
          .slice(0, 3)
          .map((s) => `"${s.title.slice(0, 70)}"`)
          .join('; ')
      : 'none found in this scan';

  const aiExplanation = appendBottomLine(
    [
      reasonNote,
      `Factify gathered and combined ${evidence.length} results from ${providers}.`,
      verdict === 'True'
        ? `Claim-specific supporting outlets include: ${supportList}. Only fresh affirmative reporting that matches the exact claim counts as support.`
        : `Checked the statement against combined sources: no fresh affirmative confirmation of the exact claim was found. Related or older coverage used as clarifying context includes: ${clarifyList}.`,
      verdict === 'False' && lacksSpecific
        ? 'Because this claim includes specific fees, dates, or absolute wording, Factify required exact matching confirmation. That confirmation was not found.'
        : '',
      verdict === 'False' && debunking.length > 0
        ? `Fact-check / debunk signals appeared in ${debunking.length} result(s), which weighs against treating this as true.`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    verdict
  );

  return {
    claim,
    summary,
    verdict,
    confidence,
    riskLevel,
    sourceCredibility: sourceCoverage,
    evidenceStrength,
    aiExplanation,
    recommendations: [
      verdict === 'True'
        ? 'Read the supporting sources below before sharing.'
        : 'Read the clarifying news below to understand the real context.',
      'Prefer official statements and primary outlets when available.',
      evidence.length === 0
        ? 'Little or no matching coverage was found in this scan.'
        : `Combined analysis reviewed ${evidence.length} results across ${providers}.`,
    ],
    sources,
    category: 'General',
  };
}

/** @deprecated Prefer buildCombinedSourceReport */
export function buildRuleBasedReport(
  claim: string,
  evidence: EvidenceItem[]
): Omit<VerificationReport, 'id' | 'createdAt'> {
  return buildCombinedSourceReport(claim, evidence, { reason: 'no-ai' });
}
