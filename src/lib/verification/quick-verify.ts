import type { EvidenceItem, RiskLevel, Verdict } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';

export type NewsClassification = 'Real News' | 'Fake News' | 'Unverified';

export interface ArticleVerification {
  classification: NewsClassification;
  sourceCoverage: number;
  confidence: number;
  evidenceStrength: number;
  riskLevel: RiskLevel;
  verdict: Verdict;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3);
}

function titleSimilarity(a: string, b: string): number {
  const wordsA = new Set(tokenize(a));
  const wordsB = tokenize(b);
  if (wordsA.size === 0 || wordsB.length === 0) return 0;
  const overlap = wordsB.filter((w) => wordsA.has(w)).length;
  return overlap / Math.max(wordsA.size, wordsB.length);
}

function isSameStory(urlA: string, urlB: string): boolean {
  if (urlA.split('?')[0] === urlB.split('?')[0]) return true;
  return false;
}

export function quickVerifyArticle(
  article: { title: string; url: string },
  evidencePool: EvidenceItem[]
): ArticleVerification {
  const articleSource = resolveSourceFromUrl(article.url);

  const related = evidencePool.filter((item) => {
    if (isSameStory(item.url, article.url)) return true;
    return titleSimilarity(article.title, item.title) >= 0.35;
  });

  const recognizedSources = related.filter(
    (item) => resolveSourceFromUrl(item.url).recognized
  );
  const distinctDomains = new Set(related.map((item) => item.domain)).size;
  const sourceCoverage =
    related.length > 0
      ? Math.round((recognizedSources.length / related.length) * 100)
      : articleSource.recognized
        ? 100
        : 0;
  const evidenceStrength = Math.min(
    100,
    related.length * 12 + Math.max(0, distinctDomains - 1) * 12
  );
  const confidence = Math.min(
    100,
    Math.round(sourceCoverage * 0.4 + evidenceStrength * 0.6)
  );

  let classification: NewsClassification = 'Unverified';
  let verdict: Verdict = 'Unverified';
  let riskLevel: RiskLevel = 'Medium';

  const hasIndependentCorroboration =
    distinctDomains >= 2 && recognizedSources.length >= 1;
  const hasStrongCorroboration =
    distinctDomains >= 3 && recognizedSources.length >= 2 && evidenceStrength >= 70;

  if (hasIndependentCorroboration) {
    classification = 'Real News';
    verdict = hasStrongCorroboration ? 'Likely True' : 'Partially True';
    riskLevel = 'Low';
  }

  return {
    classification,
    sourceCoverage,
    confidence,
    evidenceStrength: Math.max(0, evidenceStrength),
    riskLevel,
    verdict,
  };
}
