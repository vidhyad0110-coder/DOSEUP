// ============================================================
// Adherence calculations + Adherence Twin heuristics
// ============================================================
import type { Dose, AdherenceStats, AdherenceTwin, RiskLevel } from '@/types';
import { format, subDays, isAfter, isBefore, parseISO } from 'date-fns';

/** Safely converts any timestamp shape → Date (handles plain {seconds} after JSON round-trip). */
function tsToDate(ts: unknown): Date {
  if (!ts) return new Date(0);
  if (ts instanceof Date) return ts;
  if (typeof (ts as { toDate?: unknown }).toDate === 'function') return (ts as { toDate: () => Date }).toDate();
  if (typeof (ts as { seconds?: unknown }).seconds === 'number') return new Date((ts as { seconds: number }).seconds * 1000);
  return new Date(ts as string);
}

export function calculateAdherence(doses: Dose[]): AdherenceStats {
  const past = doses.filter((d) => d.status !== 'pending');
  const taken = past.filter((d) => d.status === 'taken');
  const missed = past.filter((d) => d.status === 'missed');

  const total = past.length;
  const percentage = total === 0 ? 100 : Math.round((taken.length / total) * 100);

  let riskLevel: RiskLevel = 'Low';
  if (percentage < 60) riskLevel = 'High';
  else if (percentage < 80) riskLevel = 'Medium';

  return {
    percentage,
    riskLevel,
    totalDoses: total,
    takenDoses: taken.length,
    missedDoses: missed.length,
  };
}

export function buildAdherenceTwin(doses: Dose[]): AdherenceTwin {
  const stats = calculateAdherence(doses);
  const reasons: string[] = [];
  let score = stats.percentage;

  // Heuristic 1: Recent missed dose (last 48h)
  const now = new Date();
  const recent = doses.filter((d) => {
    const scheduled = tsToDate(d.scheduledAt);
    return (
      d.status === 'missed' &&
      now.getTime() - scheduled.getTime() < 48 * 60 * 60 * 1000
    );
  });
  if (recent.length > 0) {
    reasons.push(`${recent.length} missed dose${recent.length > 1 ? 's' : ''} in the last 48 hours`);
    score -= 15;
  }

  // Heuristic 2: Late confirmations (taken > 30 min after scheduled)
  const lateConfirmed = doses.filter((d) => {
    if (d.status !== 'taken' || !d.takenAt) return false;
    const scheduled = tsToDate(d.scheduledAt);
    const taken = tsToDate(d.takenAt);
    return taken.getTime() - scheduled.getTime() > 30 * 60 * 1000;
  });
  if (lateConfirmed.length >= 2) {
    reasons.push(`${lateConfirmed.length} doses confirmed late (>30 min)`);
    score -= 8;
  }

  // Heuristic 3: Consistent missed time pattern
  const missedHours = doses
    .filter((d) => d.status === 'missed')
    .map((d) => tsToDate(d.scheduledAt).getHours());
  const morningMissed = missedHours.filter((h) => h < 10).length;
  const eveningMissed = missedHours.filter((h) => h >= 20).length;
  if (morningMissed >= 2) reasons.push('Pattern: frequently misses morning doses');
  if (eveningMissed >= 2) reasons.push('Pattern: frequently misses evening doses');

  // Normalize score
  score = Math.max(0, Math.min(100, score));

  let riskLevel: RiskLevel = 'Low';
  if (score < 60) riskLevel = 'High';
  else if (score < 80) riskLevel = 'Medium';

  if (reasons.length === 0) {
    reasons.push('Consistent medication intake over the past 30 days');
    reasons.push('No concerning time-of-day patterns detected');
  }

  const predictionMap: Record<RiskLevel, string> = {
    Low: 'Predicted adherence today: Strong. Keep up the great work!',
    Medium: 'Predicted adherence today: Moderate. Extra reminders recommended.',
    High: 'Predicted adherence today: At Risk. Caregiver alert may be triggered.',
  };

  return {
    riskLevel,
    score,
    reasons: reasons.slice(0, 3),
    prediction: predictionMap[riskLevel],
  };
}

// Generate daily doses from medication schedule for a given date range
export function generateDoseSchedule(
  medication: {
    id: string;
    uid: string;
    name: string;
    dosage: string;
    times: string[];
    frequency: string;
    weekDays?: number[];
    startDate: string;
    endDate?: string | null;
  },
  startDate: Date,
  endDate: Date
): Array<{ medId: string; uid: string; medName: string; dosage: string; scheduledAt: Date }> {
  const doses: Array<{
    medId: string;
    uid: string;
    medName: string;
    dosage: string;
    scheduledAt: Date;
  }> = [];

  const medStart = parseISO(medication.startDate);
  const medEnd = medication.endDate ? parseISO(medication.endDate) : null;

  let current = new Date(startDate);
  current.setHours(0, 0, 0, 0);

  while (current <= endDate) {
    if (isBefore(current, medStart)) {
      current = new Date(current.getTime() + 86400000);
      continue;
    }
    if (medEnd && isAfter(current, medEnd)) break;

    const dayOfWeek = current.getDay();
    const shouldInclude =
      medication.frequency === 'daily' ||
      (medication.frequency === 'weekly' && medication.weekDays?.includes(dayOfWeek));

    if (shouldInclude) {
      for (const timeStr of medication.times) {
        const [hours, minutes] = timeStr.split(':').map(Number);
        const scheduledAt = new Date(current);
        scheduledAt.setHours(hours, minutes, 0, 0);
        doses.push({
          medId: medication.id,
          uid: medication.uid,
          medName: medication.name,
          dosage: medication.dosage,
          scheduledAt,
        });
      }
    }

    current = new Date(current.getTime() + 86400000);
  }

  return doses;
}

// Calendar heat map data
export function buildCalendarData(doses: Dose[]): Map<string, 'taken' | 'missed' | 'pending' | 'mixed'> {
  const map = new Map<string, { taken: number; missed: number; pending: number }>();

  for (const dose of doses) {
    const date = format(
      tsToDate(dose.scheduledAt),
      'yyyy-MM-dd'
    );
    const existing = map.get(date) || { taken: 0, missed: 0, pending: 0 };
    existing[dose.status]++;
    map.set(date, existing);
  }

  const result = new Map<string, 'taken' | 'missed' | 'pending' | 'mixed'>();
  for (const [date, counts] of Array.from(map.entries())) {
    if (counts.missed > 0 && counts.taken > 0) result.set(date, 'mixed');
    else if (counts.missed > 0) result.set(date, 'missed');
    else if (counts.taken > 0) result.set(date, 'taken');
    else result.set(date, 'pending');
  }
  return result;
}
