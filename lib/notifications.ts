// ============================================================
// DoseUp — Client-side notification manager
// Handles browser notifications + demo SMS/email reminders
// ============================================================
import type { Dose, UserProfile } from '@/types';

// ─── Permission ───────────────────────────────────────────────────────────────
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

// ─── Service Worker registration ─────────────────────────────────────────────
let _swReg: ServiceWorkerRegistration | null = null;

export async function registerNotificationSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    // Register the SW (no-op if already registered)
    await navigator.serviceWorker.register('/notification-sw.js', { scope: '/' });
    // Wait until the SW is fully active — avoids the installing→active race
    _swReg = await navigator.serviceWorker.ready;
    console.log('[DoseUp] ✅ Notification SW active');
    return _swReg;
  } catch (err) {
    console.warn('[DoseUp] SW registration failed:', err);
    return null;
  }
}

// ─── Show a persistent dose notification ─────────────────────────────────────
export async function showDoseNotification(opts: {
  title: string;
  body: string;
  doseId: string;
  tag?: string;
}): Promise<void> {
  if (typeof Notification === 'undefined') return;

  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    console.warn('[DoseUp] 🔕 OS notification blocked — browser permission not granted. Open browser settings and allow notifications for localhost.');
    return;
  }

  const tag = opts.tag ?? `dose-${opts.doseId}`;

  try {
    if ('serviceWorker' in navigator) {
      // Use the REGISTRATION to show the notification — works even when page is in background.
      // This avoids the sw.active race (registration is always available once SW is registered).
      const reg = _swReg ?? (await navigator.serviceWorker.ready.catch(() => null));
      if (reg) {
        await reg.showNotification(opts.title, {
          body: opts.body,
          tag,
          requireInteraction: true,
          vibrate: [200, 100, 200, 100, 200],
          data: { doseId: opts.doseId },
          actions: [
            { action: 'taken',     title: '✅ Taken' },
            { action: 'not_taken', title: '❌ Not Taken' },
          ],
        } as any);
        return;
      }
    }
    // Fallback: basic Notification API (no actions)
    new Notification(opts.title, { body: opts.body, tag, requireInteraction: true });
  } catch (err) {
    console.warn('[DoseUp] showDoseNotification error:', err);
  }
}

