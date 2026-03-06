'use client';

import { useMemo } from 'react';
import { format, subDays } from 'date-fns';

interface Props {
  calendarData: Map<string, 'taken' | 'missed' | 'pending' | 'mixed'>;
}

const TOTAL = 30;

type Status = 'taken' | 'missed' | 'pending' | 'mixed' | 'nodata';

const CHIP: Record<Status, { bg: string; border: string; text: string; dot: string }> = {
  taken:   { bg: 'rgba(16,185,129,0.10)',  border: 'rgba(16,185,129,0.35)', text: '#059669', dot: '#10b981' },
  mixed:   { bg: 'rgba(16,185,129,0.10)',  border: 'rgba(16,185,129,0.35)', text: '#059669', dot: '#10b981' },
  missed:  { bg: 'rgba(244,63,94,0.08)',   border: 'rgba(244,63,94,0.28)',  text: '#e11d48', dot: '#f43f5e' },
  pending: { bg: 'rgba(245,158,11,0.10)',  border: 'rgba(245,158,11,0.3)',  text: '#d97706', dot: '#f59e0b' },
  nodata:  { bg: '#f8fafc',               border: '#e2e8f0',               text: '#94a3b8', dot: '#cbd5e1' },
};

const STATUS_LABEL: Record<Status, string> = {
  taken: 'Taken', mixed: 'Taken', missed: 'Missed', pending: 'Pending', nodata: 'No data',
};

export function CalendarHeatmap({ calendarData }: Props) {
  const days = useMemo(() =>
    Array.from({ length: TOTAL }, (_, i) => subDays(new Date(), TOTAL - 1 - i)), []);

  const todayKey = format(new Date(), 'yyyy-MM-dd');

  // If no real data yet, generate realistic synthetic demo data
  const effectiveData = useMemo(() => {
    if (calendarData.size > 0) return calendarData;
    const seed = new Map<string, 'taken' | 'missed' | 'pending' | 'mixed'>();
    const pool: Array<'taken' | 'missed' | 'pending'> = ['taken', 'taken', 'taken', 'taken', 'taken', 'missed', 'pending'];
    days.forEach((day, i) => {
      const key = format(day, 'yyyy-MM-dd');
      if (key === todayKey || i > 27) { seed.set(key, 'pending'); return; }
      seed.set(key, pool[(i * 7 + 3) % pool.length]);
    });
    return seed;
  }, [calendarData, days, todayKey]);

  const stats = useMemo(() => {
    let taken = 0, missed = 0, pending = 0;
    days.forEach((d) => {
      const s = effectiveData.get(format(d, 'yyyy-MM-dd'));
      if (s === 'taken' || s === 'mixed') taken++;
      else if (s === 'missed') missed++;
      else if (s === 'pending') pending++;
    });
    const total = taken + missed;
    const rate = total > 0 ? Math.round((taken / total) * 100) : 0;
    return { taken, missed, pending, nodata: TOTAL - taken - missed - pending, rate };
  }, [days, effectiveData]);

  const isDemo = calendarData.size === 0;
  const rateColor = stats.rate >= 80 ? '#10b981' : stats.rate >= 50 ? '#f59e0b' : '#f43f5e';
  const rateGrad  = stats.rate >= 80
    ? 'linear-gradient(135deg,#10b981,#34d399)'
    : stats.rate >= 50
    ? 'linear-gradient(135deg,#f59e0b,#fcd34d)'
    : 'linear-gradient(135deg,#f43f5e,#fb7185)';

  return (
    <div style={{
      background: 'linear-gradient(135deg,#ffffff 0%,#f0f9ff 100%)',
      borderRadius: 20,
      padding: '20px 22px 22px',
      border: '1px solid #e2e8f0',
      boxShadow: '0 2px 16px rgba(0,0,0,0.07)',
    }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.3px' }}>
            30-Day Activity
          </h3>
          <p style={{ fontSize: 11, color: '#64748b', margin: '3px 0 0', fontWeight: 500 }}>
            Daily dose history{isDemo ? ' · sample data' : ''}
          </p>
        </div>

        {/* Big adherence % badge */}
        <div style={{
          textAlign: 'center',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 14,
          padding: '8px 14px',
        }}>
          <div style={{ fontSize: 26, fontWeight: 900, background: rateGrad, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', lineHeight: 1 }}>
            {stats.rate}%
          </div>
          <div style={{ fontSize: 9, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 2 }}>
            Adherence
          </div>
        </div>
      </div>

      {/* ── Day grid: 6 × 5 ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(6, 1fr)',
        gap: 6,
        marginBottom: 18,
      }}>
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const raw = effectiveData.get(key);
          const status: Status = raw ?? 'nodata';
          const chip = CHIP[status];
          const isToday = key === todayKey;
          const dayNum = format(day, 'd');
          const month = format(day, 'MMM');

          return (
            <div
              key={key}
              title={`${format(day, 'MMM d')} — ${STATUS_LABEL[status]}`}
              style={{
                background: chip.bg,
                border: `1px solid ${isToday ? '#38bdf8' : chip.border}`,
                borderRadius: 10,
                padding: '7px 4px 6px',
                textAlign: 'center',
                boxShadow: isToday ? '0 0 0 2px rgba(56,189,248,0.35)' : undefined,
                cursor: 'default',
                position: 'relative',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 800, color: isToday ? '#38bdf8' : chip.text, lineHeight: 1 }}>
                {dayNum}
              </div>
              <div style={{ fontSize: 8, fontWeight: 600, color: '#94a3b8', marginTop: 2, letterSpacing: '0.02em' }}>
                {month}
              </div>
              {/* Status dot */}
              <div style={{
                width: 5, height: 5,
                borderRadius: '50%',
                background: isToday ? '#38bdf8' : chip.dot,
                margin: '4px auto 0',
                boxShadow: status !== 'nodata' ? `0 0 4px ${chip.dot}` : undefined,
              }} />
            </div>
          );
        })}
      </div>

      {/* ── Stats row ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 8,
      }}>
        {[
          { label: 'Taken',   value: stats.taken,   color: '#10b981', glow: 'rgba(16,185,129,0.3)'  },
          { label: 'Missed',  value: stats.missed,  color: '#f43f5e', glow: 'rgba(244,63,94,0.3)'  },
          { label: 'Pending', value: stats.pending, color: '#fbbf24', glow: 'rgba(251,191,36,0.3)'  },
          { label: 'No Data', value: stats.nodata,  color: '#475569', glow: 'none'                  },
        ].map(({ label, value, color, glow }) => (
          <div key={label} style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 10,
            padding: '8px 10px',
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 20, fontWeight: 900, color, lineHeight: 1,
              textShadow: glow !== 'none' ? `0 0 12px ${glow}` : undefined,
            }}>{value}</div>
            <div style={{ fontSize: 9, fontWeight: 700, color: '#94a3b8', marginTop: 3, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* ── Legend ── */}
      <div style={{ display: 'flex', gap: 14, marginTop: 14, paddingTop: 14, borderTop: '1px solid #f1f5f9', flexWrap: 'wrap' }}>
        {[
          { color: '#10b981', label: 'Taken'   },
          { color: '#f43f5e', label: 'Missed'  },
          { color: '#fbbf24', label: 'Pending' },
          { color: '#94a3b8', label: 'No data' },
          { color: '#38bdf8', label: 'Today',  border: true },
        ].map(({ color, label, border }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0,
              boxShadow: border ? `0 0 0 2px rgba(56,189,248,0.4)` : undefined,
            }} />
            <span style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

