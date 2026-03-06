import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { to, toName, subject, message, doseId, uid } = body as {
      to: string;
      toName?: string;
      subject?: string;
      message: string;
      doseId?: string;
      uid?: string;
    };

    if (!to || !message) {
      return NextResponse.json({ error: 'Missing required fields: to, message' }, { status: 400 });
    }

    const isDemo =
      !process.env.GMAIL_USER ||
      !process.env.GMAIL_APP_PASSWORD;

    if (isDemo) {
      console.log(`[Email Demo] To: ${to} | Subject: ${subject} | Msg: ${message}`);
      return NextResponse.json({
        success: true,
        demo: true,
        messageId: `DEMO_${Date.now()}`,
        message: 'Email simulated (demo mode — set GMAIL_USER and GMAIL_APP_PASSWORD to enable)',
      });
    }

    const nodemailer = require('nodemailer');

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    const htmlBody = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#f9f9f9;border-radius:8px">
        <div style="background:#0f172a;padding:16px 24px;border-radius:8px 8px 0 0">
          <h1 style="color:#ffffff;margin:0;font-size:22px">💊 DOSEUP</h1>
        </div>
        <div style="background:#ffffff;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e2e8f0">
          ${toName ? `<p style="color:#64748b;margin:0 0 12px">Dear <strong>${toName}</strong>,</p>` : ''}
          <div style="background:#fef2f2;border-left:4px solid #ef4444;padding:16px;border-radius:4px;margin-bottom:16px">
            <p style="margin:0;color:#1e293b;font-size:15px;line-height:1.6">${message}</p>
          </div>
          <p style="color:#94a3b8;font-size:12px;margin-top:24px">
            This is an automated alert from DOSEUP — Medication Adherence Platform.
          </p>
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: `"DOSEUP Alerts" <${process.env.GMAIL_USER}>`,
      to,
      subject: subject || '💊 DOSEUP Medication Alert',
      text: message,
      html: htmlBody,
    });

    console.log(`[Email] Sent to ${to}: messageId=${info.messageId}`);

    return NextResponse.json({ success: true, demo: false, messageId: info.messageId });
  } catch (error: unknown) {
    console.error('[Email] Error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
