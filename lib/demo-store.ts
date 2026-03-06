/**
 * Demo store: localStorage-based implementation of all Firestore operations.
 * Used when NEXT_PUBLIC_DEMO_AUTH=true (no Firebase project or emulator needed).
 */
import type { UserProfile, Medication, Dose, MedEvent, EscalationStage } from '@/types';

function now() {
  return { toDate: () => new Date(), seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
}
function tsFromDate(d: Date) {
  return { toDate: () => d, seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0 };
}

function nanoid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function getStore<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}
function setStore<T>(key: string, data: T[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}
function getOne<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function setOne<T>(key: string, data: T) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

// listeners for real-time subs simulation
const listeners: Map<string, Set<() => void>> = new Map();
function notify(channel: string) {
  listeners.get(channel)?.forEach((fn) => fn());
}
function subscribe(channel: string, fn: () => void) {
  if (!listeners.has(channel)) listeners.set(channel, new Set());
  listeners.get(channel)!.add(fn);
  return () => listeners.get(channel)?.delete(fn);
}

// ─── USER PROFILE ────────────────────────────────────────────────────────────
export async function demoGetUserProfile(uid: string): Promise<UserProfile | null> {
  return getOne<UserProfile>(`mg_profile_${uid}`);
}

export async function demoUpsertUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
  const existing = getOne<UserProfile>(`mg_profile_${uid}`) || ({ uid } as UserProfile);
  setOne(`mg_profile_${uid}`, { ...existing, ...data, uid, updatedAt: now() });
  notify(`profile_${uid}`);
}

// ─── MEDICATIONS ─────────────────────────────────────────────────────────────
export async function demoGetMedications(uid: string): Promise<Medication[]> {
  return getStore<Medication>(`mg_meds_${uid}`).sort(
    (a, b) => ((b.createdAt as unknown as { seconds: number })?.seconds || 0) - ((a.createdAt as unknown as { seconds: number })?.seconds || 0)
  );
}

/** Generate dose entries for `today` for a single medication if they don't exist yet. */
function generateTodayDosesForMed(uid: string, med: Medication): void {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  // Date-range check
  if (med.startDate && med.startDate > todayStr) return;
  if (med.endDate && med.endDate < todayStr) return;

  // Weekly frequency: only on specified weekdays
  if (med.frequency === 'weekly') {
    const dayOfWeek = today.getDay();
    if (!med.weekDays?.includes(dayOfWeek)) return;
  }

  const doses = getStore<Dose>(`mg_doses_${uid}`);

  for (const timeStr of (med.times || [])) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const scheduledDate = new Date(today);
    scheduledDate.setHours(hours, minutes, 0, 0);

    // Skip if a dose already exists for this med at this exact time today
    const exists = doses.some((d) => {
      const dt =
        typeof d.scheduledAt === 'object' && 'seconds' in (d.scheduledAt as object)
          ? new Date((d.scheduledAt as unknown as { seconds: number }).seconds * 1000)
          : new Date(d.scheduledAt as unknown as string);
      return (
        d.medId === med.id &&
        dt.getFullYear() === today.getFullYear() &&
        dt.getMonth() === today.getMonth() &&
        dt.getDate() === today.getDate() &&
        dt.getHours() === hours &&
        dt.getMinutes() === minutes
      );
    });

    if (!exists) {
      doses.push({
        id: nanoid(),
        uid,
        medId: med.id,
        medName: med.name,
        dosage: med.dosage,
        scheduledAt: tsFromDate(scheduledDate),
        status: 'pending' as const,
        takenAt: null,
        verificationMethod: null,
        reminderSentAt: null,
        escalationStage: 0 as const,
        nextActionAt: null,
        createdAt: now(),
      } as unknown as Dose);
    }
  }

  setStore(`mg_doses_${uid}`, doses);
}

/** Ensure today doses exist for ALL stored medications (backfill on subscribe). */
function ensureTodayDosesForAllMeds(uid: string): void {
  const meds = getStore<Medication>(`mg_meds_${uid}`);
  for (const med of meds) generateTodayDosesForMed(uid, med);
}

export async function demoAddMedication(uid: string, data: Omit<Medication, 'id' | 'uid' | 'createdAt'>): Promise<string> {
  const id = nanoid();
  const meds = getStore<Medication>(`mg_meds_${uid}`);
  const med = { ...data, id, uid, createdAt: now() } as unknown as Medication;
  meds.push(med);
  setStore(`mg_meds_${uid}`, meds);
  // Auto-create today's dose entries for the new medication
  generateTodayDosesForMed(uid, med);
  notify(`meds_${uid}`);
  notify(`doses_${uid}`);
  return id;
}

export async function demoUpdateMedication(id: string, uid: string, data: Partial<Medication>): Promise<void> {
  const meds = getStore<Medication>(`mg_meds_${uid}`).map((m) => (m.id === id ? { ...m, ...data } : m));
  setStore(`mg_meds_${uid}`, meds);
  notify(`meds_${uid}`);
}

