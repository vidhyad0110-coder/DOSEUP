// ============================================================
// MEDGUARDIAN AI — Scheduler Logic (server-side)
// Runs via /api/cron/run — idempotent, handles all stages
// ============================================================
import { getAdminFirestore } from '@/lib/firebase/admin';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import type { Dose, MedEvent, UserProfile, SchedulerResult, EscalationStage } from '@/types';

const db = () => getAdminFirestore();

// ---------- MAIN SCHEDULER ENTRY POINT ----------
export async function runScheduler(): Promise<SchedulerResult> {
  const result: SchedulerResult = {
    processed: 0,
    reminders: 0,
    escalations: 0,
    missed: 0,
    errors: [],
  };

  const now = new Date();
  const firestore = db();

  try {
    // 1. Get all pending doses whose scheduledAt is in the past
    const pendingSnap = await firestore
      .collection('doses')
      .where('status', '==', 'pending')
      .where('scheduledAt', '<=', Timestamp.fromDate(now))
      .get();

    for (const doseDoc of pendingSnap.docs) {
      const dose = { id: doseDoc.id, ...doseDoc.data() } as Dose;
      result.processed++;

      try {
        // Get user profile
        const userSnap = await firestore.collection('users').doc(dose.uid).get();
        if (!userSnap.exists) continue;
        const user = { uid: dose.uid, ...userSnap.data() } as UserProfile;
        const confirmWindow = user.preferences?.confirmationWindowMinutes ?? 15;
        const scheduledAt = (dose.scheduledAt as unknown as Timestamp).toDate();
        const minutesPast = (now.getTime() - scheduledAt.getTime()) / 60000;

        // Stage 0: First time it's past due — send initial reminder
        if (dose.escalationStage === 0 && !dose.reminderSentAt) {
          await sendInitialReminder(dose, user);
          await firestore.collection('doses').doc(dose.id).update({
            reminderSentAt: Timestamp.fromDate(now),
            escalationStage: 1,
            nextActionAt: Timestamp.fromDate(
              new Date(now.getTime() + confirmWindow * 60000)
            ),
          });
          result.reminders++;
          continue;
        }

        // Check if we need to progress escalation
        if (dose.nextActionAt && dose.escalationStage > 0) {
          const nextActionAt = (dose.nextActionAt as unknown as Timestamp).toDate();
          if (now < nextActionAt) continue; // Not yet time

          if (minutesPast > confirmWindow * 4 + 30) {
            // Mark as missed if way past all escalation windows
            await firestore.collection('doses').doc(dose.id).update({
              status: 'missed',
            });
            await logEvent(dose.uid, dose.id, dose.medName, 'dose_missed', 'user', 'sent', {
              missedAt: now.toISOString(),
            });
            result.missed++;
            continue;
          }

          // Stage 1→2: Escalate to emergency contacts (always SMS + Call)
          if (dose.escalationStage === 1) {
            await escalateToEmergencyContacts(dose, user);
            await firestore.collection('doses').doc(dose.id).update({
              escalationStage: 2,
              nextActionAt: Timestamp.fromDate(new Date(now.getTime() + 10 * 60000)),
            });
            result.escalations++;
          }
          // Stage 2→3: Escalate to nurse
          else if (dose.escalationStage === 2) {
            await escalateToNurse(dose, user);
            await firestore.collection('doses').doc(dose.id).update({
              escalationStage: 3,
              nextActionAt: Timestamp.fromDate(new Date(now.getTime() + 10 * 60000)),
            });
            result.escalations++;
          }
          // Stage 3→4: Escalate to doctor
          else if (dose.escalationStage === 3) {
            await escalateToDoctor(dose, user);
            await firestore.collection('doses').doc(dose.id).update({
              escalationStage: 4,
              nextActionAt: null,
            });
            result.escalations++;
          }
        }
      } catch (err: unknown) {
        result.errors.push(`Dose ${dose.id}: ${(err as Error).message}`);
      }
    }
  } catch (err: unknown) {
    result.errors.push(`Scheduler fatal: ${(err as Error).message}`);
  }

  return result;
}

// ---------- REMINDER (STAGE 0) ----------
async function sendInitialReminder(dose: Dose, user: UserProfile) {
  const message = `⏰ Time to take ${dose.medName} ${dose.dosage}. Please confirm in DOSEUP.`;

  if (user.preferences?.smsReminderEnabled) {
    await callNotifyAPI('/api/notify/sms', {
      to: user.mobile,
      message,
      doseId: dose.id,
      uid: user.uid,
    });
    await logEvent(dose.uid, dose.id, dose.medName, 'reminder_sms', 'user', 'sent', {});
  }

  if (user.preferences?.callReminderEnabled) {
    await callNotifyAPI('/api/notify/call', {
      to: user.mobile,
      message,
      doseId: dose.id,
      uid: user.uid,
    });
    await logEvent(dose.uid, dose.id, dose.medName, 'reminder_call', 'user', 'sent', {});
  }

  if (user.preferences?.emailReminderEnabled && user.email) {
    await callNotifyEmailAPI(user.email, user.name, '💊 DOSEUP: Time for your medication', message, dose.id, dose.uid);
    await logEvent(dose.uid, dose.id, dose.medName, 'reminder_email', 'user', 'sent', { email: user.email });
  }

  if (user.preferences?.inAppEnabled) {
    await logEvent(dose.uid, dose.id, dose.medName, 'inapp_notification', 'user', 'sent', {
      message,
    });
  }
}

