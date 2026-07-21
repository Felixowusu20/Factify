import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import ReportSection from '@/components/factify/report-section';
import SourceCard from '@/components/factify/source-card';
import ConfidenceMeter from '@/components/factify/confidence-meter';
import ReportActions from '@/components/factify/report-actions';
import { getReportById } from '@/lib/verification/service';
import { toDisplayVerdict } from '@/lib/verification/display-verdict';
import { getClarifyingNews, getSupportingSources } from '@/lib/verification/report-sections';

interface ReportPageProps {
  params: Promise<{ id: string }>;
}

function getVerdictIcon(verdict: string) {
  return toDisplayVerdict(verdict) === 'False' ? AlertTriangle : CheckCircle;
}

function getVerdictColor(verdict: string) {
  return toDisplayVerdict(verdict) === 'False'
    ? 'text-red-600 bg-red-50 border-red-200'
    : 'text-green-700 bg-green-50 border-green-200';
}

export default async function ReportPage({ params }: ReportPageProps) {
  const { id } = await params;
  const report = await getReportById(id);

  if (!report) {
    notFound();
  }

  const verdict = toDisplayVerdict(report.verdict);
  const VerdictIcon = getVerdictIcon(verdict);
  const supportingSources = getSupportingSources(report.sources);
  const clarifyingNews = getClarifyingNews(report.sources);

  return (
    <div className="py-12 lg:py-16 bg-factify-gray/20 min-h-screen print:bg-white">
      <div className="wrapper max-w-4xl">
        <ReportActions />

        <div className="mb-8 p-6 rounded-xl gradient-navy text-white">
          <p className="text-xs text-white/60 mb-1">Verification Report</p>
          <h1 className="text-2xl lg:text-3xl font-bold mb-2">Factify Analysis Report</h1>
          <p className="text-sm text-white/70">
            Report ID: {report.id}
            <span className="hidden sm:inline"> · </span>
            <span className="block sm:inline">Generated {report.createdAt}</span>
          </p>
        </div>

        <div className="space-y-6">
          <ReportSection title="Claim">
            <p className="text-base font-medium">{report.claim}</p>
          </ReportSection>

          <ReportSection title="AI Overview">
            <p className="font-medium">{report.summary}</p>
          </ReportSection>

          <div className="grid sm:grid-cols-2 gap-6">
            <ReportSection title="Verdict">
              <div className={`flex items-center gap-3 p-4 rounded-xl border ${getVerdictColor(verdict)}`}>
                <VerdictIcon className="h-8 w-8" />
                <span className="text-xl font-bold">{verdict}</span>
              </div>
            </ReportSection>

            <ReportSection title="Risk Level">
              <Badge
                variant={
                  report.riskLevel === 'Critical' || report.riskLevel === 'High'
                    ? 'error'
                    : report.riskLevel === 'Medium'
                      ? 'warning'
                      : 'success'
                }
                className="text-base px-4 py-2"
              >
                {report.riskLevel}
              </Badge>
            </ReportSection>
          </div>

          <ReportSection title="Confidence & Evidence Metrics">
            <div className="grid sm:grid-cols-3 gap-6">
              <ConfidenceMeter value={report.confidence} label="Confidence Score" size="lg" />
              <ConfidenceMeter value={report.sourceCredibility} label="Recognized-Source Coverage" size="lg" />
              <ConfidenceMeter value={report.evidenceStrength} label="Evidence Strength" size="lg" />
            </div>
          </ReportSection>

          <ReportSection title={`Why this is ${verdict}`}>
            <p className="whitespace-pre-line">{report.aiExplanation}</p>
          </ReportSection>

          <ReportSection title="Recommendations">
            <ul className="space-y-2">
              {report.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-factify-gold mt-2 shrink-0" />
                  {rec}
                </li>
              ))}
            </ul>
          </ReportSection>

          {verdict === 'True' ? (
            <ReportSection title="Supporting Sources" highlight>
              <p className="text-sm text-factify-gray-dark mb-4">
                Sources that back this claim.
              </p>
              <div className="space-y-4 mt-2">
                {supportingSources.length > 0 ? (
                  supportingSources.map((source, index) => (
                    <SourceCard key={source.id} source={source} index={index} />
                  ))
                ) : (
                  <p className="text-sm text-factify-gray-dark">No supporting sources attached.</p>
                )}
              </div>
            </ReportSection>
          ) : (
            <ReportSection title="Similar / Clarifying News" highlight>
              <p className="text-sm text-factify-gray-dark mb-4">
                This claim is false, so Factify does not list sources that promote it. These related
                real news items explain the actual context.
              </p>
              <div className="space-y-4 mt-2">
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
            </ReportSection>
          )}
        </div>
      </div>
    </div>
  );
}
