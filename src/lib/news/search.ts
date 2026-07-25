import type { EvidenceItem, NewsSearchResult } from '@/types';
import { isValidImageUrl, resolveHeadlineImage } from '@/lib/news/article-image';

interface NewsApiArticle {
  title?: string;
  url?: string;
  urlToImage?: string;
  source?: { name?: string };
  publishedAt?: string;
  description?: string;
  content?: string;
}

interface GNewsArticle extends NewsApiArticle {
  image?: string;
}

interface BingNewsItem {
  name?: string;
  url?: string;
  image?: {
    thumbnail?: { contentUrl?: string };
    contentUrl?: string;
  };
  provider?: { name?: string }[];
  datePublished?: string;
  description?: string;
}

interface TavilyResult {
  title?: string;
  url?: string;
  published_date?: string;
  content?: string;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

function mergeEvidenceItems(existing: EvidenceItem, incoming: EvidenceItem): EvidenceItem {
  return {
    ...existing,
    title: existing.title.length >= incoming.title.length ? existing.title : incoming.title,
    excerpt: existing.excerpt.length >= incoming.excerpt.length ? existing.excerpt : incoming.excerpt,
    imageUrl: existing.imageUrl || incoming.imageUrl,
    publishedAt: existing.publishedAt || incoming.publishedAt,
    category: existing.category || incoming.category,
  };
}

function dedupeEvidence(items: EvidenceItem[]): EvidenceItem[] {
  const byUrl = new Map<string, EvidenceItem>();
  for (const item of items) {
    const key = item.url.split('?')[0];
    const existing = byUrl.get(key);
    byUrl.set(key, existing ? mergeEvidenceItems(existing, item) : item);
  }
  return Array.from(byUrl.values());
}

export async function searchNewsApi(query: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.NEWS_API_KEY;
  if (!apiKey) return [];

  try {
    const from = new Date();
    from.setDate(from.getDate() - 90);
    const params = new URLSearchParams({
      q: query,
      language: 'en',
      sortBy: 'publishedAt',
      pageSize: '20',
      from: from.toISOString().slice(0, 10),
      apiKey,
    });
    const res = await fetch(`https://newsapi.org/v2/everything?${params}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.articles ?? []).map((article: NewsApiArticle) => ({
      title: article.title ?? 'Untitled',
      url: article.url ?? '',
      source: article.source?.name ?? extractDomain(article.url ?? ''),
      domain: extractDomain(article.url ?? ''),
      publishedAt: article.publishedAt ?? new Date().toISOString(),
      excerpt: article.description ?? article.content?.slice(0, 300) ?? '',
      imageUrl: isValidImageUrl(article.urlToImage) ? article.urlToImage : undefined,
      provider: 'newsapi' as const,
    })).filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

export async function searchGNews(query: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.GNEWS_API_KEY;
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      q: query,
      lang: 'en',
      max: '20',
      apikey: apiKey,
    });
    const res = await fetch(`https://gnews.io/api/v4/search?${params}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.articles ?? []).map((article: GNewsArticle) => ({
      title: article.title ?? 'Untitled',
      url: article.url ?? '',
      source: article.source?.name ?? extractDomain(article.url ?? ''),
      domain: extractDomain(article.url ?? ''),
      publishedAt: article.publishedAt ?? new Date().toISOString(),
      excerpt: article.description ?? '',
      imageUrl: isValidImageUrl(article.image) ? article.image : undefined,
      provider: 'gnews' as const,
    })).filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

export async function searchBing(query: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.BING_SEARCH_API_KEY;
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      q: query,
      count: '20',
      mkt: 'en-US',
      freshness: 'Month',
    });
    const res = await fetch(`https://api.bing.microsoft.com/v7.0/news/search?${params}`, {
      headers: { 'Ocp-Apim-Subscription-Key': apiKey },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.value ?? []).map((item: BingNewsItem) => {
      const imageUrl = item.image?.thumbnail?.contentUrl ?? item.image?.contentUrl;
      return {
        title: item.name ?? 'Untitled',
        url: item.url ?? '',
        source: item.provider?.[0]?.name ?? extractDomain(item.url ?? ''),
        domain: extractDomain(item.url ?? ''),
        publishedAt: item.datePublished ?? new Date().toISOString(),
        excerpt: item.description ?? '',
        imageUrl: isValidImageUrl(imageUrl) ? imageUrl : undefined,
        provider: 'bing' as const,
      };
    }).filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

export async function searchTavily(query: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return [];

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'advanced',
        max_results: 20,
        include_answer: false,
      }),
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.results ?? []).map((item: TavilyResult) => ({
      title: item.title ?? 'Untitled',
      url: item.url ?? '',
      source: extractDomain(item.url ?? ''),
      domain: extractDomain(item.url ?? ''),
      publishedAt: item.published_date ?? new Date().toISOString(),
      excerpt: item.content?.slice(0, 300) ?? '',
      provider: 'tavily' as const,
    })).filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

