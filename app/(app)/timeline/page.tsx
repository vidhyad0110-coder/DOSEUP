'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToEvents } from '@/lib/firebase/firestore';
import type { MedEvent } from '@/types';
import { format } from 'date-fns';
import {
  MessageSquare,
  Phone,
  Bell,
  Camera,
  CheckCircle2,
  XCircle,
  Bot,
  ShieldAlert,
  Activity,
  Filter,
  Mail,
} from 'lucide-react';
import { cn, timeAgo } from '@/lib/utils';

/** Safely converts any timestamp shape → Date (survives JSON round-trip from localStorage). */
function tsToDate(ts: unknown): Date {
  if (!ts) return new Date(0);
  if (ts instanceof Date) return ts;
  if (typeof (ts as { toDate?: unknown }).toDate === 'function') return (ts as { toDate: () => Date }).toDate();
  if (typeof (ts as { seconds?: unknown }).seconds === 'number') return new Date((ts as { seconds: number }).seconds * 1000);
  return new Date(ts as string);
}

const EVENT_CONFIG: Record<MedEvent['type'], { icon: React.ComponentType<{ className?: string }>; label: string; color: string }> = {
  reminder_sms: { icon: MessageSquare, label: 'SMS Reminder', color: 'text-guardian-400 bg-guardian-500/20' },
  reminder_call: { icon: Phone, label: 'Phone Call Reminder', color: 'text-guardian-400 bg-guardian-500/20' },
  reminder_email: { icon: Mail, label: 'Email Reminder', color: 'text-sky-400 bg-sky-500/20' },
  inapp_notification: { icon: Bell, label: 'In-App Alert', color: 'text-amber-400 bg-amber-500/20' },
  escalation_sms: { icon: ShieldAlert, label: 'Escalation SMS', color: 'text-rose-400 bg-rose-500/20' },
  escalation_call: { icon: Phone, label: 'Escalation Call', color: 'text-rose-400 bg-rose-500/20' },
  escalation_email: { icon: Mail, label: 'Escalation Email', color: 'text-rose-400 bg-rose-500/20' },
  camera_detect: { icon: Camera, label: 'Camera Detection', color: 'text-emerald-400 bg-emerald-500/20' },
  manual_confirm: { icon: CheckCircle2, label: 'Manual Confirmation', color: 'text-emerald-400 bg-emerald-500/20' },
  ai_query: { icon: Bot, label: 'AI Query', color: 'text-purple-400 bg-purple-500/20' },
  dose_taken: { icon: CheckCircle2, label: 'Dose Taken', color: 'text-emerald-400 bg-emerald-500/20' },
  dose_missed: { icon: XCircle, label: 'Dose Missed', color: 'text-rose-400 bg-rose-500/20' },
};

const TARGET_LABELS: Record<MedEvent['target'], string> = {
  user: 'You',
  emergency_contact_1: 'Emergency Contact 1',
  emergency_contact_2: 'Emergency Contact 2',
  nurse: 'Nurse',
  doctor: 'Doctor',
};

const STATUS_CLASSES = {
  sent: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  queued: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  failed: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
  demo: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

export default function TimelinePage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<MedEvent[]>([]);
  const [filter, setFilter] = useState<'all' | 'escalation' | 'reminder' | 'confirmation'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const unsub = subscribeToEvents(user.uid, (evs) => {
      setEvents(evs);
      setLoading(false);
    }, 100);
    return unsub;
  }, [user]);

  const filtered = events.filter((e) => {
    if (filter === 'escalation') return e.type.includes('escalation') || e.type.includes('missed');
    if (filter === 'reminder') return e.type.includes('reminder') || e.type.includes('inapp');
    if (filter === 'confirmation') return e.type.includes('confirm') || e.type.includes('camera') || e.type.includes('taken');
    return true;
  });

  // Group by date
  const grouped = filtered.reduce<Record<string, MedEvent[]>>((acc, event) => {
    const date = format(tsToDate(event.timestamp), 'yyyy-MM-dd');
    if (!acc[date]) acc[date] = [];
    acc[date].push(event);
    return acc;
  }, {});

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Care Circle Timeline</h2>
        <p className="text-muted-foreground text-sm mt-0.5">
          Chronological log of all reminders, escalations, and verification events
        </p>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'escalation', 'reminder', 'confirmation'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border transition-all capitalize',
              filter === f
                ? 'bg-guardian-500/20 border-guardian-500/30 text-guardian-400'
                : 'bg-muted border-border text-muted-foreground hover:border-guardian-500/30'
            )}
          >
            <Filter className="w-3.5 h-3.5" />
            {f}
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-4">
              <div className="w-10 h-10 rounded-xl skeleton flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 rounded skeleton" />
                <div className="h-3 w-32 rounded skeleton" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && filtered.length === 0 && (
        <div className="glass-card p-12 text-center">
          <Activity className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-lg font-semibold text-muted-foreground">No events yet</p>
          <p className="text-sm text-muted-foreground mt-1">
            Events will appear here as reminders are sent and doses are confirmed.
          </p>
        </div>
      )}

      {/* Timeline */}
      {!loading && Object.entries(grouped).map(([date, dayEvents]) => (
        <div key={date}>
          {/* Date header */}
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px flex-1 bg-border" />
            <span className="text-sm font-semibold text-muted-foreground px-2">
              {format(new Date(date + 'T00:00:00'), 'EEEE, MMMM d, yyyy')}
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="relative space-y-3">
            {/* Vertical line */}
            <div className="absolute left-5 top-2 bottom-0 w-px bg-gradient-to-b from-guardian-500/30 to-transparent" />

            {dayEvents.map((event) => {
              const cfg = EVENT_CONFIG[event.type] ?? {
                icon: Activity,
                label: event.type,
                color: 'text-muted-foreground bg-muted',
              };
              const Icon = cfg.icon;
              const ts = tsToDate(event.timestamp);

              return (
                <div key={event.id} className="flex gap-4 relative">
                  {/* Icon */}
                  <div
                    className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-border z-10',
                      cfg.color
                    )}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 glass-card p-4 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <p className="font-semibold text-sm">{cfg.label}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          To: <span className="text-foreground">{TARGET_LABELS[event.target]}</span>
                          {event.medName && (
                            <> · <span className="text-foreground">{event.medName}</span></>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'text-xs px-2 py-0.5 rounded-full border font-medium capitalize',
                            STATUS_CLASSES[event.status]
                          )}
                        >
                          {event.status === 'demo' ? '⚡ Demo' : event.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {format(ts, 'h:mm:ss a')} · {timeAgo(ts)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
