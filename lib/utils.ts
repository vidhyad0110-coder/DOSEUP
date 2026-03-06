// ============================================================
// General utility helpers
// ============================================================
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, isToday, isTomorrow } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function maskPhone(phone: string): string {
  if (!phone || phone.length < 6) return phone;
  return phone.slice(0, 3) + '****' + phone.slice(-3);
}

/** Converts any timestamp shape → Date. Handles real Timestamps, plain {seconds} objects (after JSON round-trip), and Date instances. */
function toDate(ts: Timestamp | Date | { seconds: number; nanoseconds?: number } | null | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof (ts as Timestamp).toDate === 'function') return (ts as Timestamp).toDate();
  // Plain object from localStorage (toDate was lost in JSON serialization)
  if (typeof (ts as { seconds: number }).seconds === 'number') {
    return new Date((ts as { seconds: number }).seconds * 1000);
  }
  return null;
}

export function formatTimestamp(ts: Timestamp | Date | null | undefined): string {
  const date = toDate(ts);
  if (!date) return '—';
  if (isToday(date)) return `Today at ${format(date, 'h:mm a')}`;
  if (isTomorrow(date)) return `Tomorrow at ${format(date, 'h:mm a')}`;
  return format(date, 'MMM d, h:mm a');
}

export function timeAgo(ts: Timestamp | Date | null | undefined): string {
  const date = toDate(ts);
  if (!date) return '—';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function parseTimeString(timeStr: string): { hours: number; minutes: number } {
  const [h, m] = timeStr.split(':').map(Number);
  return { hours: h, minutes: m };
}

export function getNextDoseTime(times: string[]): string | null {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const sorted = [...times].sort();

  for (const t of sorted) {
    const { hours, minutes } = parseTimeString(t);
    const doseMinutes = hours * 60 + minutes;
    if (doseMinutes > currentMinutes) {
      return format(new Date().setHours(hours, minutes, 0, 0), 'h:mm a');
    }
  }
  // All past — return first of tomorrow
  if (sorted.length > 0) {
    const { hours, minutes } = parseTimeString(sorted[0]);
    return `Tomorrow ${format(new Date().setHours(hours, minutes, 0, 0), 'h:mm a')}`;
  }
  return null;
}

export function getRiskColor(risk: 'Low' | 'Medium' | 'High'): string {
  return risk === 'Low' ? 'text-emerald-400' : risk === 'Medium' ? 'text-amber-400' : 'text-rose-400';
}

export function getRiskBg(risk: 'Low' | 'Medium' | 'High'): string {
  return risk === 'Low'
    ? 'bg-emerald-500/20 border-emerald-500/30'
    : risk === 'Medium'
    ? 'bg-amber-500/20 border-amber-500/30'
    : 'bg-rose-500/20 border-rose-500/30';
}

export function getStatusColor(status: 'taken' | 'missed' | 'pending'): string {
  return status === 'taken'
    ? 'text-emerald-400'
    : status === 'missed'
    ? 'text-rose-400'
    : 'text-amber-400';
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true' || process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

// Build today's dose instances (used for seeding and display)
export function buildTodayDoses(
  medications: Array<{
    id: string;
    uid: string;
    name: string;
    dosage: string;
    times: string[];
  }>
): Array<{ medId: string; uid: string; medName: string; dosage: string; scheduledAt: Date }> {
  const result = [];
  const today = new Date();

  for (const med of medications) {
    for (const timeStr of med.times) {
      const { hours, minutes } = parseTimeString(timeStr);
      const scheduledAt = new Date(today);
      scheduledAt.setHours(hours, minutes, 0, 0);
      result.push({
        medId: med.id,
        uid: med.uid,
        medName: med.name,
        dosage: med.dosage,
        scheduledAt,
      });
    }
  }

  return result.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}
