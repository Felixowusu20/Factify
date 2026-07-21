'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle, FileText, Newspaper } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { VerificationReport } from '@/types';
import { toDisplayVerdict } from '@/lib/verification/display-verdict';
import { getClarifyingNews, getSupportingSources } from '@/lib/verification/report-sections';
import ConfidenceMeter from './confidence-meter';
import SourceCard from './source-card';

interface VerificationResultProps {
  report: VerificationReport;
}

function getVerdictIcon(verdict: string) {
  return toDisplayVerdict(verdict) === 'False' ? AlertTriangle : CheckCircle;
}

function getVerdictColor(verdict: string) {
  return toDisplayVerdict(verdict) === 'False'
    ? 'text-red-600 bg-red-50 border-red-200'
    : 'text-green-700 bg-green-50 border-green-200';
}

function getRiskVariant(risk: string) {
  if (risk === 'Critical') return 'error';
  if (risk === 'High') return 'error';
  if (risk === 'Medium') return 'warning';
  return 'success';
}

export default function VerificationResult({ report }: VerificationResultProps) {
  const verdict = toDisplayVerdict(report.verdict);
  const VerdictIcon = getVerdictIcon(verdict);
  const supportingSources = getSupportingSources(report.sources);
  const clarifyingNews = getClarifyingNews(report.sources);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="rounded-xl border border-factify-gray bg-white p-6 shadow-factify-sm">
        <h2 className="text-lg font-semibold text-factify-navy mb-6">Analysis Results</h2>

        <div className={`flex items-center gap-4 p-4 rounded-xl border mb-6 ${getVerdictColor(verdict)}`}>
          <VerdictIcon className="h-8 w-8 shrink-0" />
          <div>
            <p className="text-xs font-medium opacity-70">Verdict</p>
            <p className="text-xl font-bold">{verdict}</p>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-factify-gray bg-factify-gray/20 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-factify-gray-dark mb-2">
            AI Overview
          </p>
          <p className="text-sm font-medium text-factify-navy leading-relaxed">{report.summary}</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          <ConfidenceMeter value={report.confidence} label="Confidence" size="lg" />
          <ConfidenceMeter value={report.sourceCredibility} label="Recognized-Source Coverage" size="lg" />
          <ConfidenceMeter value={report.evidenceStrength} label="Evidence Strength" size="lg" />
          <div className="flex flex-col justify-center">
            <span className="text-xs font-medium text-factify-navy mb-1.5">Risk Level</span>
            <Badge variant={getRiskVariant(report.riskLevel)} className="w-fit text-sm px-3 py-1">
              {report.riskLevel}
            </Badge>
          </div>
        </div>

        <Button asChild>
          <Link href={`/report/${report.id}`}>
            <FileText className="h-4 w-4" />
            Read Full Report
          </Link>
        </Button>
      </div>

      <div className="rounded-xl border border-factify-gray bg-white p-6 shadow-factify-sm">
        <h3 className="text-lg font-semibold text-factify-navy mb-4">Why this is {verdict}</h3>
        <div className="space-y-3 text-sm text-factify-navy/80 leading-relaxed whitespace-pre-line">
          {report.aiExplanation}
        </div>
      </div>

      {verdict === 'True' ? (
        <div className="rounded-xl border-2 border-factify-gold/30 bg-factify-gold/5 p-6">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-factify-gold pulse-gold" />
            <h3 className="text-lg font-semibold text-factify-navy">Supporting Sources</h3>
          </div>
          <p className="text-sm text-factify-gray-dark mb-6">
            Sources that back this claim.
          </p>
          <div className="space-y-4">
            {supportingSources.length > 0 ? (
              supportingSources.map((source, index) => (
                <SourceCard key={source.id} source={source} index={index} />
              ))
            ) : (
              <p className="text-sm text-factify-gray-dark">No supporting source links were attached.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border-2 border-red-200 bg-red-50/40 p-6">
          <div className="flex items-center gap-2 mb-2">
            <Newspaper className="h-5 w-5 text-red-600" />
            <h3 className="text-lg font-semibold text-factify-navy">Similar / Clarifying News</h3>
          </div>
          <p className="text-sm text-factify-gray-dark mb-6">
            This claim is false, so Factify does not list sources that promote it. Instead, here is
            related real news that explains the actual context.
          </p>
          <div className="space-y-4">
            {clarifyingNews.length > 0 ? (
              clarifyingNews.map((source, index) => (
                <SourceCard key={source.id} source={source} index={index} />
              ))
            ) : (
              <p className="text-sm text-factify-gray-dark">
                No clarifying articles were available in this scan.
              </p>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}
