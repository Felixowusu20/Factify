'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Filter, Loader2, Search as SearchIcon } from 'lucide-react';
import NewsCard from '@/components/factify/news-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { newsSources } from '@/lib/sources';
import type { NewsSearchResult } from '@/types';

const articleCategories = ['All', 'Politics', 'Business', 'Technology', 'Science', 'Environment', 'Health', 'News'];
const articleRegions = ['All', 'Global', 'Africa', 'Europe', 'North America', 'Asia'];
const PAGE_SIZE = 12;

interface SearchPageProps {
  pageTitle?: string;
  pageDescription?: string;
}

export default function SearchPage({
  pageTitle = 'Search News',
  pageDescription = 'Browse the latest headlines below, or search a topic. Click any card to verify it with Factify.',
}: SearchPageProps) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [category, setCategory] = useState('All');
  const [source, setSource] = useState('All');
  const [region, setRegion] = useState('All');
  const [page, setPage] = useState(1);
  const [articles, setArticles] = useState<NewsSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, category, source, region]);

  useEffect(() => {
    const fetchArticles = async () => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({ category });
        if (debouncedQuery.trim()) {
          params.set('q', debouncedQuery.trim());
        }
        const res = await fetch(`/api/news/search?${params}`);
        if (res.ok) {
          const data = await res.json();
          setArticles(Array.isArray(data) ? data : []);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchArticles();
  }, [debouncedQuery, category]);

  const filteredArticles = useMemo(() => {
    return articles.filter((article) => {
      if (source !== 'All' && article.sourceId !== source) return false;
      if (region !== 'All' && article.region !== region) return false;
      return true;
    });
  }, [articles, source, region]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageArticles = filteredArticles.slice(pageStart, pageStart + PAGE_SIZE);
  const showingFrom = filteredArticles.length === 0 ? 0 : pageStart + 1;
  const showingTo = Math.min(pageStart + PAGE_SIZE, filteredArticles.length);

  const activeSearchQuery = debouncedQuery.trim() || query.trim();
  const isBrowsingDefaults = !activeSearchQuery;

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="py-8 sm:py-12 lg:py-16 bg-factify-gray/20 min-h-screen">
      <div className="wrapper">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-2xl mx-auto mb-8 sm:mb-10 px-1"
        >
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-factify-navy mb-3">{pageTitle}</h1>
          <p className="text-sm sm:text-base text-factify-gray-dark">{pageDescription}</p>
        </motion.div>

        <div className="max-w-3xl mx-auto mb-6 sm:mb-8">
          <div className="relative">
            <SearchIcon className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-factify-gray-dark/50" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people, topics, or headlines..."
              className="pl-10 sm:pl-12 h-12 sm:h-14 text-base"
              aria-label="Search news articles"
            />
          </div>
        </div>

        <div className="mb-6 sm:mb-8 rounded-xl border border-factify-gray bg-white overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-factify-gray/60 sm:hidden">
            <Filter className="h-4 w-4 text-factify-gold shrink-0" />
            <span className="text-sm font-medium text-factify-navy">Filters</span>
          </div>
          <div className="flex items-center gap-3 p-3 sm:p-4 overflow-x-auto custom-scrollbar">
            <Filter className="h-5 w-5 text-factify-gold shrink-0 hidden sm:block" />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 min-w-[9.5rem] shrink-0 rounded-lg border border-factify-gray px-3 text-sm text-factify-navy focus:outline-none focus:ring-2 focus:ring-factify-gold bg-white"
              aria-label="Filter by category"
            >
              {articleCategories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="h-10 min-w-[9.5rem] shrink-0 rounded-lg border border-factify-gray px-3 text-sm text-factify-navy focus:outline-none focus:ring-2 focus:ring-factify-gold bg-white"
              aria-label="Filter by source"
            >
              <option value="All">All Sources</option>
              {newsSources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="h-10 min-w-[9.5rem] shrink-0 rounded-lg border border-factify-gray px-3 text-sm text-factify-navy focus:outline-none focus:ring-2 focus:ring-factify-gold bg-white"
              aria-label="Filter by region"
            >
              {articleRegions.map((r) => (
                <option key={r} value={r}>
                  {r === 'All' ? 'All Regions' : r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-sm text-factify-gray-dark mb-6 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {isLoading && (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {isBrowsingDefaults ? 'Loading latest headlines...' : 'Searching live sources...'}
            </span>
          )}
          {!isLoading && filteredArticles.length > 0 && (
            <span>
              Showing {showingFrom}–{showingTo} of {filteredArticles.length}{' '}
              {isBrowsingDefaults
                ? category === 'All'
                  ? 'headlines across all categories'
                  : `${category.toLowerCase()} headlines`
                : `stories for "${activeSearchQuery}"`}
            </span>
          )}
          {!isLoading && filteredArticles.length === 0 && (
            <span>
              {isBrowsingDefaults
                ? 'No headlines loaded yet'
                : `No stories found for "${activeSearchQuery}"`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
          {pageArticles.map((article, index) => (
            <NewsCard
              key={article.id}
              article={article}
              index={index}
              searchQuery={activeSearchQuery}
            />
          ))}
        </div>

        {!isLoading && filteredArticles.length === 0 && (
          <div className="text-center py-12 sm:py-16">
            <p className="text-factify-gray-dark">
              {isBrowsingDefaults
                ? 'No headlines available right now. Try searching for a topic.'
                : 'No articles match your search criteria.'}
            </p>
          </div>
        )}

        {!isLoading && filteredArticles.length > PAGE_SIZE && (
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-factify-gray-dark">
              Page {currentPage} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <div className="hidden sm:flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                  <button
                    key={pageNumber}
                    type="button"
                    onClick={() => goToPage(pageNumber)}
                    className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold transition-colors ${
                      pageNumber === currentPage
                        ? 'bg-factify-navy text-white'
                        : 'border border-factify-gray bg-white text-factify-navy hover:bg-factify-gray/40'
                    }`}
                    aria-current={pageNumber === currentPage ? 'page' : undefined}
                    aria-label={`Go to page ${pageNumber}`}
                  >
                    {pageNumber}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
