import type { EvidenceItem, RiskLevel, Verdict } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';
import {
  evidenceCorroboratesClaim,
  evidenceExplicitlySupportsClaim,
  looksLikeDebunk,
  metricsIndicateTrueSupport,
} from '@/lib/verification/claim-specificity';

export type NewsClassification = 'Real News' | 'Fake News';

export interface ArticleVerification {
  classification: NewsClassification;
  sourceCoverage: number;
  confidence: number;
  evidenceStrength: number;
  riskLevel: RiskLevel;
  verdict: Verdict;
}

const STOP = new Set([
  'that',
  'this',
  'with',
  'from',
  'have',
  'will',
  'been',
  'were',
  'they',
  'their',
  'about',
  'after',
  'before',
  'into',
  'over',
  'under',
  'confirm',
  'confirms',
  'confirmed',
  'says',
  'said',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

function titleSimilarity(a: string, b: string): number {
  const wordsA = new Set(tokenize(a));
  const wordsB = tokenize(b);
  if (wordsA.size === 0 || wordsB.length === 0) return 0;
  const overlap = wordsB.filter((w) => wordsA.has(w)).length;
  return overlap / Math.max(wordsA.size, wordsB.length);
}

function isSameStory(urlA: string, urlB: string): boolean {
  return urlA.split('?')[0] === urlB.split('?')[0];
}

export function quickVerifyArticle(
  article: { title: string; url: string },
  evidencePool: EvidenceItem[]
): ArticleVerification {
  const articleSource = resolveSourceFromUrl(article.url);
  const claim = article.title;

  const related = evidencePool.filter((item) => {
    if (article.url && isSameStory(item.url, article.url)) return true;
    return titleSimilarity(claim, item.title) >= 0.28;
  });

  const supporting = related.filter(
    (item) =>
      evidenceExplicitlySupportsClaim(claim, item) || evidenceCorroboratesClaim(claim, item)
  );
  const debunking = related.filter((item) => looksLikeDebunk(`${item.title} ${item.excerpt}`));

  const recognizedSources = related.filter((item) => resolveSourceFromUrl(item.url).recognized);
  const distinctDomains = new Set(related.map((item) => item.domain)).size;
  const sourceCoverage =
    related.length > 0
      ? Math.round((recognizedSources.length / related.length) * 100)
      : articleSource.recognized
        ? 100
        : 0;
  const evidenceStrength = Math.min(
    100,
    supporting.length * 22 + Math.max(0, distinctDomains - 1) * 8
  );
  const confidence = Math.min(100, Math.round(sourceCoverage * 0.3 + evidenceStrength * 0.7));
  const riskLevel: RiskLevel =
    supporting.length > debunking.length && supporting.length > 0 ? 'Low' : 'High';

  // Require claim-specific support, or strong recognized-source metrics for real news.
  const strongSupport =
    supporting.length >= 2 || (supporting.length >= 1 && recognizedSources.length >= 1);
  const metricsStrong = metricsIndicateTrueSupport({
    confidence: Math.max(confidence, sourceCoverage >= 70 ? 78 : confidence),
    sourceCoverage,
    evidenceStrength: Math.max(evidenceStrength, supporting.length > 0 ? 72 : evidenceStrength),
    riskLevel: strongSupport ? 'Low' : riskLevel,
  });

  if (strongSupport || (metricsStrong && supporting.length > debunking.length)) {
    return {
      classification: 'Real News',
      sourceCoverage: Math.max(sourceCoverage, 60),
      confidence: Math.max(confidence, 62),
      evidenceStrength: Math.max(evidenceStrength, 50),
      riskLevel: 'Low',
      verdict: 'True',
    };
  }

  return {
    classification: 'Fake News',
    sourceCoverage,
    confidence: Math.max(60, Math.min(Math.max(confidence, 55), 90)),
    evidenceStrength: Math.max(40, evidenceStrength),
    riskLevel: debunking.length > 0 || related.length > 0 ? 'High' : 'Medium',
    verdict: 'False',
  };
}
