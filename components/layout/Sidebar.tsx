'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { subscribeToDosesToday } from '@/lib/firebase/firestore';
import {
  LayoutDashboard,
  Pill,
  User,
  Camera,
  Bot,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/medications', label: 'Medications', icon: Pill },
  { href: '/verify', label: 'Verify Pill', icon: Camera },
  { href: '/assistant', label: 'MediBuddy AI', icon: Bot },
  { href: '/profile', label: 'Profile', icon: User },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, profile } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  // Live pending count for dashboard badge
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    if (!user) { setPendingCount(0); return; }
    const unsub = subscribeToDosesToday(user.uid, (doses) => {
      setPendingCount(doses.filter((d) => d.status === 'pending').length);
    });
    return unsub;
  }, [user]);

  return (
    <aside
      data-doseup-sidebar
      className={cn(
        'relative flex flex-col border-r transition-all duration-300 z-20',
        collapsed ? 'w-16' : 'w-60'
      )}
      style={{
        background: 'rgba(255, 255, 255, 0.88)',
        backdropFilter: 'blur(24px) saturate(140%)',
        WebkitBackdropFilter: 'blur(24px) saturate(140%)',
        borderColor: 'rgba(14, 165, 233, 0.12)',
        boxShadow: '4px 0 24px rgba(14, 90, 160, 0.08), inset -1px 0 0 rgba(14,165,233,0.08)',
      }}
    >
      {/* ── Logo ── */}
      <div
        className={cn(
          'flex items-center gap-3 p-4 border-b',
          collapsed && 'justify-center px-2'
        )}
        style={{ borderColor: 'rgba(14,165,233,0.10)' }}
      >
        <div
          className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl select-none"
          style={{
            background: 'linear-gradient(135deg, #0ea5e9, #059669)',
            boxShadow: '0 4px 16px rgba(14,165,233,0.35)',
          }}
        >
          💊
        </div>
        {!collapsed && (
          <div>
            <p className="font-black text-sm tracking-widest uppercase" style={{background:'linear-gradient(135deg,#0284c7,#059669)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>DOSEUP</p>
            <p className="text-[10px] tracking-wider uppercase" style={{color:'#94a3b8'}}>AI Platform</p>
          </div>
        )}
      </div>

      {/* ── Collapse toggle ── */}
      <button
        onClick={() => setCollapsed((v) => !v)}
        className="absolute -right-3.5 top-[4.5rem] w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-110 z-30"
        style={{
          background: 'linear-gradient(135deg,#0ea5e9,#7c3aed)',
          boxShadow: '0 0 16px rgba(14,165,233,0.4)',
        }}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5 text-white" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5 text-white" />
        )}
      </button>

      {/* ── Navigation ── */}
      <nav className="flex-1 py-4 px-2 space-y-0.5 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group overflow-hidden',
                collapsed && 'justify-center px-2'
              )}
              style={
                active
                  ? {
                      background: 'linear-gradient(135deg, rgba(14,165,233,0.12), rgba(5,150,105,0.08))',
                      border: '1px solid rgba(14,165,233,0.20)',
                      boxShadow: '0 2px 12px rgba(14,165,233,0.10)',
                    }
                  : { border: '1px solid transparent' }
              }
            >
              {active && (
                <span
                  className="absolute inset-0 pointer-events-none rounded-xl"
                  style={{
                    background: 'linear-gradient(90deg, rgba(14,165,233,0.06) 0%, transparent 60%)',
                  }}
                />
              )}
              <Icon
                className={cn(
                  'w-5 h-5 flex-shrink-0 transition-all duration-200',
                  active
                    ? 'text-sky-600'
                    : 'text-slate-400 group-hover:text-slate-700'
                )}
              />
              {!collapsed && (
                <span
                  className={cn(
                    'text-sm font-semibold transition-colors duration-200',
                    active ? 'text-sky-700' : 'text-slate-500 group-hover:text-slate-800'
                  )}
                >
                  {label}
                </span>
              )}
              {/* Pending dose badge on Dashboard */}
              {!collapsed && href === '/dashboard' && pendingCount > 0 && (
                <span
                  className="ml-auto text-[9px] font-black text-white rounded-full w-4 h-4 flex items-center justify-center flex-shrink-0 animate-pulse"
                  style={{ background: 'linear-gradient(135deg,#f43f5e,#e11d48)', boxShadow: '0 0 6px rgba(244,63,94,0.5)' }}
                >
                  {pendingCount > 9 ? '9+' : pendingCount}
                </span>
              )}
              {!collapsed && active && (href !== '/dashboard' || pendingCount === 0) && (
                <div
                  className="ml-auto w-1.5 h-5 rounded-full"
                  style={{
                    background: 'linear-gradient(180deg,#0ea5e9,#059669)',
                    boxShadow: '0 0 8px rgba(14,165,233,0.4)',
                  }}
                />
              )}
            </Link>
          );
        })}
      </nav>

      {/* ── Profile + Logout ── */}
      <div
        className={cn('border-t p-3 space-y-1', collapsed && 'px-2')}
        style={{ borderColor: 'rgba(14,165,233,0.10)' }}
      >
        {!collapsed && profile && (
          <div
            className="px-3 py-2.5 mb-1 rounded-xl"
            style={{
              background: 'rgba(14,165,233,0.06)',
              border: '1px solid rgba(14,165,233,0.12)',
            }}
          >
            <p className="text-sm font-semibold truncate text-slate-800">{profile.name}</p>
            <p className="text-xs truncate mt-0.5 text-slate-500">{profile.email}</p>
          </div>
        )}
        <button
          onClick={() => logout()}
          className={cn(
            'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl transition-all duration-200 group',
            collapsed && 'justify-center px-2'
          )}
          style={{ border: '1px solid transparent' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'rgba(244,63,94,0.1)';
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(244,63,94,0.2)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = '';
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'transparent';
          }}
        >
          <LogOut className="w-5 h-5 flex-shrink-0 text-slate-400 group-hover:text-rose-500 transition-colors duration-200" />
          {!collapsed && (
            <span className="text-sm font-medium text-slate-400 group-hover:text-rose-500 transition-colors duration-200">
              Sign Out
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
