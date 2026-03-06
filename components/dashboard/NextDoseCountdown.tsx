'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dose } from '@/types';

interface Props {
  nextDose: Dose | undefined;
  /** Called once when the countdown crosses zero — use to fire the reminder */
  onDue?: () => void;
  /** Called when user clicks the quick "Mark Taken" button */
  onMarkTaken?: () => void;
}

function getScheduledDate(dose: Dose): Date {
  const ts = dose.scheduledAt as unknown as { toDate?: () => Date; seconds?: number };
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
  return new Date(dose.scheduledAt as unknown as string);
}

function getSecondsLeft(dose: Dose): number {
  return Math.floor((getScheduledDate(dose).getTime() - Date.now()) / 1000);
}

function parseTime(abs: number) {
  return {
    h: String(Math.floor(abs / 3600)).padStart(2, '0'),
    m: String(Math.floor((abs % 3600) / 60)).padStart(2, '0'),
    s: String(abs % 60).padStart(2, '0'),
    hasHours: abs >= 3600,
  };
}

type Level = 'ok' | 'soon' | 'urgent' | 'overdue';

function getLevel(sec: number): Level {
  if (sec < 0) return 'overdue';
  if (sec < 600) return 'urgent';
  if (sec < 1800) return 'soon';
  return 'ok';
}

const THEMES: Record<Level, {
  bg: string; accent: string; accentDim: string;
  label: string; tagline: string; border: string; labelColor: string;
}> = {
  ok:      { bg: 'linear-gradient(135deg,#f0fdf4 0%,#ecfdf5 100%)', accent: '#059669', accentDim: 'rgba(5,150,105,0.10)',   border: 'rgba(5,150,105,0.25)',   label: 'Scheduled',  tagline: "You're on track",     labelColor: '#059669' },
  soon:    { bg: 'linear-gradient(135deg,#fffbeb 0%,#fefce8 100%)', accent: '#d97706', accentDim: 'rgba(217,119,6,0.10)',    border: 'rgba(217,119,6,0.25)',    label: 'Coming Up',  tagline: 'Dose due soon',     labelColor: '#d97706' },
  urgent:  { bg: 'linear-gradient(135deg,#fff7ed 0%,#ffedd5 100%)', accent: '#ea580c', accentDim: 'rgba(234,88,12,0.10)',    border: 'rgba(234,88,12,0.3)',     label: 'Due Soon!',  tagline: 'Get ready now',     labelColor: '#ea580c' },
  overdue: { bg: 'linear-gradient(135deg,#fff1f2 0%,#ffe4e6 100%)', accent: '#e11d48', accentDim: 'rgba(225,29,72,0.10)',    border: 'rgba(225,29,72,0.3)',     label: 'OVERDUE',    tagline: 'Take your dose now', labelColor: '#e11d48' },
};

const WINDOW = 3600;

