import type { EvidenceItem, VerificationReport, VerificationSource } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';
import { quickVerifyArticle } from '@/lib/verification/quick-verify';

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

function inferStance(
  claim: string,
  item: EvidenceItem
): VerificationSource['stance'] {
  const source = resolveSourceFromUrl(item.url);
  const claimWords = claim.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
  const titleLower = item.title.toLowerCase();
  const overlap = claimWords.filter((w) => titleLower.includes(w)).length;

  if (source.recognized && overlap >= 2) return 'Supports Claim';
  return 'Neutral';
}

export function buildRuleBasedReport(
  claim: string,
  evidence: EvidenceItem[]
): Omit<VerificationReport, 'id' | 'createdAt'> {
  const analysis = quickVerifyArticle({ title: claim, url: evidence[0]?.url ?? '' }, evidence);

  const sources: VerificationSource[] = evidence.slice(0, 8).map((item, index) => {
    const { sourceId, category } = resolveSourceFromUrl(item.url);
    return {
      id: `src-${index + 1}`,
      sourceId,
      url: item.url,
      publishedAt: formatDate(item.publishedAt),
      stance: inferStance(claim, item),
      category,
      excerpt: item.excerpt,
    };
  });

  const supporting = sources.filter((s) => s.stance.includes('Supports')).length;
  const contradicting = sources.filter((s) => s.stance.includes('Contradicts')).length;

  const summary =
    analysis.classification === 'Real News'
      ? `Evidence from ${evidence.length} sources shows independent coverage that aligns with this claim.`
      : analysis.classification === 'Fake News'
        ? `Analysis of ${evidence.length} sources indicates this claim may be misleading or false.`
        : `Factify analyzed ${evidence.length} sources. The claim could not be fully confirmed. Review supporting and contradicting sources below.`;

  const aiExplanation =
    analysis.classification === 'Real News'
      ? `This claim has independent corroboration across the retrieved evidence. Evidence strength is ${analysis.evidenceStrength}% and ${supporting} source(s) appear to support the claim.`
      : analysis.classification === 'Fake News'
        ? `The retrieved evidence contains explicit contradictions to this claim. ${contradicting} source(s) may contradict it.`
        : `Factify retrieved ${evidence.length} articles from the connected evidence providers. Metrics: recognized-source coverage ${analysis.sourceCoverage}%, confidence ${analysis.confidence}%, evidence ${analysis.evidenceStrength}%. Manual review is recommended.`;

  return {
    claim,
    summary,
    verdict: analysis.verdict,
    confidence: analysis.confidence,
    riskLevel: analysis.riskLevel,
    sourceCredibility: analysis.sourceCoverage,
    evidenceStrength: analysis.evidenceStrength,
    aiExplanation,
    recommendations: [
      analysis.classification === 'Real News'
        ? 'This story appears corroborated. Still confirm key facts with the original publisher before sharing.'
        : 'Cross-check this claim against Reuters, AP, or BBC before sharing.',
      'Look for an official statement from the organization mentioned in the claim.',
      evidence.length === 0
        ? 'No matching news coverage was found. Treat as unverified until a trusted outlet reports it.'
        : `Review all ${evidence.length} sources listed in this report for full context.`,
    ],
    sources,
    category: 'General',
  };
}
