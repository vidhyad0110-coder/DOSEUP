'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { registerNotificationSW, requestNotificationPermission, fireFullReminder } from '@/lib/notifications';
import { subscribeToDosesToday, markDoseTaken, markDoseMissed } from '@/lib/firebase/firestore';
import { toast } from 'sonner';
import type { Dose, UserProfile } from '@/types';

// ─── Dedup: only blocks re-fire within 2 minutes (prevents same-second double-fire)
// Uses module-level Map (not sessionStorage) so Test Alert clicks don't block real timers
const _notifiedAt = new Map<string, number>();
function isAlreadyNotified(doseId: string): boolean {
  const t = _notifiedAt.get(doseId);
  return !!t && Date.now() - t < 2 * 60 * 1000; // 2-minute dedup only
}
function markNotified(doseId: string) {
  _notifiedAt.set(doseId, Date.now());
  // Clean up old entries
  const cutoff = Date.now() - 10 * 60 * 1000;
  _notifiedAt.forEach((v, k) => { if (v < cutoff) _notifiedAt.delete(k); });
}

function getScheduledMs(dose: Dose): number {
  const ts = dose.scheduledAt as unknown as { toDate?: () => Date; seconds?: number };
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

async function fireReminder(dose: Dose, profile: UserProfile | null) {
  if (isAlreadyNotified(dose.id)) return;
  markNotified(dose.id);

  const scheduledMs = getScheduledMs(dose);
  const isOverdue = scheduledMs < Date.now();
  const scheduled = new Date(scheduledMs).toLocaleTimeString();

  console.log(`[DoseUp] 🔔 FIRING reminder for ${dose.medName} @ ${scheduled}`);

  // 1. In-app toast FIRST — always visible regardless of any other failure
  toast(
    isOverdue ? `⚠️ Missed: ${dose.medName}` : `💊 Time for ${dose.medName}`,
    {
      description: isOverdue
        ? `${dose.dosage} — overdue! Take it now.`
        : `${dose.dosage} — due at ${scheduled}.`,
      duration: 60000,
      action: {
        label: '✅ Taken',
        onClick: async () => {
          await markDoseTaken(dose.id, 'manual');
          toast.success(`✅ ${dose.medName} marked as taken!`);
        },
      },
      cancel: {
        label: '❌ Not Taken',
        onClick: async () => {
          await markDoseMissed(dose.id);
          toast.warning(`❌ ${dose.medName} marked as not taken.`);
        },
      },
    },
  );

  // 2. OS notification + SMS + call (non-blocking — runs after toast renders)
  void fireFullReminder(dose, profile).catch((err) => {
    console.error('[DoseUp] fireFullReminder error:', err);
  });
}

export function NotificationSetup() {
  const { user, profile } = useAuth();
  const profileRef = useRef<UserProfile | null>(profile);
  useEffect(() => { profileRef.current = profile; }, [profile]);

  // ── One-time SW + permission setup ───────────────────────────────────────
  useEffect(() => {
    // Clear dedup map on fresh mount so every page load gets a clean slate
    _notifiedAt.clear();
    try { 
      sessionStorage.removeItem('doseup_notified_ids');
      sessionStorage.removeItem('doseup_notified_v2');
    } catch { /* ignore */ }

    // Pre-register SW and get permission NOW — before any dose timer fires
    // so showDoseNotification doesn't hit the SW-not-active race
    registerNotificationSW().then(() => {
      requestNotificationPermission().then((perm) => {
        console.log(`[DoseUp] 🔔 Notification permission: ${perm}`);
        if (perm === 'denied') {
          console.warn('[DoseUp] ⚠️  Notifications blocked in browser. Go to browser settings → Site Settings → Notifications → Allow for this site.');
        }
      });
    });

    if (!('serviceWorker' in navigator)) return;
    const handler = async (event: MessageEvent) => {
      const { type, doseId } = event.data ?? {};
      if (!doseId) return;
      if (type === 'SW_MARK_TAKEN') {
        await markDoseTaken(doseId, 'manual');
        toast.success('✅ Dose marked as taken!');
      }
      if (type === 'SW_MARK_NOT_TAKEN') {
        await markDoseMissed(doseId);
        toast.warning('❌ Dose marked as not taken.');
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  // ── Precise timers + 15s polling backup ─────────────────────────────────
  useEffect(() => {
    if (!user) return;

    // Map of doseId → setTimeout handle
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    let latestDoses: Dose[] = [];

    function scheduleDoses(doses: Dose[]) {
      latestDoses = doses;
      const now = Date.now();

      for (const dose of doses) {
        if (dose.status !== 'pending') {
          // Cancel timer if dose was already taken/missed
          if (timers.has(dose.id)) {
            clearTimeout(timers.get(dose.id)!);
            timers.delete(dose.id);
          }
          continue;
        }

        const scheduledMs = getScheduledMs(dose);
        if (!scheduledMs) continue;

        const delayMs = scheduledMs - now;
        const scheduledStr = new Date(scheduledMs).toLocaleTimeString();

        // Skip only if dose was scheduled on a PREVIOUS day (not today)
        const scheduledDate = new Date(scheduledMs);
        const today = new Date();
        const isToday =
          scheduledDate.getFullYear() === today.getFullYear() &&
          scheduledDate.getMonth() === today.getMonth() &&
          scheduledDate.getDate() === today.getDate();
        if (!isToday) continue;

        if (delayMs <= 0) {
          // Overdue (any amount, as long as it's today) — fire if not yet notified
          if (!isAlreadyNotified(dose.id)) {
            console.log(`[DoseUp] ⚡ Overdue: ${dose.medName} @ ${scheduledStr}`);
            fireReminder(dose, profileRef.current);
          }
        } else if (!timers.has(dose.id)) {
          // Set precise timer to fire at exact scheduled time
          console.log(`[DoseUp] ⏰ Timer set: ${dose.medName} @ ${scheduledStr} (in ${(delayMs / 60000).toFixed(1)} min)`);
          const handle = setTimeout(() => {
            console.log(`[DoseUp] 🔔 Timer fired: ${dose.medName} @ ${scheduledStr}`);
            fireReminder(dose, profileRef.current);
            timers.delete(dose.id);
          }, delayMs);
          timers.set(dose.id, handle);
        }
      }
    }

    // 5-second poll — catches doses that become due while the tab is active
    const poll = setInterval(() => scheduleDoses(latestDoses), 5 * 1000);

    // ── Page Visibility handler ───────────────────────────────────────────
    // Browsers throttle JS timers when a tab is backgrounded/minimised.
    // When the user returns, immediately re-check so nothing is missed.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        console.log('[DoseUp] 👁️ Tab visible — re-checking doses for missed timers');
        scheduleDoses(latestDoses);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const unsubDoses = subscribeToDosesToday(user.uid, (doses: Dose[]) => {
      scheduleDoses(doses);
    });

    return () => {
      timers.forEach((h) => clearTimeout(h));
      timers.clear();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubDoses();
    };
  }, [user]);

  return null;
}

