import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const IS_DEMO_AUTH = process.env.NEXT_PUBLIC_DEMO_AUTH === 'true';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { to, message, doseId, uid } = body as {
      to: string;
      message: string;
      doseId?: string;
      uid?: string;
    };

    if (!to) {
      return NextResponse.json({ error: 'Missing required field: to' }, { status: 400 });
    }

    // Use provided message or a sensible default
    const voiceText = (message || 'This is DoseUp, your medication reminder. It is time to take your medication. Please open the DoseUp app to confirm.').trim();

    const isDemoMode =
      IS_DEMO_AUTH ||
      process.env.DEMO_MODE === 'true' ||
      !process.env.TWILIO_ACCOUNT_SID ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_FROM_NUMBER;

    if (isDemoMode) {
      console.log(`[Call Demo] To: ${to} | Msg: ${voiceText}`);

      if (uid) {
        await logCallEvent(uid, doseId, to, 'demo');
      }

      return NextResponse.json({
        success: true,
        demo: true,
        sid: `DEMO_CALL_${Date.now()}`,
        message: 'Call simulated (demo mode)',
      });
    }

    // Build TwiML for voice message
    const twimlMessage = `<Response>
      <Say voice="Polly.Joanna" language="en-US">${voiceText}</Say>
      <Pause length="1"/>
      <Say voice="Polly.Joanna" language="en-US">${voiceText}</Say>
      <Pause length="1"/>
    </Response>`;

    const twimlBinUrl = process.env.TWILIO_TWIML_BIN_URL;

    const twilio = require('twilio');
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

    const call = await client.calls.create({
      to,
      from: process.env.TWILIO_FROM_NUMBER,
      twiml: twimlBinUrl ? undefined : twimlMessage,
      url: twimlBinUrl ?? undefined,
    });

    console.log(`[Call] Initiated to ${to}: SID=${call.sid}`);

    if (uid) {
      await logCallEvent(uid, doseId, to, 'sent');
    }

    return NextResponse.json({ success: true, demo: false, sid: call.sid });
  } catch (error: unknown) {
    console.error('[Call] Error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

async function logCallEvent(
  uid: string,
  doseId: string | undefined,
  to: string,
  status: 'sent' | 'demo' | 'failed'
) {
  if (IS_DEMO_AUTH) {
    console.log(`[Call Event] uid=${uid} status=${status} to=${to}`);
    return;
  }
  try {
    const { getAdminFirestore } = await import('@/lib/firebase/admin');
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    await db.collection('events').add({
      uid,
      doseId: doseId ?? null,
      type: 'reminder_call',
      target: 'user',
      status,
      timestamp: Timestamp.fromDate(new Date()),
      meta: { to },
    });
  } catch (err) {
    console.error('[Call] Event log error:', err);
  }
}
