'use client';

import { motion } from 'framer-motion';
import AnimatedCounter from './animated-counter';
import type { PlatformStats } from '@/types';

interface StatsSectionProps {
  stats: PlatformStats;
}

export default function StatsSection({ stats }: StatsSectionProps) {
  const platformStats = [
    { value: stats.verifications, suffix: '', label: 'Completed Verifications' },
    { value: stats.conclusiveReports, suffix: '', label: 'Conclusive Reports' },
    { value: stats.uniqueSources, suffix: '', label: 'Sources Referenced' },
    { value: stats.activeEvidenceProviders, suffix: '', label: 'Live Evidence Providers' },
  ];

  return (
    <section className="py-16 bg-factify-navy">
      <div className="wrapper">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {platformStats.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="text-center p-6 rounded-xl bg-white/5 border border-white/10"
            >
              <div className="text-3xl lg:text-4xl font-bold text-factify-gold mb-2">
                <AnimatedCounter value={stat.value} suffix={stat.suffix} />
              </div>
              <p className="text-sm text-white/70">{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
