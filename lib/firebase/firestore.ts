// ============================================================
// Firestore helper operations — auto-switches to localStorage demo store
// when NEXT_PUBLIC_DEMO_AUTH=true (no Firebase project needed).
// ============================================================

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_AUTH === 'true';

function getDemoUid(): string {
  if (typeof window === 'undefined') return '';
  try {
    const u = JSON.parse(localStorage.getItem('mg_demo_user') || 'null');
    if (!u?.email) return '';
    return 'demo-' + btoa(u.email).replace(/=/g, '').slice(0, 12);
  } catch { return ''; }
}

async function getFirebase() {
  const [
    { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
      query, where, orderBy, limit, Timestamp, onSnapshot },
    { db },
  ] = await Promise.all([import('firebase/firestore'), import('./client')]);
  return { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
    query, where, orderBy, limit, Timestamp, onSnapshot, db };
}

import type { UserProfile, Medication, Dose, MedEvent } from '@/types';

// ─── USER PROFILE ─────────────────────────────────────────────────────────────
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (IS_DEMO) { const { demoGetUserProfile } = await import('../demo-store'); return demoGetUserProfile(uid); }
  const { doc, getDoc, db } = await getFirebase();
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ uid, ...snap.data() } as UserProfile) : null;
}

export async function upsertUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
  if (IS_DEMO) { const { demoUpsertUserProfile } = await import('../demo-store'); return demoUpsertUserProfile(uid, data); }
  const { doc, setDoc, Timestamp, db } = await getFirebase();
  await setDoc(doc(db, 'users', uid), { ...data, updatedAt: Timestamp.now() }, { merge: true });
}

// ─── MEDICATIONS ──────────────────────────────────────────────────────────────
export async function getMedications(uid: string): Promise<Medication[]> {
  if (IS_DEMO) { const { demoGetMedications } = await import('../demo-store'); return demoGetMedications(uid); }
  const { collection, query, where, orderBy, getDocs, db } = await getFirebase();
  const q = query(collection(db, 'medications'), where('uid', '==', uid), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Medication));
}

export async function addMedication(uid: string, data: Omit<Medication, 'id' | 'uid' | 'createdAt'>): Promise<string> {
  if (IS_DEMO) { const { demoAddMedication } = await import('../demo-store'); return demoAddMedication(uid, data); }
  const { collection, addDoc, Timestamp, db } = await getFirebase();
  const ref = await addDoc(collection(db, 'medications'), { ...data, uid, createdAt: Timestamp.now() });
  return ref.id;
}

export async function updateMedication(id: string, data: Partial<Medication>): Promise<void> {
  if (IS_DEMO) { const uid = getDemoUid(); const { demoUpdateMedication } = await import('../demo-store'); return demoUpdateMedication(id, uid, data); }
  const { doc, updateDoc, db } = await getFirebase();
  await updateDoc(doc(db, 'medications', id), data);
}

export async function deleteMedication(id: string): Promise<void> {
  if (IS_DEMO) { const uid = getDemoUid(); const { demoDeleteMedication } = await import('../demo-store'); return demoDeleteMedication(id, uid); }
  const { doc, deleteDoc, db } = await getFirebase();
  await deleteDoc(doc(db, 'medications', id));
}

// ─── DOSES ────────────────────────────────────────────────────────────────────
export async function getDosesForToday(uid: string): Promise<Dose[]> {
  if (IS_DEMO) { const { demoGetDosesForToday } = await import('../demo-store'); return demoGetDosesForToday(uid); }
  const { collection, query, where, orderBy, getDocs, Timestamp, db } = await getFirebase();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const q = query(collection(db, 'doses'), where('uid', '==', uid),
    where('scheduledAt', '>=', Timestamp.fromDate(start)),
    where('scheduledAt', '<=', Timestamp.fromDate(end)), orderBy('scheduledAt', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Dose));
}

