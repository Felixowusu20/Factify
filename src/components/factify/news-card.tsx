'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ShieldCheck, Calendar, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getSourceById } from '@/lib/sources';
import type { NewsSearchResult } from '@/types';

interface NewsCardProps {
  article: NewsSearchResult;
  index?: number;
  /** Exact user search text — used when opening Verify (not the article title). */
  searchQuery?: string;
}

export default function NewsCard({ article, index = 0, searchQuery = '' }: NewsCardProps) {
  const source = getSourceById(article.sourceId);
  const claimToVerify = searchQuery.trim() || article.title;
  const verifyHref = `/verify?q=${encodeURIComponent(claimToVerify)}`;

  return (
    <motion.article
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className="rounded-xl border border-factify-gray bg-white overflow-hidden card-hover flex flex-col h-full"
    >
      <Link href={verifyHref} className="block relative h-40 sm:h-44 bg-factify-gray overflow-hidden">
        {article.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={article.thumbnail}
            alt={article.title}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-factify-navy/5">
            <span className="text-xs font-medium text-factify-gray-dark">No publisher image</span>
          </div>
        )}
        <div className="absolute top-2 left-2 right-2 flex flex-wrap gap-1.5">
          <Badge variant="navy" className="text-[10px] sm:text-xs">
            {article.category}
          </Badge>
        </div>
      </Link>

      <div className="p-4 sm:p-5 flex flex-col flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-factify-gray-dark mb-2">
          <span className="font-semibold text-factify-navy">{source?.name ?? article.sourceId}</span>
          <span className="hidden sm:inline text-factify-gray">|</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3 shrink-0" />
            {article.publishedAt}
          </span>
        </div>

        <Link href={verifyHref} className="group">
          <h3 className="font-semibold text-factify-navy mb-2 line-clamp-2 leading-snug text-sm sm:text-base group-hover:text-factify-gold transition-colors">
            {article.title}
          </h3>
          <p className="text-xs sm:text-sm text-factify-gray-dark line-clamp-2 mb-4">{article.summary}</p>
        </Link>

        <div className="flex flex-col sm:flex-row gap-2 mt-auto">
          <Button variant="secondary" size="sm" className="flex-1 w-full" asChild>
            <Link href={verifyHref}>
              <ShieldCheck className="h-4 w-4" />
              Verify claim
            </Link>
          </Button>
          <Button variant="ghost" size="sm" className="w-full sm:w-auto" asChild>
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="h-4 w-4" />
              Open article
            </a>
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