export async function gatherEvidence(query: string): Promise<EvidenceItem[]> {
  const results = await Promise.allSettled([
    searchNewsApi(query),
    searchGNews(query),
    searchBing(query),
    searchTavily(query),
  ]);

  const combined: EvidenceItem[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      combined.push(...result.value);
    }
  }

  return dedupeEvidence(combined)
    .sort((a, b) => {
      const aTime = new Date(a.publishedAt).getTime() || 0;
      const bTime = new Date(b.publishedAt).getTime() || 0;
      if (bTime !== aTime) return bTime - aTime;
      const aHasImage = isValidImageUrl(a.imageUrl) ? 1 : 0;
      const bHasImage = isValidImageUrl(b.imageUrl) ? 1 : 0;
      return bHasImage - aHasImage;
    })
    .slice(0, 48);
}

async function fetchNewsApiTopHeadlines(category?: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.NEWS_API_KEY;
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      language: 'en',
      pageSize: '12',
      apiKey,
    });
    if (category) params.set('category', category);

    const res = await fetch(`https://newsapi.org/v2/top-headlines?${params}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.articles ?? [])
      .map((article: NewsApiArticle) => ({
        title: article.title ?? 'Untitled',
        url: article.url ?? '',
        source: article.source?.name ?? extractDomain(article.url ?? ''),
        domain: extractDomain(article.url ?? ''),
        publishedAt: article.publishedAt ?? new Date().toISOString(),
        excerpt: article.description ?? article.content?.slice(0, 300) ?? '',
        imageUrl: isValidImageUrl(article.urlToImage) ? article.urlToImage : undefined,
        provider: 'newsapi' as const,
      }))
      .filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

async function fetchGNewsTopHeadlines(topic?: string): Promise<EvidenceItem[]> {
  const apiKey = process.env.GNEWS_API_KEY;
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      lang: 'en',
      max: '10',
      apikey: apiKey,
    });
    if (topic) params.set('topic', topic);

    const res = await fetch(`https://gnews.io/api/v4/top-headlines?${params}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];

    const data = await res.json();
    return (data.articles ?? [])
      .map((article: GNewsArticle) => ({
        title: article.title ?? 'Untitled',
        url: article.url ?? '',
        source: article.source?.name ?? extractDomain(article.url ?? ''),
        domain: extractDomain(article.url ?? ''),
        publishedAt: article.publishedAt ?? new Date().toISOString(),
        excerpt: article.description ?? '',
        imageUrl: isValidImageUrl(article.image) ? article.image : undefined,
        provider: 'gnews' as const,
      }))
      .filter((item: EvidenceItem) => item.url);
  } catch {
    return [];
  }
}

/** UI categories → provider category/topic keys used for top-headline fetches. */
const NEWS_CATEGORY_FEEDS: Array<{
  label: string;
  newsApi?: string;
  gnews?: string;
  fallbackQuery: string;
}> = [
  { label: 'Politics', newsApi: 'general', gnews: 'nation', fallbackQuery: 'politics news' },
  { label: 'Business', newsApi: 'business', gnews: 'business', fallbackQuery: 'business news' },
  {
    label: 'Technology',
    newsApi: 'technology',
    gnews: 'technology',
    fallbackQuery: 'technology news',
  },
  { label: 'Science', newsApi: 'science', gnews: 'science', fallbackQuery: 'science news' },
  {
    label: 'Environment',
    newsApi: 'science',
    gnews: 'science',
    fallbackQuery: 'environment climate news',
  },
  { label: 'Health', newsApi: 'health', gnews: 'health', fallbackQuery: 'health news' },
  { label: 'News', newsApi: 'general', gnews: 'breaking-news', fallbackQuery: 'world news' },
];

function withCategory(items: EvidenceItem[], category: string): EvidenceItem[] {
  return items.map((item) => ({ ...item, category }));
}

