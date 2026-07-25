'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  CheckCircle2,
  Globe2,
  Newspaper,
  Scale,
} from 'lucide-react';

interface AnalyzerAnimationProps {
  claim?: string;
}

interface Agent {
  id: string;
  name: string;
  short: string;
  icon: typeof Globe2;
  x: number;
  y: number;
}

interface Exchange {
  from: string;
  to: string;
  text: string;
  phase: 'gather' | 'score' | 'verdict';
}

const AGENTS: Agent[] = [
  { id: 'search', name: 'Search', short: 'SR', icon: Globe2, x: 18, y: 28 },
  { id: 'news', name: 'News desk', short: 'NW', icon: Newspaper, x: 82, y: 28 },
  { id: 'score', name: 'Scorer', short: 'SC', icon: BarChart3, x: 18, y: 78 },
  { id: 'verdict', name: 'Verdict', short: 'VD', icon: Scale, x: 82, y: 78 },
];

const EDGES: Array<[string, string]> = [
  ['search', 'news'],
  ['search', 'score'],
  ['news', 'verdict'],
  ['score', 'verdict'],
  ['search', 'verdict'],
  ['news', 'score'],
];

const EXCHANGES: Exchange[] = [
  { from: 'search', to: 'news', text: 'Opening live search indexes…', phase: 'gather' },
  { from: 'news', to: 'search', text: 'NewsAPI & GNews are responding…', phase: 'gather' },
  { from: 'search', to: 'news', text: 'Scanning Bing News & Tavily…', phase: 'gather' },
  { from: 'news', to: 'score', text: 'Checking cbn.gov.ng signals…', phase: 'gather' },
  { from: 'news', to: 'score', text: 'Reading coverage from y3n.com…', phase: 'gather' },
  { from: 'news', to: 'verdict', text: 'Cross-checking Reuters, BBC, AP…', phase: 'gather' },
  { from: 'score', to: 'news', text: 'Matching claim details to articles…', phase: 'score' },
  { from: 'score', to: 'verdict', text: 'Calculating confidence level…', phase: 'score' },
  { from: 'score', to: 'verdict', text: 'Weighing evidence strength…', phase: 'score' },
  { from: 'score', to: 'search', text: 'Measuring source coverage…', phase: 'score' },
  { from: 'verdict', to: 'score', text: 'Assessing risk indicators…', phase: 'score' },
  { from: 'verdict', to: 'news', text: 'Synthesizing corroborating signals…', phase: 'verdict' },
  { from: 'verdict', to: 'search', text: 'Drafting a clear explanation…', phase: 'verdict' },
  { from: 'verdict', to: 'score', text: 'Ready to deliver verdict…', phase: 'verdict' },
];

const TICK_MS = 1500;

function truncateClaim(claim: string, max = 88) {
  const trimmed = claim.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function agentById(id: string) {
  return AGENTS.find((agent) => agent.id === id)!;
}

export default function AnalyzerAnimation({ claim }: AnalyzerAnimationProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStep((prev) => (prev < EXCHANGES.length - 1 ? prev + 1 : prev));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const current = EXCHANGES[step];
  const from = agentById(current.from);
  const to = agentById(current.to);
  const progress = Math.min(98, Math.round(((step + 1) / EXCHANGES.length) * 100));
  const isFinal = step === EXCHANGES.length - 1;

  const activeAgents = useMemo(() => new Set([current.from, current.to]), [current.from, current.to]);

  const mid = {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2 - 8,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-factify-gray bg-white p-4 sm:p-5 shadow-factify-sm overflow-hidden"
    >
      <div className="mb-3">
        <div className="flex items-center justify-between gap-3 mb-1">
          <h3 className="text-sm font-semibold text-factify-navy">Agents coordinating</h3>
          <span className="text-xs font-medium text-factify-navy tabular-nums">{progress}%</span>
        </div>
        {claim?.trim() ? (
          <p className="text-xs text-factify-gray-dark line-clamp-2">“{truncateClaim(claim)}”</p>
        ) : (
          <p className="text-xs text-factify-gray-dark">Mesh agents are trading evidence in real time.</p>
        )}
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-factify-gray">
          <motion.div
            className="h-full rounded-full bg-factify-gold"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          />
        </div>
      </div>

      <div className="relative h-56 sm:h-64 rounded-lg border border-factify-gray bg-[linear-gradient(180deg,#f8f9fb_0%,#ffffff_100%)] overflow-hidden">
        {/* soft mesh grid */}
        <svg className="absolute inset-0 h-full w-full opacity-40" aria-hidden>
          <defs>
            <pattern id="analyzer-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#c5cbd3" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#analyzer-grid)" />
        </svg>

        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {EDGES.map(([a, b]) => {
            const start = agentById(a);
            const end = agentById(b);
            const lit =
              (current.from === a && current.to === b) || (current.from === b && current.to === a);
            return (
              <g key={`${a}-${b}`}>
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={lit ? '#D4AF37' : '#cfd5de'}
                  strokeWidth={lit ? 0.7 : 0.35}
                  strokeDasharray={lit ? '2 1.5' : '1.2 1.2'}
                  vectorEffect="non-scaling-stroke"
                >
                  {lit && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="16"
                      to="0"
                      dur="1s"
                      repeatCount="indefinite"
                    />
                  )}
                </line>
              </g>
            );
          })}

          {/* packet traveling along active edge */}
          <motion.circle
            key={`packet-${step}`}
            r="1.3"
            fill="#D4AF37"
            initial={{ cx: from.x, cy: from.y, opacity: 0.2 }}
            animate={{ cx: to.x, cy: to.y, opacity: 1 }}
            transition={{ duration: 1.1, ease: 'easeInOut' }}
          />
        </svg>

        {AGENTS.map((agent) => {
          const Icon = agent.icon;
          const active = activeAgents.has(agent.id);
          return (
            <div
              key={agent.id}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${agent.x}%`, top: `${agent.y}%` }}
            >
              <motion.div
                animate={{
                  scale: active ? 1.06 : 1,
                  boxShadow: active
                    ? '0 0 0 4px rgba(212,175,55,0.18)'
                    : '0 0 0 0 rgba(212,175,55,0)',
                }}
                className={`flex h-12 w-12 flex-col items-center justify-center rounded-xl border ${
                  active
                    ? 'border-factify-gold bg-factify-navy text-factify-gold'
                    : 'border-factify-gray bg-white text-factify-navy'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="mt-0.5 text-[9px] font-semibold leading-none">{agent.short}</span>
              </motion.div>
              <p className="mt-1 text-center text-[10px] font-medium text-factify-gray-dark whitespace-nowrap">
                {agent.name}
              </p>
            </div>
          );
        })}

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="absolute z-10 max-w-[78%] -translate-x-1/2 rounded-lg border border-factify-gold/40 bg-white px-3 py-2 shadow-factify-sm"
            style={{ left: `${mid.x}%`, top: `${Math.max(10, mid.y)}%` }}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-factify-gold mb-0.5">
              {from.name} → {to.name}
            </p>
            <p className="text-xs text-factify-navy leading-snug">{current.text}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs text-factify-gray-dark">
        {isFinal ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-factify-gold shrink-0" />
            <span className="font-medium text-factify-navy">Ready to deliver verdict…</span>
          </>
        ) : (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-factify-gold pulse-gold shrink-0" />
            <span>
              {current.phase === 'gather'
                ? 'Accessing news sources'
                : current.phase === 'score'
                  ? 'Agents scoring evidence'
                  : 'Agents locking the verdict'}
            </span>
          </>
        )}
      </div>
    </motion.div>
  );
}
