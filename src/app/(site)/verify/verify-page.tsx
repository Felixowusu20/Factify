'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Newspaper } from 'lucide-react';
import VerificationForm from '@/components/factify/verification-form';
import VerificationResult from '@/components/factify/verification-result';
import AnalyzerAnimation from '@/components/factify/analyzer-animation';
import { useVerificationStore } from '@/store/verification-store';

interface VerifyPageProps {
  pageTitle: string;
  pageDescription: string;
}

function VerifyPageContent({ pageTitle, pageDescription }: VerifyPageProps) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const { currentReport, isAnalyzing, setCurrentReport, setIsAnalyzing } = useVerificationStore();
  const [activeClaim, setActiveClaim] = useState(initialQuery);

  const handleVerify = useCallback(
    async ({ mode, content }: { mode: string; content: string }) => {
      setIsAnalyzing(true);
      setCurrentReport(null);
      setActiveClaim(content);

      try {
        const res = await fetch('/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, mode }),
        });

        if (!res.ok) {
          throw new Error('Verification failed');
        }

        const report = await res.json();
        setCurrentReport(report);
      } catch {
        setCurrentReport(null);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [setCurrentReport, setIsAnalyzing]
  );

  useEffect(() => {
    if (!initialQuery.trim()) return;
    handleVerify({ mode: 'headline', content: initialQuery });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when the URL claim changes
  }, [initialQuery]);

  const showSidePanel = isAnalyzing || Boolean(currentReport);

  return (
    <div className="py-6 sm:py-8 bg-factify-gray/20">
      <div className="wrapper">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-2xl mx-auto mb-6"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-factify-gold/10 border border-factify-gold/30 text-factify-gold text-xs font-semibold mb-3">
            <Newspaper className="h-3.5 w-3.5" />
            News Verification
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-factify-navy mb-2">{pageTitle}</h1>
          <p className="text-sm text-factify-gray-dark">{pageDescription}</p>
        </motion.div>

        <div
          className={
            showSidePanel
              ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 max-w-6xl mx-auto items-start'
              : 'max-w-xl mx-auto'
          }
        >
          <VerificationForm
            key={initialQuery}
            onSubmit={handleVerify}
            isLoading={isAnalyzing}
            initialContent={initialQuery}
          />

          {isAnalyzing && <AnalyzerAnimation claim={activeClaim} />}

          {!isAnalyzing && currentReport && <VerificationResult report={currentReport} />}
        </div>
      </div>
    </div>
  );
}

export default function VerifyPage(props: VerifyPageProps) {
  return (
    <Suspense
      fallback={
        <div className="wrapper py-10 text-center text-sm text-factify-gray-dark">Loading...</div>
      }
    >
      <VerifyPageContent {...props} />
    </Suspense>
  );
}
