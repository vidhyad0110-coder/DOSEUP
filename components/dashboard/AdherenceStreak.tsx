'use client';

import { useEffect, useState } from 'react';
import { format, subDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { Flame, Trophy } from 'lucide-react';

type DayStatus = 'taken' | 'missed' | 'pending' | 'mixed';

interface Props {
  calendarData: Map<string, DayStatus>;
}

/**
 * Walk backwards from today counting consecutive days of perfect adherence.
 * Days with no scheduled doses are treated as neutral (skipped, not breaking).
 * Today counts even if it's still "pending" (the day isn't over yet).
 */
function calcCurrentStreak(calendarData: Map<string, DayStatus>): number {
  let streak = 0;
  const today = new Date();

  for (let i = 0; i < 30; i++) {
    const key = format(subDays(today, i), 'yyyy-MM-dd');
    const status = calendarData.get(key);

    if (status === 'taken') {
      streak++;
    } else if (i === 0 && status === 'pending') {
      // Today is still in-progress — don't break the streak
      continue;
    } else if (!status) {
      // No doses scheduled this day — neutral, keep counting
      continue;
    } else {
      // 'missed' or 'mixed' — streak broken
      break;
    }
  }

  return streak;
}

/**
 * Compute the longest consecutive run of 'taken' days in the map.
 */
function calcAllTimeBest(calendarData: Map<string, DayStatus>): number {
  let best = 0;
  let run = 0;
  const today = new Date();

  for (let i = 29; i >= 0; i--) {
    const key = format(subDays(today, i), 'yyyy-MM-dd');
    const status = calendarData.get(key);
    if (status === 'taken') {
      run++;
      if (run > best) best = run;
    } else if (!status) {
      // neutral — keep run going
    } else {
      run = 0;
    }
  }
  return best;
}

const DAY_COLORS: Record<DayStatus | 'none', string> = {
  taken: 'bg-emerald-500',
  missed: 'bg-rose-500',
  pending: 'bg-amber-400 animate-pulse',
  mixed: 'bg-orange-500',
  none: 'bg-muted',
};

export function AdherenceStreak({ calendarData }: Props) {
  const currentStreak = calcCurrentStreak(calendarData);
  const sessionBest = calcAllTimeBest(calendarData);
  const [bestStreak, setBestStreak] = useState(sessionBest);

  // Persist personal best across sessions
  useEffect(() => {
    const stored = parseInt(localStorage.getItem('doseup_best_streak') ?? '0', 10);
    const newBest = Math.max(currentStreak, stored, sessionBest);
    if (newBest > stored) localStorage.setItem('doseup_best_streak', String(newBest));
    setBestStreak(newBest);
  }, [currentStreak, sessionBest]);

  const isOnFire = currentStreak >= 3;

  return (
    <div
      className={cn(
        'glass-card p-5 border transition-colors duration-500',
        isOnFire ? 'border-orange-500/30 bg-orange-500/5' : 'border-border/50',
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Flame
          className={cn('w-5 h-5', isOnFire ? 'text-orange-400' : 'text-muted-foreground')}
        />
        <span className="font-semibold text-sm">Adherence Streak</span>
      </div>

      {/* Numbers row */}
      <div className="flex items-end justify-between">
        {/* Current streak */}
        <div>
          <div className="flex items-end gap-2">
            <span
              className={cn(
                'text-5xl font-black leading-none',
                isOnFire ? 'text-orange-400' : 'text-foreground',
              )}
            >
              {currentStreak}
            </span>
            <span className="text-sm text-muted-foreground mb-1">
              day{currentStreak !== 1 ? 's' : ''}
            </span>
            {isOnFire && (
              <span className="text-2xl mb-1 animate-bounce select-none">🔥</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">current streak</p>
        </div>

        {/* Personal best */}
        <div className="text-right">
          <div className="flex items-center gap-1 justify-end">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xl font-bold text-amber-400">{bestStreak}</span>
          </div>
          <p className="text-xs text-muted-foreground">personal best</p>
        </div>
      </div>

      {/* 7-day mini strip */}
      <div className="mt-4 flex gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const key = format(subDays(new Date(), 6 - i), 'yyyy-MM-dd');
          const status = calendarData.get(key);
          return (
            <div
              key={key}
              title={`${key}: ${status ?? 'no data'}`}
              className={cn('flex-1 h-2.5 rounded-full transition-all', DAY_COLORS[status ?? 'none'])}
            />
          );
        })}
      </div>
      <div className="flex justify-between mt-1.5">
        <span className="text-[10px] text-muted-foreground">7 days ago</span>
        <span className="text-[10px] text-muted-foreground">today</span>
      </div>
    </div>
  );
}