// ---------- ESCALATION: EMERGENCY CONTACTS ----------
async function escalateToEmergencyContacts(dose: Dose, user: UserProfile) {
  const msg = buildEscalationMessage(user.name, dose.medName, dose.dosage, (dose.scheduledAt as unknown as Timestamp).toDate());

  const contacts = [
    { contact: user.emergencyContact1, target: 'emergency_contact_1' as const },
    { contact: user.emergencyContact2, target: 'emergency_contact_2' as const },
  ];

  for (const { contact, target } of contacts) {
    if (!contact?.phone && !contact?.email) continue;
    if (contact.phone) {
      await callNotifyAPI('/api/notify/sms', { to: contact.phone, message: msg, doseId: dose.id, uid: dose.uid });
      await logEvent(dose.uid, dose.id, dose.medName, 'escalation_sms', target, 'sent', { contactName: contact.name });
      await callNotifyAPI('/api/notify/call', { to: contact.phone, message: msg, doseId: dose.id, uid: dose.uid });
      await logEvent(dose.uid, dose.id, dose.medName, 'escalation_call', target, 'sent', { contactName: contact.name });
    }
    if (contact.email) {
      await callNotifyEmailAPI(contact.email, contact.name, '🚨 DOSEUP: Medication Alert', msg, dose.id, dose.uid);
      await logEvent(dose.uid, dose.id, dose.medName, 'escalation_email', target, 'sent', { contactName: contact.name, email: contact.email });
    }
  }
}

// ---------- ESCALATION: NURSE ----------
async function escalateToNurse(dose: Dose, user: UserProfile) {
  if (!user.nurse) return;
  const msg = buildEscalationMessage(user.name, dose.medName, dose.dosage, (dose.scheduledAt as unknown as Timestamp).toDate());

  if (user.nurse.phone) {
    await callNotifyAPI('/api/notify/sms', { to: user.nurse.phone, message: msg, doseId: dose.id, uid: dose.uid });
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_sms', 'nurse', 'sent', { contactName: user.nurse.name });
    await callNotifyAPI('/api/notify/call', { to: user.nurse.phone, message: msg, doseId: dose.id, uid: dose.uid });
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_call', 'nurse', 'sent', { contactName: user.nurse.name });
  }
  if (user.nurse.email) {
    await callNotifyEmailAPI(user.nurse.email, user.nurse.name, '🚨 DOSEUP: Medication Alert', msg, dose.id, dose.uid);
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_email', 'nurse', 'sent', { contactName: user.nurse.name, email: user.nurse.email });
  }
}

// ---------- ESCALATION: DOCTOR ----------
async function escalateToDoctor(dose: Dose, user: UserProfile) {
  if (!user.doctor) return;
  const msg = buildEscalationMessage(user.name, dose.medName, dose.dosage, (dose.scheduledAt as unknown as Timestamp).toDate());

  if (user.doctor.phone) {
    await callNotifyAPI('/api/notify/sms', { to: user.doctor.phone, message: msg, doseId: dose.id, uid: dose.uid });
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_sms', 'doctor', 'sent', { contactName: user.doctor.name });
    await callNotifyAPI('/api/notify/call', { to: user.doctor.phone, message: msg, doseId: dose.id, uid: dose.uid });
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_call', 'doctor', 'sent', { contactName: user.doctor.name });
  }
  if (user.doctor.email) {
    await callNotifyEmailAPI(user.doctor.email, user.doctor.name, '🚨 DOSEUP: Medication Alert', msg, dose.id, dose.uid);
    await logEvent(dose.uid, dose.id, dose.medName, 'escalation_email', 'doctor', 'sent', { contactName: user.doctor.name, email: user.doctor.email });
  }
}

// ---------- HELPERS ----------
function buildEscalationMessage(
  patientName: string,
  medName: string,
  dosage: string,
  scheduledAt: Date
): string {
  const timeStr = scheduledAt.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `🚨 DOSEUP Alert: ${patientName} did not confirm taking ${medName} ${dosage} scheduled at ${timeStr}. Please check on them immediately.`;
}

async function callNotifyEmailAPI(
  to: string,
  toName: string,
  subject: string,
  message: string,
  doseId?: string,
  uid?: string
): Promise<void> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  try {
    const response = await fetch(`${baseUrl}/api/notify/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cron-secret': process.env.CRON_SECRET || '',
      },
      body: JSON.stringify({ to, toName, subject, message, doseId, uid }),
    });
    if (!response.ok) {
      console.error('[Email API] Failed:', await response.text());
    }
  } catch (err) {
    console.error('[Email API] Error:', err);
  }
}

async function callNotifyAPI(
  path: string,
  payload: { to: string; message: string; doseId?: string; uid?: string }
): Promise<void> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cron-secret': process.env.CRON_SECRET || '',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      console.error(`Notify API failed: ${path}`, await response.text());
    }
  } catch (err) {
    console.error(`Notify API error: ${path}`, err);
  }
}

async function logEvent(
  uid: string,
  doseId: string,
  medName: string,
  type: MedEvent['type'],
  target: MedEvent['target'],
  status: MedEvent['status'],
  meta: Record<string, unknown>
): Promise<void> {
  try {
    await db().collection('events').add({
      uid,
      doseId,
      medName,
      type,
      target,
      status,
      timestamp: Timestamp.fromDate(new Date()),
      meta,
    });
  } catch (err) {
    console.error('Log event error', err);
  }
}
