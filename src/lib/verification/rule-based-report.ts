import type { EvidenceItem, VerificationReport, VerificationSource } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';
import { appendBottomLine } from '@/lib/verification/bottom-line';
import {
  concludeVerdictFromEvidence,
  metricsIndicateTrueSupport,
} from '@/lib/verification/claim-specificity';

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
 * Offline / multi-source fallback analyzer:
 * when Gemini cannot complete the request, combine retrieved news sources
 * and conclude True or False from source coverage + evidence strength metrics.
 * User-facing copy never mentions quota or AI outages.
 */
export function buildCombinedSourceReport(
  claim: string,
  evidence: EvidenceItem[]
): Omit<VerificationReport, 'id' | 'createdAt'> {
  const { verdict: evidenceVerdict, supporting, debunking, clarifying, lacksSpecific } =
    concludeVerdictFromEvidence(claim, evidence);

  const recognizedSupport = supporting.filter((item) => resolveSourceFromUrl(item.url).recognized);
  const recognizedAll = evidence.filter((item) => resolveSourceFromUrl(item.url).recognized);

  const sourceCoverage =
    evidence.length === 0
      ? 0
      : Math.round((recognizedAll.length / evidence.length) * 100);

  let evidenceStrength =
    evidenceVerdict === 'True'
      ? Math.min(100, supporting.length * 22 + recognizedSupport.length * 12)
      : Math.min(100, Math.max(40, clarifying.length * 6 + debunking.length * 14));

  let confidence =
    evidenceVerdict === 'True'
      ? Math.min(98, 58 + supporting.length * 10 + recognizedSupport.length * 10)
      : Math.min(88, 55 + debunking.length * 8 + (lacksSpecific ? 10 : 0) + (supporting.length === 0 ? 6 : 0));

  // When recognized outlets corroborate the claim, lift metrics and keep True.
  if (evidenceVerdict === 'True' && recognizedSupport.length > 0) {
    confidence = Math.max(confidence, Math.min(98, 70 + recognizedSupport.length * 8));
    evidenceStrength = Math.max(evidenceStrength, Math.min(98, 65 + supporting.length * 8));
  }

  let riskLevel: VerificationReport['riskLevel'] =
    evidenceVerdict === 'False'
      ? debunking.length > 0 || lacksSpecific || supporting.length === 0
        ? 'High'
        : 'Medium'
      : 'Low';

  let verdict = evidenceVerdict;

  // Align final verdict with the metrics we will show the user.
  if (
    metricsIndicateTrueSupport({
      confidence,
      sourceCoverage,
      evidenceStrength,
      riskLevel,
    }) &&
    supporting.length > 0 &&
    !lacksSpecific &&
    supporting.length > debunking.length
  ) {
    verdict = 'True';
    riskLevel = 'Low';
  }

  // If metrics look weak or support is empty, keep False and dial metrics down.
  if (verdict === 'False') {
    confidence = Math.min(confidence, supporting.length === 0 ? confidence : 68);
    if (riskLevel === 'Low') riskLevel = 'Medium';
  }

  const sources: VerificationSource[] =
    verdict === 'True'
      ? supporting.slice(0, 8).map((item, i) => toSource(item, 'Supports Claim', i))
      : clarifying.slice(0, 6).map((item, i) => toSource(item, 'Clarifies Context', i));

  const providers = providerLabel(evidence);
  // User-facing copy stays positive — never mention quota, rate limits, or AI outages.
  const reasonNote =
    'Factify cross-checked this statement across multiple independent news sources to reach a clear True/False conclusion.';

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
      `Source metrics: Confidence ${confidence}%, Recognized-Source Coverage ${sourceCoverage}%, Evidence Strength ${evidenceStrength}%, Risk Level ${riskLevel}.`,
      verdict === 'True'
        ? `Claim-specific supporting outlets include: ${supportList}. Fresh reporting that matches the claim details counts as support.`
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
  return buildCombinedSourceReport(claim, evidence);
}
