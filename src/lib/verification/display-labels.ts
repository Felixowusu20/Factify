import type { NewsSearchResult } from '@/types';
import { toDisplayVerdict } from '@/lib/verification/display-verdict';

type Verification = NonNullable<NewsSearchResult['verification']>;

export type VerificationTone = 'positive' | 'caution';

export interface VerificationDisplay {
  badge: string;
  tone: VerificationTone;
  headline: string;
  detail: string;
  shortMetric: string;
}

export function getVerificationDisplay(verification: Verification): VerificationDisplay {
  const { sourceCoverage, confidence, evidenceStrength, verdict } = verification;
  const finalVerdict = toDisplayVerdict(verdict);

  if (finalVerdict === 'True' || verification.classification === 'Real News') {
    return {
      badge: 'True',
      tone: 'positive',
      headline: `${sourceCoverage}% recognized-source coverage`,
      detail: `This looks like true news based on the sources checked. Confidence ${confidence}%. Run a full report to confirm every detail.`,
      shortMetric: `${sourceCoverage}% coverage`,
    };
  }

  return {
    badge: 'False',
    tone: 'caution',
    headline: `${sourceCoverage}% recognized-source coverage`,
    detail: `This looks like false or unreliable news in this scan (${evidenceStrength}% evidence). Open the full report before you share.`,
    shortMetric: `${sourceCoverage}% coverage`,
  };
}

export function countByTrustLevel(articles: NewsSearchResult[]) {
  let strong = 0;
  let review = 0;

  for (const article of articles) {
    if (!article.verification) continue;
    const tone = getVerificationDisplay(article.verification).tone;
    if (tone === 'positive') strong++;
    else review++;
  }

  return { strong, review, pending: 0 };
}