export async function demoDeleteMedication(id: string, uid: string): Promise<void> {
  const meds = getStore<Medication>(`mg_meds_${uid}`).filter((m) => m.id !== id);
  setStore(`mg_meds_${uid}`, meds);
  notify(`meds_${uid}`);
}

// ─── DOSES ────────────────────────────────────────────────────────────────────
export async function demoGetDosesForToday(uid: string): Promise<Dose[]> {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  return getStore<Dose>(`mg_doses_${uid}`).filter((d) => {
    const t = typeof d.scheduledAt === 'object' && 'seconds' in (d.scheduledAt as object)
      ? new Date((d.scheduledAt as { seconds: number }).seconds * 1000)
      : new Date(d.scheduledAt as unknown as string);
    return t >= start && t <= end;
  }).sort((a, b) => {
    const ta = (a.scheduledAt as unknown as { seconds: number }).seconds || 0;
    const tb = (b.scheduledAt as unknown as { seconds: number }).seconds || 0;
    return ta - tb;
  });
}

export async function demoGetDosesForDateRange(uid: string, startDate: Date, endDate: Date): Promise<Dose[]> {
  return getStore<Dose>(`mg_doses_${uid}`).filter((d) => {
    const t = typeof d.scheduledAt === 'object' && 'seconds' in (d.scheduledAt as object)
      ? new Date((d.scheduledAt as { seconds: number }).seconds * 1000)
      : new Date(d.scheduledAt as unknown as string);
    return t >= startDate && t <= endDate;
  });
}

export async function demoMarkDoseTaken(uid: string, doseId: string, method: 'manual' | 'camera'): Promise<void> {
  const doses = getStore<Dose>(`mg_doses_${uid}`).map((d) =>
    d.id === doseId ? { ...d, status: 'taken' as const, takenAt: now(), verificationMethod: method } : d
  );
  setStore(`mg_doses_${uid}`, doses);
  notify(`doses_${uid}`);
}

export async function demoMarkDoseMissed(uid: string, doseId: string): Promise<void> {
  const doses = getStore<Dose>(`mg_doses_${uid}`).map((d) =>
    d.id === doseId ? { ...d, status: 'missed' as const } : d
  );
  setStore(`mg_doses_${uid}`, doses);
  notify(`doses_${uid}`);
}

export async function demoUpdateDose(uid: string, doseId: string, data: Partial<Dose>): Promise<void> {
  const doses = getStore<Dose>(`mg_doses_${uid}`).map((d) => (d.id === doseId ? { ...d, ...data } : d));
  setStore(`mg_doses_${uid}`, doses);
  notify(`doses_${uid}`);
}

export async function demoAddDose(uid: string, data: Omit<Dose, 'id'>): Promise<string> {
  const id = nanoid();
  const doses = getStore<Dose>(`mg_doses_${uid}`);
  doses.push({ ...data, id });
  setStore(`mg_doses_${uid}`, doses);
  notify(`doses_${uid}`);
  return id;
}

// ─── EVENTS ──────────────────────────────────────────────────────────────────
export async function demoAddEvent(data: Omit<MedEvent, 'id'>): Promise<string> {
  const id = nanoid();
  const uid = data.uid;
  const events = getStore<MedEvent>(`mg_events_${uid}`);
  events.push({ ...data, id, timestamp: now() } as MedEvent);
  setStore(`mg_events_${uid}`, events);
  notify(`events_${uid}`);
  return id;
}

export async function demoGetRecentEvents(uid: string, limitCount = 50): Promise<MedEvent[]> {
  return getStore<MedEvent>(`mg_events_${uid}`)
    .sort((a, b) => ((b.timestamp as unknown as { seconds: number })?.seconds || 0) - ((a.timestamp as unknown as { seconds: number })?.seconds || 0))
    .slice(0, limitCount);
}

export function demoSubscribeToEvents(uid: string, callback: (events: MedEvent[]) => void, limitCount = 50): () => void {
  const run = () => demoGetRecentEvents(uid, limitCount).then(callback);
  run();
  return subscribe(`events_${uid}`, run);
}

export function demoSubscribeToDosesToday(uid: string, callback: (doses: Dose[]) => void): () => void {
  // Backfill any existing meds that don't have today's doses yet
  ensureTodayDosesForAllMeds(uid);
  const run = () => demoGetDosesForToday(uid).then(callback);
  run();
  return subscribe(`doses_${uid}`, run);
}

// ─── SEED HELPERS ─────────────────────────────────────────────────────────────
export function demoClearAll(uid: string) {
  ['profile', 'meds', 'doses', 'events'].forEach((k) => {
    if (k === 'profile') localStorage.removeItem(`mg_${k}_${uid}`);
    else setStore(`mg_${k}s_${uid}`, []);
  });
}

// Re-export tsFromDate for scheduler seeding
export { tsFromDate, nanoid };