export async function getDosesForDateRange(uid: string, startDate: Date, endDate: Date): Promise<Dose[]> {
  if (IS_DEMO) { const { demoGetDosesForDateRange } = await import('../demo-store'); return demoGetDosesForDateRange(uid, startDate, endDate); }
  const { collection, query, where, orderBy, getDocs, Timestamp, db } = await getFirebase();
  const q = query(collection(db, 'doses'), where('uid', '==', uid),
    where('scheduledAt', '>=', Timestamp.fromDate(startDate)),
    where('scheduledAt', '<=', Timestamp.fromDate(endDate)), orderBy('scheduledAt', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Dose));
}

export async function markDoseTaken(doseId: string, method: 'manual' | 'camera'): Promise<void> {
  if (IS_DEMO) { const uid = getDemoUid(); const { demoMarkDoseTaken } = await import('../demo-store'); return demoMarkDoseTaken(uid, doseId, method); }
  const { doc, updateDoc, Timestamp, db } = await getFirebase();
  await updateDoc(doc(db, 'doses', doseId), { status: 'taken', takenAt: Timestamp.now(), verificationMethod: method });
}

export async function markDoseMissed(doseId: string): Promise<void> {
  if (IS_DEMO) { const uid = getDemoUid(); const { demoMarkDoseMissed } = await import('../demo-store'); return demoMarkDoseMissed(uid, doseId); }
  const { doc, updateDoc, Timestamp, db } = await getFirebase();
  await updateDoc(doc(db, 'doses', doseId), { status: 'missed', missedAt: Timestamp.now() });
}

export async function updateDose(doseId: string, data: Partial<Dose>): Promise<void> {
  if (IS_DEMO) { const uid = getDemoUid(); const { demoUpdateDose } = await import('../demo-store'); return demoUpdateDose(uid, doseId, data); }
  const { doc, updateDoc, db } = await getFirebase();
  await updateDoc(doc(db, 'doses', doseId), data);
}

// ─── EVENTS ───────────────────────────────────────────────────────────────────
export async function addEvent(data: Omit<MedEvent, 'id'>): Promise<string> {
  if (IS_DEMO) { const { demoAddEvent } = await import('../demo-store'); return demoAddEvent(data); }
  const { collection, addDoc, Timestamp, db } = await getFirebase();
  const ref = await addDoc(collection(db, 'events'), { ...data, timestamp: Timestamp.now() });
  return ref.id;
}

export async function getRecentEvents(uid: string, limitCount = 50): Promise<MedEvent[]> {
  if (IS_DEMO) { const { demoGetRecentEvents } = await import('../demo-store'); return demoGetRecentEvents(uid, limitCount); }
  const { collection, query, where, orderBy, limit, getDocs, db } = await getFirebase();
  const q = query(collection(db, 'events'), where('uid', '==', uid), orderBy('timestamp', 'desc'), limit(limitCount));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MedEvent));
}

export function subscribeToEvents(uid: string, callback: (events: MedEvent[]) => void, limitCount = 50): () => void {
  if (IS_DEMO) {
    let unsub: (() => void) | undefined;
    import('../demo-store').then(({ demoSubscribeToEvents }) => { unsub = demoSubscribeToEvents(uid, callback, limitCount); });
    return () => unsub?.();
  }
  let unsubFn = () => {};
  getFirebase().then(({ collection, query, where, orderBy, limit, onSnapshot, db }) => {
    const q = query(collection(db, 'events'), where('uid', '==', uid), orderBy('timestamp', 'desc'), limit(limitCount));
    unsubFn = onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MedEvent))));
  });
  return () => unsubFn();
}

export function subscribeToDosesToday(uid: string, callback: (doses: Dose[]) => void): () => void {
  if (IS_DEMO) {
    let unsub: (() => void) | undefined;
    import('../demo-store').then(({ demoSubscribeToDosesToday }) => { unsub = demoSubscribeToDosesToday(uid, callback); });
    return () => unsub?.();
  }
  let unsubFn = () => {};
  getFirebase().then(({ collection, query, where, orderBy, onSnapshot, Timestamp, db }) => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);
    const q = query(collection(db, 'doses'), where('uid', '==', uid),
      where('scheduledAt', '>=', Timestamp.fromDate(start)),
      where('scheduledAt', '<=', Timestamp.fromDate(end)), orderBy('scheduledAt', 'asc'));
    unsubFn = onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Dose))));
  });
  return () => unsubFn();
}