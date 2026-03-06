'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import type { Dose } from '@/types';
import { CheckCircle2, Clock, XCircle, Camera, AlertTriangle } from 'lucide-react';
import { cn, getStatusColor } from '@/lib/utils';

interface Props {
  dose: Dose;
  onMarkTaken: () => void;
}

const STATUS_ICONS = {
  taken: CheckCircle2,
  missed: XCircle,
  pending: Clock,
};

const STATUS_CLASSES = {
  taken: 'border-emerald-500/20 bg-emerald-500/5',
  missed: 'border-rose-500/20 bg-rose-500/5',
  pending: 'border-amber-500/20 bg-amber-500/5',
};

function safeToDate(ts: unknown): Date | null {
  if (!ts) return null;
  const t = ts as { toDate?: () => Date; seconds?: number };
  if (typeof t.toDate === 'function') return t.toDate();
  if (typeof t.seconds === 'number') return new Date(t.seconds * 1000);
  if (typeof ts === 'string' || typeof ts === 'number') return new Date(ts);
  return null;
}

export function DoseCard({ dose, onMarkTaken }: Props) {
  const Icon = STATUS_ICONS[dose.status];
  const scheduledAt = safeToDate(dose.scheduledAt);

  const isPastDue =
    dose.status === 'pending' && scheduledAt && scheduledAt < new Date();

  return (
    <div
      className={cn(
        'glass-card p-4 border flex items-center justify-between gap-4',
        STATUS_CLASSES[dose.status],
        isPastDue && 'border-rose-500/40 animate-pulse-ring'
      )}
    >
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div
          className={cn(
            'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
            dose.status === 'taken'
              ? 'bg-emerald-500/20'
              : dose.status === 'missed'
              ? 'bg-rose-500/20'
              : 'bg-amber-500/20'
          )}
        >
          <Icon className={cn('w-5 h-5', getStatusColor(dose.status))} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold truncate">{dose.medName}</p>
            {isPastDue && (
              <span className="flex items-center gap-1 text-xs text-rose-400 font-medium">
                <AlertTriangle className="w-3 h-3" />
                Overdue
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {dose.dosage} ·{' '}
            {scheduledAt ? format(scheduledAt, 'h:mm a') : '—'}
          </p>
          {dose.status === 'taken' && dose.takenAt && (
            <p className="text-xs text-emerald-400 mt-0.5">
              {safeToDate(dose.takenAt) ? `Taken at ${format(safeToDate(dose.takenAt)!, 'h:mm a')}` : 'Taken'}
              {dose.verificationMethod === 'camera' && ' · Camera verified'}
            </p>
          )}
        </div>
      </div>

      {dose.status === 'pending' && (
        <div className="flex gap-2 flex-shrink-0">
          <button
            onClick={onMarkTaken}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-sm font-medium transition-all border border-emerald-500/30 hover:border-emerald-500/50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span className="hidden sm:inline">Taken</span>
          </button>
          <Link
            href={`/verify?doseId=${dose.id}`}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-guardian-500/20 hover:bg-guardian-500/30 text-guardian-400 text-sm font-medium transition-all border border-guardian-500/30 hover:border-guardian-500/50"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">Camera</span>
          </Link>
        </div>
      )}
    </div>
  );
}