async function fetchCategoryHeadlines(feed: (typeof NEWS_CATEGORY_FEEDS)[number]): Promise<EvidenceItem[]> {
  const results = await Promise.allSettled([
    feed.newsApi ? fetchNewsApiTopHeadlines(feed.newsApi) : Promise.resolve([]),
    feed.gnews ? fetchGNewsTopHeadlines(feed.gnews) : Promise.resolve([]),
  ]);

  const combined: EvidenceItem[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      combined.push(...result.value);
    }
  }

  let items = dedupeEvidence(combined);
  if (items.length === 0) {
    items = await gatherEvidence(feed.fallbackQuery);
  }

  return withCategory(items.slice(0, 10), feed.label);
}

function sortEvidence(items: EvidenceItem[]): EvidenceItem[] {
  return [...items].sort((a, b) => {
    const aTime = new Date(a.publishedAt).getTime() || 0;
    const bTime = new Date(b.publishedAt).getTime() || 0;
    if (bTime !== aTime) return bTime - aTime;
    const aHasImage = isValidImageUrl(a.imageUrl) ? 1 : 0;
    const bHasImage = isValidImageUrl(b.imageUrl) ? 1 : 0;
    return bHasImage - aHasImage;
  });
}

async function toNewsSearchResults(
  evidence: EvidenceItem[],
  category?: string
): Promise<NewsSearchResult[]> {
  const { resolveSourceFromUrl } = await import('@/lib/sources');

  const filtered = evidence
    .filter((item) => {
      if (!category || category === 'All') return true;
      if (item.category) return item.category.toLowerCase() === category.toLowerCase();
      const haystack = `${item.title} ${item.excerpt}`.toLowerCase();
      return haystack.includes(category.toLowerCase());
    })
    .slice(0, 48);

  return Promise.all(
    filtered.map(async (item, index) => {
      const { sourceId } = resolveSourceFromUrl(item.url);
      const thumbnail = await resolveHeadlineImage(item, evidence);

      return {
        id: `article-${index}-${Buffer.from(item.url).toString('base64url').slice(0, 8)}`,
        title: item.title,
        summary: item.excerpt,
        sourceId,
        url: item.url,
        thumbnail,
        publishedAt: new Date(item.publishedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        category: item.category || (category && category !== 'All' ? category : 'News'),
        region: 'Global',
      };
    })
  );
}

/** Latest headlines across every category — shown on /search before a query. */
export async function getDefaultNewsArticles(category?: string): Promise<NewsSearchResult[]> {
  const feeds =
    category && category !== 'All'
      ? NEWS_CATEGORY_FEEDS.filter((feed) => feed.label === category)
      : NEWS_CATEGORY_FEEDS;

  const selectedFeeds = feeds.length > 0 ? feeds : NEWS_CATEGORY_FEEDS;
  const results = await Promise.allSettled(selectedFeeds.map((feed) => fetchCategoryHeadlines(feed)));

  const combined: EvidenceItem[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      combined.push(...result.value);
    }
  }

  let evidence = sortEvidence(dedupeEvidence(combined)).slice(0, 60);

  if (evidence.length === 0) {
    evidence = withCategory(await gatherEvidence('world news'), 'News');
  }

  // Interleave categories so "All" isn't dominated by one feed.
  if (!category || category === 'All') {
    const byCategory = new Map<string, EvidenceItem[]>();
    for (const item of evidence) {
      const key = item.category ?? 'News';
      const bucket = byCategory.get(key) ?? [];
      bucket.push(item);
      byCategory.set(key, bucket);
    }

    const interleaved: EvidenceItem[] = [];
    let added = true;
    while (added && interleaved.length < 48) {
      added = false;
      for (const bucket of byCategory.values()) {
        const next = bucket.shift();
        if (next) {
          interleaved.push(next);
          added = true;
        }
      }
    }
    evidence = interleaved;
  }

  return toNewsSearchResults(evidence, category);
}

export async function searchNewsArticles(query: string, category?: string): Promise<NewsSearchResult[]> {
  if (!query.trim()) {
    return getDefaultNewsArticles(category);
  }

  const searchQuery =
    category && category !== 'All' ? `${query.trim()} ${category}` : query.trim();
  const evidence = await gatherEvidence(searchQuery);
  const tagged = withCategory(evidence, category && category !== 'All' ? category : 'News');
  // Search is a news hub only — no quick verification metrics on cards.
  // Users verify the exact search claim after clicking a card.
  return toNewsSearchResults(tagged, category);
}
