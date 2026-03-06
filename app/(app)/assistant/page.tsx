'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getDosesForDateRange, getDosesForToday } from '@/lib/firebase/firestore';
import { calculateAdherence } from '@/lib/adherence';
import type { ChatMessage, Dose } from '@/types';
import { toast } from 'sonner';
import { Send, Mic, MicOff, Volume2, VolumeX, Bot, User, Shield, Sparkles, MessageCircle, Stethoscope, Brain, X } from 'lucide-react';
import { cn, formatTimestamp } from '@/lib/utils';
import { format, subDays } from 'date-fns';
import { Avatar } from '@/components/assistant/Avatar';

const SUGGESTED = [
  'Did I take my medicine today?',
  'What is my next dose?',
  'Why is my risk level high?',
  'How can I improve my adherence?',
];

const MEDIBUDDY_INTRO = `Hi! I'm MediBuddy 👋 — your personal medication companion.

I can help you:
• Check if you took your medicine today
• Tell you about your next dose
• Explain your adherence status
• Answer general medication questions

I do **not** send reminders — I'm Q&A only. What would you like to know?`;

export default function AssistantPage() {
  const { user, profile } = useAuth();
  const [launched, setLaunched] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: MEDIBUDDY_INTRO,
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');  // live transcript preview
  const [speechSupported, setSpeechSupported] = useState(true);
  const [context, setContext] = useState<Record<string, unknown>>({});

  // Check speech support on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SR = (window as unknown as Record<string, unknown>).SpeechRecognition ||
                 (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
      setSpeechSupported(!!SR);
    }
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<unknown>(null);
  const sendMessageRef = useRef<(text: string) => void>(() => {});

  // Load context (today's doses + adherence)
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      try {
        const today = await getDosesForToday(user.uid);
        const thirtyDays = await getDosesForDateRange(user.uid, subDays(new Date(), 30), new Date());
        const adherence = calculateAdherence(thirtyDays);
        const nextDose = today.find((d) => d.status === 'pending');

        setContext({
          todaySchedule: today.map((d) => ({
            med: d.medName,
            dosage: d.dosage,
            time: formatTimestamp(d.scheduledAt as unknown as Date),
            status: d.status,
          })),
          adherencePercent: adherence.percentage,
          riskLevel: adherence.riskLevel,
          lastTaken: today.filter((d) => d.status === 'taken').map((d) => ({
            med: d.medName,
            time: formatTimestamp(d.takenAt as unknown as Date),
          })),
          nextDose: nextDose
            ? { med: nextDose.medName, time: formatTimestamp(nextDose.scheduledAt as unknown as Date) }
            : null,
          patientName: profile?.name ?? 'Patient',
          date: format(new Date(), 'MMMM d, yyyy'),
        });
      } catch {
        // Context load optional
      }
    };
    load();
  }, [user, profile]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const speak = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined') return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    utterance.volume = 1;
    utterance.onstart = () => setIsTalking(true);
    utterance.onend = () => setIsTalking(false);
    window.speechSynthesis.speak(utterance);
  };

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || loading) return;

    const userMsg: ChatMessage = { role: 'user', content: text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg].map((m) => ({ role: m.role, content: m.content })),
          context,
        }),
      });

      if (!res.ok) throw new Error('AI request failed');
      const data = await res.json();
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: data.message,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      speak(data.message);
    } catch {
      toast.error('AI assistant unavailable. Check GROQ_API_KEY.');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'I\'m having trouble connecting right now. Please check your internet connection or try again shortly.',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, context, ttsEnabled, loading]);

  // Keep ref always pointing to latest sendMessage to avoid stale closures in recognition callbacks
  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const startListening = () => {
    // If already listening, stop
    if (isListening) {
      const rec = recognitionRef.current as { stop: () => void } | null;
      rec?.stop();
      setIsListening(false);
      setInterimText('');
      return;
    }

    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error('Speech recognition not supported in this browser. Try Chrome or Edge.');
      setSpeechSupported(false);
      return;
    }

    const recognition = new (SpeechRecognition as new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      start: () => void;
      stop: () => void;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void;
      onerror: (e: { error: string }) => void;
      onend: () => void;
    })();

    recognition.lang = 'en-US';
    recognition.continuous = true;   // keep listening until we get a final result
    recognition.interimResults = true; // show live text

    let capturedFinal = '';

    recognition.onresult = (e) => {
      let interim = '';
      let final = '';
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) {
          final += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      if (final) {
        capturedFinal = final.trim();
        setInput(capturedFinal);
        setInterimText('');
        // Stop after we have a final result
        recognition.stop();
      } else {
        setInterimText(interim);
      }
    };

    recognition.onerror = (e) => {
      if (e.error === 'not-allowed') {
        toast.error('Microphone access denied. Allow mic permission and try again.');
        setSpeechSupported(false);
      } else if (e.error === 'no-speech') {
        toast('No speech detected — try speaking louder or closer to the mic.');
      } else if (e.error === 'network') {
        toast.error('Speech recognition needs an internet connection.');
      } else {
        toast.error(`Mic error: ${e.error}`);
      }
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
      // Auto-send using the ref to avoid stale closure
      if (capturedFinal) {
        setTimeout(() => sendMessageRef.current(capturedFinal), 100);
        setInput('');
      }
    };

    recognition.start();
    recognitionRef.current = recognition;
    setIsListening(true);
    setInterimText('');
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-[calc(100vh-8rem)]">
      {/* --- Launch Gate --- */}
      {!launched && (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 py-10">
          <div className="relative">
            <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-guardian-500/30 to-emerald-500/30 border-2 border-guardian-500/40 flex items-center justify-center shadow-lg">
              <Bot className="w-14 h-14 text-guardian-400" />
            </div>
            <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-emerald-500 border-2 border-background flex items-center justify-center">
              <span className="text-xs text-white font-bold">AI</span>
            </span>
          </div>
          <div>
            <h2 className="text-3xl font-bold gradient-text">MediBuddy</h2>
            <p className="text-muted-foreground mt-1 text-base">Your personal medication Q&amp;A companion</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-lg">
            {[
              { icon: Stethoscope, text: 'Check today\'s doses' },
              { icon: Brain, text: 'Understand your adherence' },
              { icon: MessageCircle, text: 'Ask any med question' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-card border border-border">
                <Icon className="w-6 h-6 text-guardian-400" />
                <p className="text-sm text-muted-foreground text-center">{text}</p>
              </div>
            ))}
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 max-w-sm">
            <p className="text-xs text-amber-300 flex items-center gap-2">
              <Shield className="w-4 h-4 flex-shrink-0" />
              MediBuddy provides information only — not medical advice. Always consult your doctor.
            </p>
          </div>
          <button
            onClick={() => setLaunched(true)}
            className="flex items-center gap-3 px-8 py-4 rounded-2xl bg-guardian-500 hover:bg-guardian-400 text-white font-bold text-lg transition-all shadow-lg shadow-guardian-500/30 hover:shadow-guardian-500/50 hover:scale-105"
          >
            <MessageCircle className="w-6 h-6" />
            Launch MediBuddy
          </button>
        </div>
      )}

      {/* --- Chat Interface --- */}
      {launched && (<>
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Bot className="w-6 h-6 text-guardian-400" />
            MediBuddy
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">Q&amp;A only · No reminders · Powered by Groq</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setTtsEnabled((v) => !v); if (isTalking) window.speechSynthesis.cancel(); }}
            className={cn('w-9 h-9 rounded-xl flex items-center justify-center border transition-all', ttsEnabled ? 'bg-guardian-500/20 border-guardian-500/30 text-guardian-400' : 'bg-muted border-border text-muted-foreground')}
            title={ttsEnabled ? 'Mute voice responses' : 'Enable voice responses'}
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setLaunched(false)}
            className="w-9 h-9 rounded-xl flex items-center justify-center border bg-muted border-border text-muted-foreground hover:text-foreground transition-all"
            title="Close MediBuddy"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 mb-4 flex-shrink-0">
        <Shield className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <p className="text-xs text-amber-300">
          This AI provides schedule information and general guidance only. It cannot prescribe medications or provide medical diagnoses.
        </p>
      </div>

      <div className="flex flex-1 gap-4 overflow-hidden min-h-0">
        {/* Avatar panel */}
        <div className="hidden md:flex flex-col items-center gap-3 w-24 flex-shrink-0">
          <Avatar isTalking={isTalking} isLoading={loading} />
          <p className="text-xs text-center text-muted-foreground">
            {isTalking ? 'Speaking…' : loading ? 'Thinking…' : 'Ready'}
          </p>
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={cn(
                  'flex gap-3',
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                )}
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                    msg.role === 'user'
                      ? 'bg-guardian-500/20 text-guardian-400'
                      : 'bg-emerald-500/20 text-emerald-400'
                  )}
                >
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div
                  className={cn(
                    'max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
                    msg.role === 'user'
                      ? 'bg-guardian-500/20 text-foreground border border-guardian-500/20'
                      : 'bg-card border border-border text-foreground'
                  )}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {msg.timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-card border border-border rounded-2xl px-4 py-3">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="w-2 h-2 rounded-full bg-guardian-500 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested prompts */}
          {messages.length <= 1 && (
            <div className="flex gap-2 flex-wrap my-3">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-guardian-500/10 border border-guardian-500/20 text-guardian-400 text-xs hover:bg-guardian-500/20 transition-all"
                >
                  <Sparkles className="w-3 h-3" />
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="flex flex-col gap-2 pt-3 border-t border-border flex-shrink-0">
            {/* Listening indicator */}
            {isListening && (
              <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30">
                <div className="flex items-center gap-1 flex-shrink-0">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="w-1 rounded-full bg-rose-400 animate-bounce"
                      style={{
                        height: `${10 + (i % 2) * 8}px`,
                        animationDelay: `${i * 0.1}s`,
                        animationDuration: '0.6s',
                      }}
                    />
                  ))}
                </div>
                <p className="text-sm text-rose-300 font-medium flex-1">
                  {interimText ? (
                    <span className="italic">&ldquo;{interimText}&rdquo;</span>
                  ) : (
                    'Listening… speak now'
                  )}
                </p>
                <span className="text-xs text-rose-400/70">tap 🎙️ to stop</span>
              </div>
            )}

            <div className="flex gap-2">
              <div className="flex-1 relative">
                <input
                  value={isListening ? interimText : input}
                  onChange={(e) => { if (!isListening) setInput(e.target.value); }}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !isListening && sendMessage(input)}
                  placeholder={isListening ? '🎙️ Listening — speak now…' : 'Ask MediBuddy anything…'}
                  className={cn(
                    'w-full h-12 px-4 rounded-xl border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:border-transparent transition-all',
                    isListening
                      ? 'bg-rose-500/5 border-rose-500/40 focus:ring-rose-500 text-rose-200'
                      : 'bg-input border-border focus:ring-guardian-500'
                  )}
                  readOnly={isListening}
                  disabled={loading && !isListening}
                />
              </div>

              {/* Mic button — always visible */}
              {speechSupported && (
                <button
                  onClick={startListening}
                  disabled={loading && !isListening}
                  title={isListening ? 'Stop listening' : 'Speak to MediBuddy'}
                  className={cn(
                    'w-12 h-12 rounded-xl flex items-center justify-center border transition-all flex-shrink-0',
                    isListening
                      ? 'bg-rose-500 border-rose-400 text-white shadow-lg shadow-rose-500/40 scale-110'
                      : 'bg-muted border-border text-muted-foreground hover:bg-rose-500/10 hover:border-rose-500/40 hover:text-rose-400'
                  )}
                >
                  {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              )}

              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || loading || isListening}
                className="w-12 h-12 rounded-xl bg-guardian-500 hover:bg-guardian-400 text-white flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>

            {speechSupported && !isListening && (
              <p className="text-xs text-center text-muted-foreground/60">
                🎙️ Tap the mic button to speak · Auto-sends when you stop talking
              </p>
            )}
            {!speechSupported && (
              <p className="text-xs text-center text-amber-400/70">
                ⚠️ Voice input not supported in this browser — try Chrome or Edge
              </p>
            )}
          </div>
        </div>
      </div>
      </> )} {/* end launched chat */}
    </div>
  );
}
