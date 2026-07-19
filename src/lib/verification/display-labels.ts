import type { NewsSearchResult } from '@/types';

type Verification = NewsSearchResult['verification'];

export type VerificationTone = 'positive' | 'caution' | 'neutral';

export interface VerificationDisplay {
  badge: string;
  tone: VerificationTone;
  headline: string;
  detail: string;
  shortMetric: string;
}

export function getVerificationDisplay(verification: Verification): VerificationDisplay {
  const { classification, sourceCoverage, confidence, evidenceStrength, verdict } = verification;

  if (classification === 'Real News') {
    return {
      badge: 'Strong sources',
      tone: 'positive',
      headline: `${sourceCoverage}% recognized-source coverage`,
      detail: `Corroborated across independent sources in this scan. Confidence ${confidence}%. Run a full report to confirm every detail.`,
      shortMetric: `${sourceCoverage}% coverage`,
    };
  }

  if (classification === 'Fake News') {
    return {
      badge: 'Review recommended',
      tone: 'caution',
      headline: `${sourceCoverage}% recognized-source coverage`,
      detail: `Limited corroboration in this scan (${evidenceStrength}% evidence). Verdict so far: ${verdict}. Open the full report before you share.`,
      shortMetric: `${sourceCoverage}% coverage`,
    };
  }

  return {
    badge: 'Needs more checks',
    tone: 'neutral',
    headline: `${sourceCoverage}% recognized-source coverage`,
    detail: `Our first pass is inconclusive (confidence ${confidence}%). Use the full report to see all sources and the latest verdict.`,
    shortMetric: `${sourceCoverage}% coverage`,
  };
}

export function countByTrustLevel(articles: NewsSearchResult[]) {
  let strong = 0;
  let review = 0;
  let pending = 0;

  for (const article of articles) {
    const tone = getVerificationDisplay(article.verification).tone;
    if (tone === 'positive') strong++;
    else if (tone === 'caution') review++;
    else pending++;
  }

  return { strong, review, pending };
}
