'use client';

import { Brain, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { AdherenceTwin } from '@/types';
import { getRiskColor, getRiskBg, cn } from '@/lib/utils';

export function AdherenceTwinPanel({ twin }: { twin: AdherenceTwin }) {
  const Icon =
    twin.riskLevel === 'Low' ? TrendingUp : twin.riskLevel === 'Medium' ? Minus : TrendingDown;

  return (
    <div className={cn('glass-card p-5 border space-y-4', getRiskBg(twin.riskLevel))}>
      <div className="flex items-center gap-3">
        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', getRiskBg(twin.riskLevel))}>
          <Brain className={cn('w-5 h-5', getRiskColor(twin.riskLevel))} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Adherence Twin™</p>
          <p className="font-semibold text-sm">Explainable AI Prediction</p>
        </div>
      </div>

      {/* Score ring */}
      <div className="flex items-center gap-4">
        <div className="relative w-16 h-16">
          <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" strokeWidth="4" className="text-muted/30" />
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${(twin.score / 100) * 163.4} 163.4`}
              className={getRiskColor(twin.riskLevel)}
              stroke="currentColor"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={cn('text-sm font-black', getRiskColor(twin.riskLevel))}>{twin.score}</span>
          </div>
        </div>
        <div className="flex-1">
          <div className={cn('text-base font-bold flex items-center gap-2', getRiskColor(twin.riskLevel))}>
            <Icon className="w-4 h-4" />
            {twin.riskLevel} Risk
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-tight">{twin.prediction}</p>
        </div>
      </div>

      {/* Reasons */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Why?</p>
        {twin.reasons.map((r, i) => (
          <div key={i} className="flex items-start gap-2 text-sm">
            <span className={cn('w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0', getRiskColor(twin.riskLevel).replace('text-', 'bg-'))} />
            <span className="text-muted-foreground">{r}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
