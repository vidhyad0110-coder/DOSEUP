'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

interface AccessibilityContextType {
  accessibilityMode: boolean;
  toggleAccessibility: () => void;
  demoMode: boolean;
  toggleDemoMode: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | null>(null);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [accessibilityMode, setAccessibilityMode] = useState(false);
  const [demoMode, setDemoMode] = useState(true);

  useEffect(() => {
    // Load from localStorage
    const a = localStorage.getItem('mg_accessibility');
    const d = localStorage.getItem('mg_demoMode');
    if (a) setAccessibilityMode(a === 'true');
    if (d !== null) setDemoMode(d === 'true');
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('accessibility-mode', accessibilityMode);
    localStorage.setItem('mg_accessibility', String(accessibilityMode));
  }, [accessibilityMode]);

  useEffect(() => {
    localStorage.setItem('mg_demoMode', String(demoMode));
  }, [demoMode]);

  return (
    <AccessibilityContext.Provider
      value={{
        accessibilityMode,
        toggleAccessibility: () => setAccessibilityMode((v) => !v),
        demoMode,
        toggleDemoMode: () => setDemoMode((v) => !v),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error('useAccessibility must be used within AccessibilityProvider');
  return ctx;
}
