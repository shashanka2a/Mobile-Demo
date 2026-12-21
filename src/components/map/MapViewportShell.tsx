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
 * - On desktop (>=768px, browser tab): centered, viewport-scaled mobile device frame with
 *   subtle titanium bezel and ambient dark canvas.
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
      <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090B10] text-white antialiased">
        {children}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#090B10] antialiased md:bg-[radial-gradient(ellipse_at_top,_#141923_0%,_#080A0F_65%)] md:p-5">
      {/* Mobile (< md): full-screen, no bezel. Desktop (>= md): sleek viewport-scaled mobile frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#090B10] text-white md:h-[min(860px,calc(100dvh-40px))] md:w-auto md:aspect-[393/852] md:max-w-[calc(100vw-40px)] md:rounded-[46px] md:border-[6px] md:border-[#22242A] md:shadow-[0_32px_90px_-18px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.09)] md:ring-1 md:ring-white/[0.06]">
        {/* Desktop-only minimal hardware status bar */}
        <header className="relative z-40 hidden h-9 shrink-0 items-center justify-between bg-[#090B10] px-6 text-white/85 md:flex select-none">
          <span className="font-mono text-[11px] font-medium tabular-nums tracking-tight text-white/80">
            {clockText}
          </span>

          <div className="absolute left-1/2 top-1.5 flex h-[22px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/95 px-3 ring-1 ring-white/[0.08]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOffline ? 'bg-[#FF9F0A]' : 'bg-[#30D158]'
              }`}
            />
            <span className="max-w-[136px] truncate text-[10px] font-medium tracking-tight text-white/85">
              {siteLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-white/75">
            {isOffline ? (
              <WifiOff className="h-3 w-3 text-[#FF9F0A]" />
            ) : (
              <Wifi className="h-3 w-3" />
            )}
            <Battery className="h-3.5 w-3.5" />
          </div>
        </header>

        {/* Map Canvas & Floating UI */}
        <div className="relative flex-1 overflow-hidden bg-[#090B10]">{children}</div>

        {/* Desktop-only minimal home indicator */}
        <footer className="hidden h-4 shrink-0 items-center justify-center bg-[#090B10] md:flex">
          <div className="h-[3px] w-28 rounded-full bg-white/25" />
        </footer>
      </div>
    </div>
  );
}
