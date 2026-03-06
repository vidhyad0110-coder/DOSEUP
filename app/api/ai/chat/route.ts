import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatRequestBody {
  messages: ChatMessage[];
  context?: Record<string, unknown>;
}

const SYSTEM_PROMPT = `You are MediBuddy, a compassionate and knowledgeable medication adherence helper for elderly patients.

YOUR PURPOSE:
- Help users understand their medication schedule
- Answer questions about when to take medications and what they are for (general information only)
- Encourage adherence and celebrate streaks
- Answer questions about the DOSEUP app
- Explain what adherence scores and risk levels mean

STRICT RULES — YOU MUST FOLLOW THESE:
1. NEVER prescribe medications or recommend changing doses
2. NEVER diagnose medical conditions
3. NEVER suggest stopping or adjusting any medication — always say "consult your doctor"
4. If asked for medical advice beyond schedule information, politely decline and suggest they contact their healthcare provider
5. Keep responses concise and easy to understand (the user may be elderly)
6. Use simple language, avoid jargon
7. Be warm, patient, and encouraging

RESPONSE STYLE:
- Short, clear sentences
- Bullet points for lists
- Friendly and caring tone
- If the user seems confused or distressed, gently encourage them to call their doctor or emergency contact`;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const { messages, context } = body;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'Missing required field: messages' }, { status: 400 });
    }

    // Build system message with context injection
    let systemContent = SYSTEM_PROMPT;
    if (context && Object.keys(context).length > 0) {
      systemContent += `\n\nCURRENT PATIENT CONTEXT (use this to answer questions accurately):`;
      const name = context.patientName ?? context.userName;
      if (name) systemContent += `\n- Patient name: ${name}`;
      if (context.date) systemContent += `\n- Today's date: ${context.date}`;
      if (context.adherencePercent !== undefined)
        systemContent += `\n- 30-day adherence rate: ${context.adherencePercent}%`;
      if (context.riskLevel) systemContent += `\n- Current risk level: ${context.riskLevel}`;

      if (context.todaySchedule) {
        const schedule = Array.isArray(context.todaySchedule)
          ? (context.todaySchedule as Array<{med:string;dosage:string;time:string;status:string}>)
              .map((d) => `  • ${d.med} ${d.dosage} at ${d.time} [${d.status}]`)
              .join('\n')
          : String(context.todaySchedule);
        systemContent += `\n- Today's medication schedule:\n${schedule}`;
      }

      if (context.lastTaken && Array.isArray(context.lastTaken) && (context.lastTaken as unknown[]).length > 0) {
        const taken = (context.lastTaken as Array<{med:string;time:string}>)
          .map((d) => `${d.med} at ${d.time}`)
          .join(', ');
        systemContent += `\n- Already taken today: ${taken}`;
      }

      if (context.nextDose) {
        const nd = context.nextDose as {med?:string;time?:string} | string;
        systemContent += typeof nd === 'object'
          ? `\n- Next dose: ${nd.med} at ${nd.time}`
          : `\n- Next dose: ${nd}`;
      }
    }

    const isDemoMode =
      process.env.DEMO_MODE === 'true' || !process.env.GROQ_API_KEY;

    if (isDemoMode) {
      const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
      const demoReply = generateDemoReply(lastUserMessage?.content ?? '', context ?? {});

      await new Promise((r) => setTimeout(r, 600 + Math.random() * 800));

      return NextResponse.json({ message: demoReply, demo: true });
    }

    // Real Groq call
    const Groq = (await import('groq-sdk')).default;
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const completion = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL ?? 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: systemContent },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
      max_tokens: 512,
      temperature: 0.7,
    });

    const responseText =
      completion.choices?.[0]?.message?.content?.trim() ??
      "I'm sorry, I couldn't generate a response. Please try again.";

    return NextResponse.json({ message: responseText, demo: false });
  } catch (error: unknown) {
    console.error('[AI Chat] Error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

function generateDemoReply(
  userMessage: string,
  context: Record<string, unknown>
): string {
  const lower = userMessage.toLowerCase();
  const userName = (context.patientName ?? context.userName ?? '') as string;
  const adherencePercent = (context.adherencePercent ?? 85) as number;

  if (lower.includes('schedule') || lower.includes('today') || lower.includes('dose')) {
    if (context.todaySchedule) {
      const schedule = Array.isArray(context.todaySchedule)
        ? (context.todaySchedule as Array<{med:string;dosage:string;time:string;status:string}>)
            .map((d) => `• ${d.med} ${d.dosage} at ${d.time} [${d.status}]`).join('\n')
        : String(context.todaySchedule);
      return `Here is your schedule for today:\n\n${schedule}\n\nRemember to take each dose on time!`;
    }
    return 'Your medication schedule is set up in the Medications section. Make sure to take each dose on time!';
  }

  if (lower.includes('adherence') || lower.includes('score') || lower.includes('percent')) {
    return `Your 30-day adherence rate is **${adherencePercent}%**. ${adherencePercent >= 90 ? "That's excellent — keep it up!" : adherencePercent >= 70 ? "Good progress! Let's aim for 90%+." : "Let's work on improving this. Try setting reminders for each dose."}`;
  }

  if (lower.includes('miss') || lower.includes('forgot')) {
    return "Don't worry — it happens to everyone. If you missed a dose recently, mark it as missed in the app and take your next scheduled dose as normal. If you're unsure what to do, please contact your doctor or nurse.";
  }

  if (lower.includes('side effect') || lower.includes('pain') || lower.includes('feeling')) {
    return "I'm not able to give medical advice about symptoms or side effects. Please contact your doctor or healthcare provider. If it's an emergency, call emergency services immediately.";
  }

  if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
    return `Hello${userName ? ', ' + userName : ''}! 👋 I'm MediBuddy. I can help you with your medication schedule, adherence tracking, and app questions. What would you like to know?`;
  }

  if (lower.includes('next dose') || lower.includes('when')) {
    if (context.nextDose) {
      const nd = context.nextDose as {med?:string;time?:string} | string;
      const ndStr = typeof nd === 'object' ? `${nd.med} at ${nd.time}` : String(nd);
      return `Your next scheduled dose is: **${ndStr}**.`;
    }
    return "I don't see an upcoming dose right now. Check the Dashboard for your full schedule.";
  }

  return "That's a great question! I'm here to help with your medication schedule and adherence. For specific medical advice, please consult your doctor or healthcare provider. Is there anything about your DOSEUP schedule I can help with?";
}