export function NextDoseCountdown({ nextDose, onDue, onMarkTaken }: Props) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const firedRef = useRef(false);

  useEffect(() => {
    if (!nextDose) { setSecondsLeft(null); firedRef.current = false; return; }
    // Reset the "already fired" flag whenever the dose changes
    firedRef.current = false;
    const run = () => {
      const sec = getSecondsLeft(nextDose);
      setSecondsLeft((prev) => {
        // Fire onDue exactly once when crossing zero
        if (sec <= 0 && (prev === null || prev > 0) && !firedRef.current) {
          firedRef.current = true;
          // Defer so state update completes first
          setTimeout(() => onDue?.(), 0);
        }
        return sec;
      });
    };
    run();
    const id = setInterval(run, 1000);
    return () => clearInterval(id);
  }, [nextDose, onDue]);

  // ── Empty state ────────────────────────────────────────────
  if (!nextDose || secondsLeft === null) {
    return (
      <div style={{ background: 'linear-gradient(135deg,#f0fdf4,#ecfdf5)', borderRadius: 16, padding: '18px 20px', border: '1px solid rgba(5,150,105,0.2)' }}>
        <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#94a3b8', margin: '0 0 14px' }}>Next Dose</p>
        <div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>✅</div>
          <p style={{ color: '#059669', fontWeight: 800, fontSize: 13, margin: 0 }}>All doses complete!</p>
          <p style={{ color: '#94a3b8', fontSize: 11, margin: '4px 0 0' }}>Nothing pending today</p>
        </div>
      </div>
    );
  }

  // ── Live countdown ─────────────────────────────────────────
  const level = getLevel(secondsLeft);
  const theme = THEMES[level];
  const isOverdue = level === 'overdue';
  const abs = Math.abs(secondsLeft);
  const { h, m, s, hasHours } = parseTime(abs);

  // Fuse bar: 0% when far away, 100% when at/past due
  const fuseWidth = isOverdue ? 100 : Math.min(100, ((WINDOW - secondsLeft) / WINDOW) * 100);

  // Flip animation key changes every second for seconds digits
  const segStyle = (val: string): React.CSSProperties => ({
    display: 'inline-block',
    fontSize: 52,
    fontWeight: 900,
    lineHeight: 1,
    letterSpacing: '-3px',
    color: theme.accent,
    fontVariantNumeric: 'tabular-nums',
    minWidth: '2ch',
    textAlign: 'center',
  });

  const colonStyle: React.CSSProperties = {
    fontSize: 32, fontWeight: 700, color: '#cbd5e1',
    lineHeight: 1, alignSelf: 'flex-end', marginBottom: 6, padding: '0 1px',
  };

  return (
    <div style={{ background: theme.bg, borderRadius: 16, overflow: 'hidden', border: `1px solid ${theme.border}`, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', position: 'relative' }}>

      {/* Fuse bar */}
      <div style={{ height: 3, background: 'rgba(0,0,0,0.06)' }}>
        <div style={{ height: '100%', width: `${fuseWidth}%`, background: `linear-gradient(90deg, ${theme.accent}88, ${theme.accent})`, transition: 'width 1s linear' }} />
      </div>

      <div style={{ padding: '16px 18px 18px' }}>

        {/* Label row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#94a3b8' }}>Next Dose</span>
          <span style={{
            fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase',
            padding: '3px 9px', borderRadius: 999,
            background: theme.accentDim, color: theme.labelColor,
            animation: isOverdue ? 'ndcPulse 1.1s ease-in-out infinite' : undefined,
          }}>{theme.label}</span>
        </div>

        {/* Big digits */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 0, marginBottom: 4 }}>
          {hasHours && (<><span style={segStyle(h)}>{h}</span><span style={colonStyle}>:</span></>)}
          <span style={segStyle(m)}>{m}</span>
          <span style={colonStyle}>:</span>
          <span style={{ ...segStyle(s), color: isOverdue || level === 'urgent' ? theme.accent : '#94a3b8' }}>{s}</span>
          {isOverdue && <span style={{ fontSize: 13, fontWeight: 800, color: theme.accent, marginLeft: 8, marginBottom: 8, alignSelf: 'flex-end' }}>over</span>}
        </div>

        <p style={{ fontSize: 11, color: '#94a3b8', margin: '0 0 14px', fontWeight: 500 }}>{theme.tagline}</p>

        {/* Medication pill */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '9px 12px', borderRadius: 10,
          background: 'rgba(0,0,0,0.03)',
          border: `1px solid ${theme.border}`,
        }}>
          <span style={{ fontSize: 20 }}>💊</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nextDose.medName}</p>
            <p style={{ fontSize: 11, color: '#94a3b8', margin: '2px 0 0' }}>{nextDose.dosage}</p>
          </div>
          {/* Live dot */}
          <svg width="10" height="10" style={{ flexShrink: 0 }}>
            <circle cx="5" cy="5" r="4" fill={theme.accent} style={{ animation: 'ndcPulse 1.4s ease-in-out infinite' }} />
          </svg>
        </div>

        {/* ── Overdue: prominent TAKE NOW action ─────────────────────────── */}
        {isOverdue && onMarkTaken && (
          <button
            onClick={onMarkTaken}
            style={{
              marginTop: 10, width: '100%',
              padding: '10px 0', borderRadius: 10, border: 'none', cursor: 'pointer',
              background: theme.accent, color: '#fff',
              fontSize: 13, fontWeight: 800, letterSpacing: '0.03em',
              animation: 'ndcPulse 1.4s ease-in-out infinite',
              boxShadow: `0 4px 14px ${theme.accentDim}`,
            }}
          >
            ✅ Mark as Taken Now
          </button>
        )}
      </div>

      <style>{`
        @keyframes ndcPulse {
          0%,100% { opacity:1; transform:scale(1); }
          50%      { opacity:0.45; transform:scale(0.8); }
        }
      `}</style>
    </div>
  );
}
