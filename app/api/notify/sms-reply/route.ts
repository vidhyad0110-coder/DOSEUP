// ============================================================
// DoseUp — Twilio SMS Reply Webhook  POST /api/notify/sms-reply
//
// Twilio calls this URL when the user replies to a reminder SMS.
// Configure in Twilio Console → Phone Numbers → Your number →
//   Messaging → "A message comes in" → Webhook → this URL.
//
// For local dev use ngrok: ngrok http 3000
// Set webhook to: https://<your-ngrok-id>.ngrok.io/api/notify/sms-reply
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { lookupPendingReply, clearPendingReply } from '@/lib/sms-reply-store';

export const runtime = 'nodejs';

const IS_DEMO_AUTH = process.env.NEXT_PUBLIC_DEMO_AUTH === 'true';

// Twilio posts application/x-www-form-urlencoded
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const from    = (formData.get('From')  as string | null)?.trim() ?? '';
    const rawBody = (formData.get('Body')  as string | null)?.trim() ?? '';
    const reply   = rawBody.toUpperCase();

    console.log(`[SMS Reply] From: ${from} | Body: "${rawBody}"`);

    // Look up which dose this phone was reminded about
    const pending = lookupPendingReply(from);

    if (!pending) {
      console.log('[SMS Reply] No pending dose found for this number — ignoring.');
      return twimlResponse('No active reminder found for your number. Open the DoseUp app to manage your medications.');
    }

    const { doseId, uid, medName } = pending;

    // Normalise reply
    const isTaken    = ['TAKEN', 'YES', 'Y', '1', 'DONE', 'OK', 'CONFIRM'].includes(reply);
    const isNotTaken = ['NOT TAKEN', 'NOTTAKEN', 'NO', 'N', 'SKIP', 'SKIPPED', '0', 'MISS', 'MISSED'].includes(reply);

    if (!isTaken && !isNotTaken) {
      return twimlResponse(
        `DoseUp: Reply TAKEN to confirm you took ${medName}, or NOT TAKEN if you skipped it.`
      );
    }

    // Update dose status
    if (IS_DEMO_AUTH) {
      // Demo mode: update localStorage via demo-store server-side is not possible
      // Log it — the demo-store is browser-only, so this is best-effort on the server
      console.log(`[SMS Reply] DEMO — dose ${doseId} would be marked ${isTaken ? 'taken' : 'missed'}`);
    } else {
      try {
        const { getAdminFirestore } = await import('@/lib/firebase/admin');
        const { Timestamp }         = await import('firebase-admin/firestore');
        const db = getAdminFirestore();

        if (isTaken) {
          await db.doc(`doses/${doseId}`).update({
            status: 'taken',
            takenAt: Timestamp.now(),
            verificationMethod: 'sms_reply',
          });
          // Log event
          await db.collection('events').add({
            uid, doseId, medName,
            type: 'manual_confirm',
            target: 'user',
            status: 'sent',
            timestamp: Timestamp.now(),
            meta: { method: 'sms_reply', from },
          });
          console.log(`[SMS Reply] ✅ Dose ${doseId} marked TAKEN via SMS reply`);
        } else {
          await db.doc(`doses/${doseId}`).update({
            status: 'missed',
            missedAt: Timestamp.now(),
          });
          await db.collection('events').add({
            uid, doseId, medName,
            type: 'dose_missed',
            target: 'user',
            status: 'sent',
            timestamp: Timestamp.now(),
            meta: { method: 'sms_reply', from },
          });
          console.log(`[SMS Reply] ❌ Dose ${doseId} marked MISSED via SMS reply`);
        }
      } catch (err) {
        console.error('[SMS Reply] Firestore update error:', err);
      }
    }

    clearPendingReply(from);

    const confirmMsg = isTaken
      ? `✅ Got it! Your ${medName} dose has been marked as taken. Stay healthy!`
      : `📋 Noted. Your ${medName} dose has been recorded as skipped. Open DoseUp to reschedule if needed.`;

    return twimlResponse(confirmMsg);
  } catch (err) {
    console.error('[SMS Reply] Unhandled error:', err);
    return twimlResponse('DoseUp: Sorry, something went wrong. Please open the app to update your dose.');
  }
}

// Return a TwiML plain-text response to Twilio (no Twilio SDK needed for this)
function twimlResponse(message: string) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(message)}</Message>
</Response>`;
  return new NextResponse(xml, {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  });
}

function escapeXml(str: string) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
