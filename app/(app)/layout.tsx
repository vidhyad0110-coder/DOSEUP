'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { NotificationSetup } from '@/components/NotificationSetup';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  if (loading) return <LoadingScreen />;
  if (!user) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <NotificationSetup />
      {/* ── Light background layer: soft orbs + medical SVG patterns ── */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0" aria-hidden>
        {/* Soft pastel orbs */}
        <div className="aurora-orb aurora-orb-1" />
        <div className="aurora-orb aurora-orb-2" />
        <div className="aurora-orb aurora-orb-3" />
        <div className="aurora-orb aurora-orb-4" />
        {/* Medical cross-grid pattern */}
        <div className="absolute inset-0 bg-cross-grid" />
        {/* Dot-grid on top */}
        <div className="dot-grid" style={{opacity: 0.5}} />
      </div>

      <Sidebar />
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
