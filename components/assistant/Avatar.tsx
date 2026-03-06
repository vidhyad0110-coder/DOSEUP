'use client';

import { cn } from '@/lib/utils';
import { Bot } from 'lucide-react';

interface Props {
  isTalking: boolean;
  isLoading: boolean;
}

export function Avatar({ isTalking, isLoading }: Props) {
  return (
    <div className="flex flex-col items-center gap-2">
      {/* Head */}
      <div
        className={cn(
          'relative w-20 h-20 rounded-full bg-gradient-to-br from-guardian-500 to-emerald-500 flex items-center justify-center transition-all duration-300',
          isTalking && 'animate-pulse-ring',
          isLoading && 'animate-float'
        )}
      >
        {/* Face */}
        <div className="w-16 h-16 rounded-full bg-card/90 flex flex-col items-center justify-center gap-1 relative">
          {/* Eyes */}
          <div className="flex gap-3 mb-0.5">
            <div
              className={cn(
                'w-2.5 h-2.5 rounded-full bg-guardian-400 transition-all',
                isLoading && 'animate-bounce',
                isTalking ? 'h-2.5' : 'h-1.5'
              )}
            />
            <div
              className={cn(
                'w-2.5 h-2.5 rounded-full bg-guardian-400 transition-all',
                isLoading && 'animate-bounce [animation-delay:0.1s]',
                isTalking ? 'h-2.5' : 'h-1.5'
              )}
            />
          </div>
          {/* Mouth */}
          <div
            className={cn(
              'rounded-full bg-guardian-500 transition-all duration-100',
              isTalking
                ? 'w-5 h-2.5 avatar-mouth'
                : 'w-4 h-1.5'
            )}
          />
        </div>

        {/* Glow ring when talking */}
        {isTalking && (
          <div className="absolute inset-0 rounded-full border-2 border-guardian-400 animate-ping opacity-40" />
        )}
      </div>

      {/* Sound waves when talking */}
      {isTalking && (
        <div className="flex items-center gap-0.5 h-5">
          {[1, 2, 3, 4, 3, 2, 1].map((size, i) => (
            <div
              key={i}
              className="w-1 bg-guardian-400 rounded-full animate-bounce"
              style={{
                height: `${size * 4}px`,
                animationDelay: `${i * 0.07}s`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
