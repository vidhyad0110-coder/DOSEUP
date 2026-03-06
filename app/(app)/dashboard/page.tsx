'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToDosesToday, getDosesForDateRange, markDoseTaken, markDoseMissed, addEvent } from '@/lib/firebase/firestore';
import { calculateAdherence, buildCalendarData } from '@/lib/adherence';
import { getRiskColor, cn } from '@/lib/utils';
import type { Dose, AdherenceStats } from '@/types';
import { Timestamp } from 'firebase/firestore';
import Link from 'next/link';
import { toast } from 'sonner';
import { showDoseNotification, fireFullReminder } from '@/lib/notifications';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Camera,
  TrendingUp,
  ChevronRight,
  Pill,
} from 'lucide-react';
import { format, subDays } from 'date-fns';
import { CalendarHeatmap } from '@/components/dashboard/CalendarHeatmap';
import { NextDoseCountdown } from '@/components/dashboard/NextDoseCountdown';

export default function DashboardPage() {
  const { user, profile } = useAuth();
  const [todayDoses, setTodayDoses] = useState<Dose[]>([]);
  const [monthDoses, setMonthDoses] = useState<Dose[]>([]);
  const [stats, setStats] = useState<AdherenceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [calendarData, setCalendarData] = useState<Map<string, 'taken' | 'missed' | 'pending' | 'mixed'>>(new Map());

  const loadMonthData = useCallback(async () => {
    if (!user) return;
    const start = subDays(new Date(), 30);
    const end = new Date();
    const doses = await getDosesForDateRange(user.uid, start, end);
    setMonthDoses(doses);
    setStats(calculateAdherence(doses));
    setCalendarData(buildCalendarData(doses));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    // Safety fallback: never leave user on skeleton forever
    const fallback = setTimeout(() => setLoading(false), 5000);
    // Real-time today doses
    const unsub = subscribeToDosesToday(user.uid, (doses) => {
      clearTimeout(fallback);
      setTodayDoses(doses);
      setLoading(false);
    });
    loadMonthData();
    return () => { clearTimeout(fallback); unsub(); };
  }, [user, loadMonthData]);

  const handleMarkTaken = async (dose: Dose) => {
    try {
      await markDoseTaken(dose.id, 'manual');
      await addEvent({
        uid: dose.uid,
        doseId: dose.id,
        medName: dose.medName,
        type: 'manual_confirm',
        target: 'user',
        status: 'sent',
        timestamp: Timestamp.now(),
        meta: { method: 'manual' },
      });
      toast.success(`✅ ${dose.medName} marked as taken!`);
      loadMonthData();
    } catch {
      toast.error('Failed to update dose status');
    }
  };

  const pending = todayDoses.filter((d) => d.status === 'pending');
  const taken = todayDoses.filter((d) => d.status === 'taken');
  const missed = todayDoses.filter((d) => d.status === 'missed');
  const nextDose = pending[0];

  // Notifications are handled globally by <NotificationSetup> in the app layout
  // (runs on all pages, not just dashboard — see components/NotificationSetup.tsx)

  // ── Test: fire notification immediately ────────────────────────────────────
  const handleTestNotification = () => {
    const medLabel = nextDose?.medName ?? 'Test Medication';
    const dosageLabel = nextDose?.dosage ?? '1 tablet';
    const doseId = nextDose?.id ?? 'test';

    // 1. In-app toast — always works, no permissions needed
    toast(`💊 DoseUp Reminder: ${medLabel}`, {
      description: `${dosageLabel} — tap Taken or Not Taken to confirm.`,
      duration: 60000,
      action: {
        label: '✅ Taken',
        onClick: async () => {
          if (nextDose) { await markDoseTaken(nextDose.id, 'manual'); loadMonthData(); }
          toast.success(`✅ ${medLabel} marked as taken!`);
        },
      },
      cancel: {
        label: '❌ Not Taken',
        onClick: async () => {
          if (nextDose) { await markDoseMissed(nextDose.id); loadMonthData(); }
          toast.warning(`❌ ${medLabel} marked as not taken.`);
        },
      },
    });

    // 2. OS popup + SMS + call in background
    void (async () => {
      try {
        await showDoseNotification({
          title: `💊 DoseUp: Time for ${medLabel}`,
          body: `${dosageLabel} — tap Taken or Not Taken to confirm.`,
          doseId,
          tag: `manual-test-${Date.now()}`,
        });
        if (nextDose && profile) {
          await fireFullReminder(nextDose, profile);
        }
      } catch (err) {
        console.error('[DoseUp] Test notification error:', err);
      }
    })();
  };

  // ── Callback: fired by NextDoseCountdown exactly when countdown hits zero ──
  const handleDoseNowReminder = useCallback(() => {
    if (!nextDose) return;
    const medLabel = nextDose.medName;
    const dosageLabel = nextDose.dosage;
    const doseId = nextDose.id;
    console.log(`[DoseUp] ⏰ Countdown hit zero — firing reminder for ${medLabel}`);
    // In-app toast
    toast(`⏰ Time to take ${medLabel}!`, {
      description: `${dosageLabel} — your scheduled dose is due RIGHT NOW.`,
      duration: 60000,
      action: {
        label: '✅ Taken',
        onClick: async () => {
          await markDoseTaken(doseId, 'manual');
          toast.success(`✅ ${medLabel} marked as taken!`);
          loadMonthData();
        },
      },
      cancel: {
        label: '❌ Not Taken',
        onClick: async () => {
          await markDoseMissed(doseId);
          toast.warning(`❌ ${medLabel} marked as not taken.`);
          loadMonthData();
        },
      },
    });
    // OS notification + SMS/call
    void (async () => {
      try {
        await showDoseNotification({
          title: `⏰ DoseUp: Time for ${medLabel}`,
          body: `${dosageLabel} — scheduled dose is due now.`,
          doseId,
          tag: `countdown-${doseId}`,
        });
        if (profile) await fireFullReminder(nextDose, profile);
      } catch (err) {
        console.error('[DoseUp] countdown reminder error:', err);
      }
    })();
  }, [nextDose, profile, loadMonthData]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Greeting */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">
            Good {getGreeting()},{' '}
            <span className="gradient-text">{profile?.name?.split(' ')[0] ?? 'Friend'}</span> 👋
          </h2>
          <p className="text-muted-foreground mt-0.5">
            {format(new Date(), 'EEEE, MMMM d')} · {pending.length} dose{pending.length !== 1 ? 's' : ''} pending today
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleTestNotification}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-guardian-500/10 text-guardian-400 hover:bg-guardian-500/20 transition-colors border border-guardian-500/20"
            title="Fire a test notification, SMS and call for your next pending dose"
          >
            🔔 Test Alert
          </button>
          <Link href="/medications" className="flex items-center gap-1.5 text-sm text-guardian-400 hover:text-guardian-300 transition-colors">
            <Pill className="w-4 h-4" />
            Manage Meds
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Adherence (30d)"
          value={stats ? `${stats.percentage}%` : '—'}
          icon={<TrendingUp className="w-5 h-5" />}
          color={stats ? getRiskColor(stats.riskLevel) : 'text-muted-foreground'}
          subtext={stats?.riskLevel ?? ''}
        />
        <StatCard
          label="Taken Today"
          value={String(taken.length)}
          icon={<CheckCircle2 className="w-5 h-5" />}
          color="text-emerald-400"
          subtext={`of ${todayDoses.length}`}
        />
        <StatCard
          label="Pending Today"
          value={String(pending.length)}
          icon={<Clock className="w-5 h-5" />}
          color="text-amber-400"
          subtext="due"
        />
        <StatCard
          label="Missed Today"
          value={String(missed.length)}
          icon={<XCircle className="w-5 h-5" />}
          color={missed.length > 0 ? 'text-rose-400' : 'text-muted-foreground'}
          subtext="doses"
        />
      </div>

      {/* Overdue banner */}
      {nextDose && (() => {
        const ts = nextDose.scheduledAt as unknown as { toDate?: () => Date; seconds?: number };
        const d = typeof ts.toDate === 'function' ? ts.toDate() : typeof ts.seconds === 'number' ? new Date(ts.seconds * 1000) : new Date(nextDose.scheduledAt as unknown as string);
        return d < new Date();
      })() && (
        <div className="glass-card p-5 border-2 border-rose-500/50 bg-rose-500/5 shadow-lg shadow-rose-500/10">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-3 h-3 rounded-full bg-rose-400 animate-pulse flex-shrink-0" />
            <p className="text-sm font-bold text-rose-300 uppercase tracking-wide">⚠️ Overdue: {nextDose.medName}</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => handleMarkTaken(nextDose)} className="btn-elder-success flex-1">
              <CheckCircle2 className="w-5 h-5" /> I Took It
            </button>
            <Link href={`/verify?doseId=${nextDose.id}`} className="btn-elder-primary flex-1">
              <Camera className="w-5 h-5" /> Camera Verify
            </Link>
          </div>
        </div>
      )}

      {/* ── Countdown + Heatmap ──────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <NextDoseCountdown
          nextDose={nextDose}
          onDue={handleDoseNowReminder}
          onMarkTaken={nextDose ? () => handleMarkTaken(nextDose) : undefined}
        />
        <CalendarHeatmap calendarData={calendarData} />
      </div>
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  return 'Evening';
}

function StatCard({
  label,
  value,
  icon,
  color,
  subtext,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
  subtext?: string;
}) {
  return (
    <div className="mission-card">
      <div className={cn('mb-3', color)}>{icon}</div>
      <div className={cn('text-2xl font-black', color)}>{value}</div>
      <div className="text-xs text-muted-foreground mt-1">{label}</div>
      {subtext && <div className={cn('text-xs font-medium mt-0.5', color)}>{subtext}</div>}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-pulse">
      <div className="h-8 w-64 rounded-lg skeleton" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl skeleton" />
        ))}
      </div>
      <div className="h-28 rounded-xl skeleton" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-64 rounded-xl skeleton" />
        <div className="space-y-4">
          <div className="h-40 rounded-xl skeleton" />
          <div className="h-32 rounded-xl skeleton" />
        </div>
      </div>
    </div>
  );
}
