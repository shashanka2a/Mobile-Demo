'use client';

import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

interface MapViewportShellProps {
  children: React.ReactNode;
  isOffline: boolean;
  siteLabel?: string;
}

/**
 * - On mobile (<768px) or standalone installed PWA: edge-to-edge full-screen native experience.
 * - On desktop (>=768px, browser tab): centered, viewport-scaled iPhone device frame with
 *   authentic Dynamic Island hardware pill and iOS status bar icon alignment.
 */
export function MapViewportShell({
  children,
  isOffline,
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
      {/* Mobile (< md): full-screen, no bezel. Desktop (>= md): sleek viewport-scaled iPhone frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#090B10] text-white md:h-[min(860px,calc(100dvh-40px))] md:w-auto md:aspect-[393/852] md:max-w-[calc(100vw-40px)] md:rounded-[50px] md:border-[7px] md:border-[#22242A] md:shadow-[0_32px_90px_-18px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.09)] md:ring-1 md:ring-white/[0.06]">
        {/* Desktop-only authentic iOS status bar + Dynamic Island */}
        <header className="relative z-40 hidden h-[46px] shrink-0 items-center justify-between bg-[#090B10] px-7 pt-1 text-white md:flex select-none">
          {/* Left: iOS Clock */}
          <div className="flex w-[72px] items-center justify-start">
            <span className="text-[13px] font-semibold tabular-nums tracking-[-0.01em] text-white">
              {clockText}
            </span>
          </div>

          {/* Center: Clean hardware Dynamic Island pill */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[9px] flex h-[28px] w-[108px] -translate-x-1/2 items-center justify-end rounded-full bg-black px-2.5 ring-1 ring-white/[0.06]"
          >
            {/* Subtle front camera lens */}
            <span className="flex h-3 w-3 items-center justify-center rounded-full bg-[#0D111A] ring-1 ring-white/[0.08]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1C2A45]" />
            </span>
          </div>

          {/* Right: Cellular signal + Wi-Fi + iOS Battery */}
          <div className="flex w-[72px] items-center justify-end gap-1.5 text-white">
            {/* Cellular bars */}
            <svg
              width="14"
              height="10"
              viewBox="0 0 14 10"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="0" y="6.5" width="2.2" height="3.5" rx="0.8" fill="currentColor" />
              <rect x="3.6" y="4.5" width="2.2" height="5.5" rx="0.8" fill="currentColor" />
              <rect x="7.2" y="2.2" width="2.2" height="7.8" rx="0.8" fill="currentColor" />
              <rect x="10.8" y="0" width="2.2" height="10" rx="0.8" fill="currentColor" />
            </svg>

            {isOffline ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#FF9F0A]" />
            ) : (
              <Wifi className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
            )}

            {/* Authentic iOS Battery icon */}
            <div className="flex items-center gap-[1.5px]" aria-hidden="true">
              <div className="flex h-[11px] w-[22px] items-center rounded-[3.5px] border border-white/50 p-[1.5px]">
                <div className="h-full w-full rounded-[1.5px] bg-white" />
              </div>
              <div className="h-[4px] w-[1.5px] rounded-r-[1px] bg-white/50" />
            </div>
          </div>
        </header>

        {/* Map Canvas & Floating UI */}
        <div className="relative flex-1 overflow-hidden bg-[#090B10]">{children}</div>

        {/* Desktop-only iOS home indicator */}
        <footer className="hidden h-5 shrink-0 items-center justify-center bg-[#090B10] md:flex">
          <div className="h-[4px] w-[124px] rounded-full bg-white/30" />
        </footer>
      </div>
    </div>
  );
}
