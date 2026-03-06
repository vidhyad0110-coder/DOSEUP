import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { AccessibilityProvider } from '@/contexts/AccessibilityContext';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: 'DOSEUP — Intelligent Medication Adherence',
  description:
    'AI-powered medication adherence system for elderly care with automated reminders, escalation, and intelligent assistance.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'DOSEUP',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0ea5e9',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body>
        <AccessibilityProvider>
          <AuthProvider>
            {children}
            <Toaster
              position="top-right"
              richColors
              theme="dark"
              toastOptions={{
                style: {
                  background: 'hsl(222 47% 9%)',
                  border: '1px solid hsl(217 33% 20%)',
                  color: 'hsl(210 40% 98%)',
                },
              }}
            />
          </AuthProvider>
        </AccessibilityProvider>
      </body>
    </html>
  );
}