// ─── Send demo SMS reminder via API ──────────────────────────────────────────
async function apiPost(path: string, body: object) {
  try {
    await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch { /* never block UI */ }
}

export async function sendSmsReminder(dose: Dose, profile: UserProfile): Promise<void> {
  const phone = (profile.mobile || '').trim();
  if (!phone) {
    console.warn('[DoseUp] ⚠️  SMS SKIPPED — no mobile number saved in profile. Go to /profile and enter your phone number.');
    return;
  }
  const message = `DoseUp Reminder: Time to take your ${dose.medName} ${dose.dosage}. Please open the DoseUp app to confirm.`;
  console.log(`[DoseUp] 📱 Sending SMS to ${phone} for dose: ${dose.medName}`);
  const res = await fetch('/api/notify/sms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: phone, message, doseId: dose.id, uid: dose.uid, medName: dose.medName }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.demo) {
    console.log('[DoseUp] 📱 SMS simulated (demo/Twilio not configured)');
  } else if (json.success) {
    console.log(`[DoseUp] 📱 SMS sent! SID=${json.sid}`);
  } else {
    console.error('[DoseUp] 📱 SMS failed:', json.error);
  }
}

export async function sendCallReminder(dose: Dose, profile: UserProfile): Promise<void> {
  const phone = (profile.mobile || '').trim();
  if (!phone) {
    console.warn('[DoseUp] ⚠️  CALL SKIPPED — no mobile number saved in profile. Go to /profile and enter your phone number.');
    return;
  }
  const message = `This is DoseUp. Time to take your ${dose.medName}, ${dose.dosage}. Please open the DoseUp app to confirm.`;
  console.log(`[DoseUp] 📞 Calling ${phone} for dose: ${dose.medName}`);
  const res = await fetch('/api/notify/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: phone, message, doseId: dose.id, uid: dose.uid }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.demo) {
    console.log('[DoseUp] 📞 Call simulated (demo/Twilio not configured)');
  } else if (json.success) {
    console.log(`[DoseUp] 📞 Call initiated! SID=${json.sid}`);
  } else {
    console.error('[DoseUp] 📞 Call failed:', json.error);
  }
}

export async function sendEmailReminder(dose: Dose, profile: UserProfile): Promise<void> {
  const email = profile.email;
  if (!email) { console.warn('[DoseUp] No email in profile — email skipped'); return; }
  const message = `It's time to take your ${dose.medName} (${dose.dosage}). Please open the DoseUp app to confirm.`;
  console.log(`[DoseUp] Sending email to ${email}`);
  await apiPost('/api/notify/email', { to: email, toName: profile.name, subject: `💊 DoseUp: Time for ${dose.medName}`, message, doseId: dose.id, uid: dose.uid });
}

// Keep old names as aliases for backward compat
export const sendDemoSmsReminder = sendSmsReminder;
export const sendDemoEmailReminder = sendEmailReminder;

// ─── Log a notification event to the demo-store timeline ─────────────────────
export async function logNotificationEvent(
  dose: Dose,
  type: 'reminder_sms' | 'reminder_email' | 'inapp_notification',
): Promise<void> {
  try {
    const { demoAddEvent, tsFromDate } = await import('./demo-store');
    const fakeTs = tsFromDate(new Date());
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await demoAddEvent({
      uid: dose.uid,
      doseId: dose.id,
      medName: dose.medName,
      type,
      target: 'user',
      status: 'demo',
      timestamp: fakeTs as any,
      meta: { method: 'client_side_demo' },
    });
  } catch { /* non-critical */ }
}

// ─── Full reminder: browser notification + SMS + phone call + email ──────────
export async function fireFullReminder(dose: Dose, profile: UserProfile | null): Promise<void> {
  const ts = dose.scheduledAt as unknown as { toDate?: () => Date; seconds?: number };
  const scheduledMs = typeof ts.toDate === 'function' ? ts.toDate().getTime() : (ts.seconds ?? 0) * 1000;
  const isOverdue = scheduledMs < Date.now();

  const name   = dose.medName;
  const dosage = dose.dosage;
  const title  = isOverdue ? `⚠️ Overdue: ${name}` : `💊 Time to take ${name}`;
  const body   = isOverdue
    ? `Your ${name} ${dosage} was due. Take it now!`
    : `Time to take your ${name} ${dosage}.`;

  // ── Diagnostic summary ─────────────────────────────────────────────────────
  const hasMobile = !!(profile?.mobile?.trim());
  const hasEmail  = !!(profile?.email?.trim());
  const prefs     = profile?.preferences;
  console.log(
    `[DoseUp] 🔔 fireFullReminder: ${name} | overdue=${isOverdue} | mobile=${hasMobile ? profile!.mobile : 'MISSING'} | email=${hasEmail ? profile!.email : 'MISSING'}\n` +
    `         prefs: sms=${prefs?.smsReminderEnabled ?? true} call=${prefs?.callReminderEnabled ?? true} email=${prefs?.emailReminderEnabled ?? true}`,
  );

  // 1. Browser/OS notification (always)
  await showDoseNotification({ title, body, doseId: dose.id });

  if (!profile) {
    console.warn('[DoseUp] ⚠️  Profile not loaded — SMS/Call/Email skipped. Make sure you saved your profile at /profile.');
    await logNotificationEvent(dose, 'inapp_notification');
    return;
  }

  // 2. SMS — fires at scheduled time AND when overdue
  const smsEnabled = prefs?.smsReminderEnabled !== false;   // default ON
  if (smsEnabled) {
    await sendSmsReminder(dose, profile);
  } else {
    console.log('[DoseUp] SMS disabled in profile preferences');
  }

  // 3. Voice call — fires at scheduled time AND when overdue
  const callEnabled = prefs?.callReminderEnabled !== false; // default ON
  if (callEnabled) {
    await sendCallReminder(dose, profile);
  } else {
    console.log('[DoseUp] Call disabled in profile preferences');
  }

  // 4. Email
  const emailEnabled = prefs?.emailReminderEnabled !== false; // default ON
  if (emailEnabled) {
    await sendEmailReminder(dose, profile);
  } else {
    console.log('[DoseUp] Email disabled in profile preferences');
  }

  // 5. Log to timeline
  await logNotificationEvent(dose, 'inapp_notification');
  if (hasMobile) await logNotificationEvent(dose, 'reminder_sms');
  if (hasEmail)  await logNotificationEvent(dose, 'reminder_email');
}
