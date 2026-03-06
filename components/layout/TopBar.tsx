'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Bell } from 'lucide-react';
import { subscribeToDosesToday } from '@/lib/firebase/firestore';

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Mission Control',
  '/medications': 'Medication Manager',
  '/verify': 'Pill Verification',
  '/assistant': 'AI Assistant',
  '/timeline': 'Care Circle Timeline',
  '/profile': 'My Profile',
  '/demo-admin': 'Demo Admin Console',
};

export function TopBar() {
  const pathname = usePathname();
  const { user, profile } = useAuth();

  // Live clock — updates every 30 seconds
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Pending dose count badge — subscribe to real-time dose data
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    if (!user) { setPendingCount(0); return; }
    const unsub = subscribeToDosesToday(user.uid, (doses) => {
      setPendingCount(doses.filter((d) => d.status === 'pending').length);
    });
    return unsub;
  }, [user]);

  const title = PAGE_TITLES[pathname] || 'DOSEUP';
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <header
      className="h-16 px-4 md:px-6 flex items-center justify-between flex-shrink-0 relative z-10"
      style={{
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(20px) saturate(130%)',
        WebkitBackdropFilter: 'blur(20px) saturate(130%)',
        borderBottom: '1px solid rgba(14,165,233,0.12)',
        boxShadow: '0 1px 0 rgba(14,165,233,0.06), 0 2px 16px rgba(14,90,160,0.07)',
      }}
    >
      {/* Left: page title */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-lg font-black tracking-tight text-slate-800 leading-none">{title}</h1>
          <p className="text-[11px] text-slate-400 hidden sm:block mt-0.5 tracking-wide">{dateStr} · {timeStr}</p>
        </div>
      </div>

      {/* Right: controls */}
      <div className="flex items-center gap-2">
        {/* Notifications bell — shows real pending count */}
        <button
          className="w-9 h-9 rounded-xl flex items-center justify-center relative transition-all duration-200 hover:scale-105"
          title={pendingCount > 0 ? `${pendingCount} dose${pendingCount > 1 ? 's' : ''} pending` : 'No pending doses'}
          style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.12)', color: '#64748b' }}
        >
          <Bell className="w-4 h-4" />
          {pendingCount > 0 && (
            <span
              className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-black text-white flex items-center justify-center animate-pulse"
              style={{ background: 'linear-gradient(135deg,#f43f5e,#e11d48)', boxShadow: '0 0 8px rgba(244,63,94,0.5)' }}
            >
              {pendingCount > 9 ? '9+' : pendingCount}
            </span>
          )}
        </button>

        {/* Avatar */}
        {profile && (
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-sm select-none cursor-pointer hover:scale-105 transition-transform"
            title={profile.name}
            style={{
              background: 'linear-gradient(135deg,#0ea5e9,#7c3aed)',
              boxShadow: '0 0 12px rgba(14,165,233,0.35)',
            }}
          >
            {profile.name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    </header>
  );
}
