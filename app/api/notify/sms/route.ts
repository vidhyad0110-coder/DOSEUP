import { NextRequest, NextResponse } from 'next/server';
import { storePendingReply } from '@/lib/sms-reply-store';

export const runtime = 'nodejs';

const IS_DEMO_AUTH = process.env.NEXT_PUBLIC_DEMO_AUTH === 'true';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { to, message, doseId, uid, medName } = body as {
      to: string;
      message: string;
      doseId?: string;
      uid?: string;
      medName?: string;
    };

    if (!to || !message) {
      return NextResponse.json({ error: 'Missing required fields: to, message' }, { status: 400 });
    }

    // Append reply instructions to every SMS
    const fullMessage = `${message}\n\nReply TAKEN to confirm you took it, or NOT TAKEN if you skipped it.`;

    const isDemoMode =
      IS_DEMO_AUTH ||
      process.env.DEMO_MODE === 'true' ||
      !process.env.TWILIO_ACCOUNT_SID ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_FROM_NUMBER;

    // Store phone→dose mapping for reply handling
    if (doseId && uid) {
      storePendingReply(to, doseId, uid, medName ?? 'medication');
    }

    if (isDemoMode) {
      console.log(`[SMS Demo] To: ${to} | Msg: ${fullMessage}`);

      if (uid) {
        await logSmsEvent(uid, doseId, to, message, 'demo');
      }

      return NextResponse.json({
        success: true,
        demo: true,
        sid: `DEMO_${Date.now()}`,
        message: 'SMS simulated (demo mode)',
      });
    }

    // Real Twilio send
    const twilio = require('twilio');
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

    const msg = await client.messages.create({
      body: fullMessage,
      from: process.env.TWILIO_FROM_NUMBER,
      to,
    });

    console.log(`[SMS] Sent to ${to}: SID=${msg.sid}`);

    if (uid) {
      await logSmsEvent(uid, doseId, to, message, 'sent');
    }

    return NextResponse.json({ success: true, demo: false, sid: msg.sid });
  } catch (error: unknown) {
    console.error('[SMS] Error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

async function logSmsEvent(
  uid: string,
  doseId: string | undefined,
  to: string,
  message: string,
  status: 'sent' | 'demo' | 'failed'
) {
  // In demo auth mode, Firebase Admin is unavailable — just log to console
  if (IS_DEMO_AUTH) {
    console.log(`[SMS Event] uid=${uid} status=${status} to=${to} msg=${message.slice(0, 80)}`);
    return;
  }
  try {
    const { getAdminFirestore } = await import('@/lib/firebase/admin');
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    await db.collection('events').add({
      uid,
      doseId: doseId ?? null,
      type: 'reminder_sms',
      target: 'user',
      status,
      timestamp: Timestamp.fromDate(new Date()),
      meta: { to, messagePreview: message.slice(0, 100) },
    });
  } catch (err) {
    console.error('[SMS] Event log error:', err);
  }
}
