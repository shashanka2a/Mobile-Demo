'use client';

import React, { Suspense } from 'react';
import { FieldMapPwa } from '@/components/map/FieldMapPwa';

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 flex items-center justify-center bg-[#121214] text-xs font-medium text-zinc-400">
          Loading UtilityVision Field Map…
        </div>
      }
    >
      <FieldMapPwa />
    </Suspense>
  );
}
