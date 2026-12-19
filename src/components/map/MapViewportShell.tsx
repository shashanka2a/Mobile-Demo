'use client';

import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff, Battery } from 'lucide-react';

interface MapViewportShellProps {
  children: React.ReactNode;
  isOffline: boolean;
  siteLabel?: string;
}

/**
 * - On mobile (<768px) or standalone installed PWA: edge-to-edge full-screen native experience.
 * - On desktop (>=768px, browser tab): centered, viewport-scaled mobile device frame without
 *   any walkthrough sidebar, auto-tour controls, or explanatory panels.
 */
export function MapViewportShell({
  children,
  isOffline,
  siteLabel = 'UV Field Map',
}: MapViewportShellProps) {
  const [isStandalone, setIsStandalone] = useState(false);
  const [clockText, setClockText] = useState('9:41');

  useEffect(() => {
    const checkStandalone = () => {
      const mql = window.matchMedia?.('(display-mode: standalone)');
      const iosStandalone = Boolean((window.navigator as any)?.standalone);
      setIsStandalone(Boolean(mql?.matches || iosStandalone));
    };
    checkStandalone();

    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (isStandalone) {
    return (
      <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#121214] text-white">
        {children}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#121214] md:bg-[#0A0D14] md:p-4">
      {/* Mobile (< md): full-screen, no bezel. Desktop (>= md): viewport-scaled mobile frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#121214] text-white md:h-[min(860px,calc(100dvh-32px))] md:w-auto md:aspect-[390/844] md:max-w-[calc(100vw-32px)] md:rounded-[48px] md:border-[8px] md:border-[#2C2C2E] md:shadow-[0_28px_70px_-15px_rgba(0,0,0,0.92),0_0_0_1px_rgba(255,255,255,0.08)] md:ring-1 md:ring-white/10">
        {/* Desktop-only subtle hardware status bar */}
        <header className="relative z-40 hidden h-10 shrink-0 items-center justify-between bg-[#121214] px-6 pt-1 text-white md:flex select-none">
          <span className="font-mono text-[11px] font-semibold tracking-tight">
            {clockText}
          </span>

          <div className="absolute left-1/2 top-1.5 flex h-6 -translate-x-1/2 items-center gap-1.5 rounded-full bg-black px-3 ring-1 ring-white/10">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOffline ? 'bg-[#FF9F0A]' : 'bg-[#30D158]'
              }`}
            />
            <span className="max-w-[130px] truncate text-[10px] font-semibold text-white/90">
              {siteLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-white/90">
            {isOffline ? (
              <WifiOff className="h-3 w-3 text-[#FF9F0A]" />
            ) : (
              <Wifi className="h-3 w-3" />
            )}
            <Battery className="h-3.5 w-3.5" />
          </div>
        </header>

        {/* Map Canvas & Floating UI */}
        <div className="relative flex-1 overflow-hidden bg-[#121214]">{children}</div>

        {/* Desktop-only iOS home indicator */}
        <footer className="hidden h-5 shrink-0 items-center justify-center bg-[#121214] md:flex">
          <div className="h-1 w-28 rounded-full bg-white/30" />
        </footer>
      </div>
    </div>
  );
}
