'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Shield, CheckCircle2, Globe, Brain, Search, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SearchBar from './search-bar';
import { resolveVideoPlayback } from '@/lib/media/video-url';
import type { CMSSiteSettings, PlatformStats } from '@/types';

interface HeroSectionProps {
  settings?: CMSSiteSettings;
  stats: PlatformStats;
}

export default function HeroSection({ settings, stats }: HeroSectionProps) {
  const headline = settings?.heroHeadline ?? 'Verify News Before You Believe It';
  const subheadline =
    settings?.heroSubheadline ??
    'Factify uses AI and trusted news sources to analyze articles, claims, and URLs, helping you identify misinformation and discover the truth behind every story.';
  const videoUrl = settings?.heroVideoUrl?.trim() ?? '';
  const playback = videoUrl ? resolveVideoPlayback(videoUrl) : null;
  const processSteps = [
    { icon: Search, label: 'Search live evidence providers' },
    { icon: Globe, label: 'Compare independent reporting' },
    { icon: Scale, label: 'Evaluate evidence and context' },
    { icon: CheckCircle2, label: 'Save a transparent report' },
  ];

  return (
    <section className="relative overflow-hidden hero-pattern pt-10 pb-16 sm:pt-16 sm:pb-24 lg:pt-24 lg:pb-32">
      <div className="wrapper">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-factify-gold/10 border border-factify-gold/30 text-factify-gold text-xs font-semibold mb-6">
              <Shield className="h-3.5 w-3.5" />
              AI-Powered News Verification
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-factify-navy leading-tight tracking-tight">
              {headline.includes('Believe') ? (
                <>
                  Verify News Before{' '}
                  <span className="text-gradient-gold">You Believe It</span>
                </>
              ) : (
                headline
              )}
            </h1>

            <p className="mt-4 sm:mt-6 text-base sm:text-lg text-factify-gray-dark leading-relaxed max-w-xl">
              {subheadline}
            </p>

            <div className="mt-8">
              <SearchBar size="large" />
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="secondary" asChild>
                <Link href="/about">
                  Learn More
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="mt-10 flex flex-wrap gap-6 text-sm text-factify-gray-dark">
              {[
                { icon: CheckCircle2, text: `${stats.verifications} Verifications` },
                { icon: Globe, text: `${stats.uniqueSources} Sources Referenced` },
                { icon: Brain, text: 'AI Analysis' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-factify-gold" />
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="relative mt-8 lg:mt-0"
          >
            <div className="relative rounded-2xl border border-factify-gray bg-white p-4 sm:p-6 shadow-factify-lg max-w-md mx-auto lg:max-w-none">
              <div className="flex items-center gap-3 mb-6">
                <div className="h-3 w-3 rounded-full bg-red-400" />
                <div className="h-3 w-3 rounded-full bg-yellow-400" />
                <div className="h-3 w-3 rounded-full bg-green-400" />
                <span className="ml-2 text-xs text-factify-gray-dark">
                  {videoUrl ? 'How to Use the Verifier' : 'AI Analysis Engine'}
                </span>
              </div>
              {videoUrl ? (
                <div className="relative aspect-video overflow-hidden rounded-lg border border-factify-gray bg-factify-navy">
                  {playback?.embedUrl ? (
                    <iframe
                      src={playback.embedUrl}
                      title="How to use the Factify verifier"
                      className="absolute inset-0 h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  ) : playback?.kind === 'file' ? (
                    <video
                      src={playback.src}
                      controls
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 h-full w-full object-contain"
                    >
                      Your browser does not support embedded videos.
                    </video>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                      <p className="text-sm text-white/90">Could not embed this video link.</p>
                      <a
                        href={videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-factify-gold underline"
                      >
                        Open video in a new tab
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-4 rounded-lg bg-factify-navy/5 border border-factify-gray">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="h-2 w-2 rounded-full bg-green-500" />
                      <p className="text-xs text-factify-gray-dark">
                        {stats.activeEvidenceProviders} evidence providers connected
                      </p>
                    </div>
                  </div>
                  {processSteps.map(({ icon: Icon, label }) => (
                    <div
                      key={label}
                      className="flex items-center gap-3 rounded-lg border border-factify-gray px-4 py-3"
                    >
                      <Icon className="h-4 w-4 text-factify-gold" />
                      <span className="text-sm font-medium text-factify-navy">{label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
