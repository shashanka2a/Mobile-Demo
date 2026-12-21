'use client';

import React, { useState } from 'react';
import {
  X,
  Crosshair,
  Copy,
  Check,
  Scissors,
  Droplets,
  Sprout,
  FolderTree,
  MapPin,
} from 'lucide-react';
import type {
  AssetProgressRecord,
  GeotaggedPhoto,
  MapAsset,
  OperationProgress,
  OperationType,
  ProgressStatus,
} from '@/lib/map/types';

interface AssetDetailSheetProps {
  asset: MapAsset;
  progress: AssetProgressRecord | undefined;
  linkedPhotos: GeotaggedPhoto[];
  onClose: () => void;
  onZoomToAsset: (asset: MapAsset) => void;
  onAddPhotoForAsset: (asset: MapAsset) => void;
  onSelectPhoto: (photo: GeotaggedPhoto) => void;
  onUpdateProgress: (
    assetId: string,
    op: OperationType,
    next: Pick<OperationProgress, 'status' | 'percent' | 'note'>
  ) => void;
}

const OPERATIONS: Array<{
  id: OperationType;
  label: string;
  icon: typeof Scissors;
}> = [
  { id: 'mowing', label: 'Mowing', icon: Scissors },
  { id: 'spraying', label: 'Spraying', icon: Droplets },
  { id: 'wicking', label: 'Wicking', icon: Sprout },
];

const STATUS_OPTIONS: Array<{
  id: ProgressStatus;
  label: string;
  defaultPct: number;
  activeClass: string;
}> = [
  {
    id: 'not_started',
    label: 'Pending',
    defaultPct: 0,
    activeClass: 'bg-white/[0.14] text-white border-white/25',
  },
  {
    id: 'in_progress',
    label: 'Active',
    defaultPct: 50,
    activeClass: 'bg-[#FF9F0A]/18 text-[#FFB340] border-[#FF9F0A]/45',
  },
  {
    id: 'completed',
    label: 'Done',
    defaultPct: 100,
    activeClass: 'bg-[#30D158]/18 text-[#32D74B] border-[#30D158]/45',
  },
  {
    id: 'needs_rework',
    label: 'Rework',
    defaultPct: 75,
    activeClass: 'bg-[#FF453A]/18 text-[#FF6961] border-[#FF453A]/45',
  },
];

const CATEGORY_BADGE_LABELS: Record<string, string> = {
  panel_block: 'Panel Block',
  inverter: 'Inverter',
  road: 'Access Road',
  fence: 'Perimeter Fence',
  water: 'Water / Wetland',
  culvert: 'Culvert',
  trench: 'Cable Trench',
  exclusion: 'Do Not Mow',
  structure: 'Structure',
  other: 'Site Feature',
};

export function AssetDetailSheet({
  asset,
  progress,
  onClose,
  onZoomToAsset,
  onUpdateProgress,
}: AssetDetailSheetProps) {
  const [activeOp, setActiveOp] = useState<OperationType>('mowing');
  const [copiedCoords, setCopiedCoords] = useState(false);

  const supportsProgress =
    asset.category === 'panel_block' || asset.geometryType === 'polygon';

  const currentOpProgress: OperationProgress = progress?.[activeOp] || {
    status: 'not_started',
    percent: 0,
    updatedAt: '',
    source: 'field_entry',
  };

  const [noteDraft, setNoteDraft] = useState(currentOpProgress.note || '');

  React.useEffect(() => {
    setNoteDraft(progress?.[activeOp]?.note || '');
  }, [asset.id, activeOp, progress]);

  const coordText = `${asset.centroid[1].toFixed(5)}, ${asset.centroid[0].toFixed(5)}`;

  const handleCopyCoords = () => {
    navigator.clipboard?.writeText(coordText).catch(() => {});
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1600);
  };

  const handleStatusClick = (status: ProgressStatus, defaultPct: number) => {
    const nextPct =
      status === 'completed'
        ? 100
        : status === 'not_started'
        ? 0
        : currentOpProgress.percent > 0 && currentOpProgress.percent < 100
        ? currentOpProgress.percent
        : defaultPct;
    onUpdateProgress(asset.id, activeOp, {
      status,
      percent: nextPct,
      note: noteDraft.trim() || undefined,
    });
  };

  const handlePercentChange = (pct: number) => {
    const nextStatus: ProgressStatus =
      pct >= 100
        ? 'completed'
        : pct <= 0
        ? 'not_started'
        : currentOpProgress.status === 'needs_rework'
        ? 'needs_rework'
        : 'in_progress';
    onUpdateProgress(asset.id, activeOp, {
      status: nextStatus,
      percent: pct,
      note: noteDraft.trim() || undefined,
    });
  };

  const handleNoteBlur = () => {
    if ((noteDraft.trim() || '') !== (currentOpProgress.note || '')) {
      onUpdateProgress(asset.id, activeOp, {
        status: currentOpProgress.status,
        percent: currentOpProgress.percent,
        note: noteDraft.trim() || undefined,
      });
    }
  };

  const sliderBackground = `linear-gradient(to right, #FF6633 0%, #FF6633 ${currentOpProgress.percent}%, rgba(255,255,255,0.12) ${currentOpProgress.percent}%, rgba(255,255,255,0.12) 100%)`;

  return (
    <div
      className="uv-glass-sheet uv-sheet-enter pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[64%] flex-col rounded-t-[28px] border-t border-white/[0.09]"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      {/* Subtle grab handle */}
      <div className="flex justify-center pt-2.5 pb-1">
        <div className="h-1 w-9 rounded-full bg-white/15" />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-1">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-[#FF6633]/14 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#FF8157] ring-1 ring-[#FF6633]/25">
              {CATEGORY_BADGE_LABELS[asset.category] || asset.layerGroupLabel}
            </span>
            {!asset.hasExplicitName && (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                Unlabeled
              </span>
            )}
          </div>
          <h2 className="mt-1.5 truncate text-[16px] font-semibold tracking-tight text-white">
            {asset.name}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onZoomToAsset(asset)}
            title="Focus on map"
            className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/[0.14] active:scale-95"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#FF6633]" />
            <span>Focus</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close asset details"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-zinc-400 transition-colors hover:bg-white/[0.12] hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-2 no-scrollbar">
        {/* Clean horizontal metadata strip */}
        <div className="grid grid-cols-2 gap-1.5">
          {asset.kmlStatedAcres !== undefined && (
            <div className="rounded-2xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.06]">
              <div className="text-[10px] font-medium text-zinc-400">KMZ Area</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-white">
                {asset.kmlStatedAcres}{' '}
                <span className="text-[10px] font-normal text-zinc-400">ac</span>
              </div>
            </div>
          )}
          {asset.measuredAcres !== undefined && (
            <div className="rounded-2xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.06]">
              <div className="text-[10px] font-medium text-zinc-400">Measured</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-white">
                {asset.measuredAcres.toFixed(1)}{' '}
                <span className="text-[10px] font-normal text-zinc-400">ac</span>
              </div>
            </div>
          )}
          {asset.measuredLengthMeters !== undefined && (
            <div className="rounded-2xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.06]">
              <div className="text-[10px] font-medium text-zinc-400">Length</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-white">
                {Math.round(asset.measuredLengthMeters * 3.28084).toLocaleString()}{' '}
                <span className="text-[10px] font-normal text-zinc-400">ft</span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleCopyCoords}
            className="flex flex-col items-start rounded-2xl bg-white/[0.04] px-3 py-2 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.07]"
          >
            <div className="flex w-full items-center justify-between text-[10px] font-medium text-zinc-400">
              <span className="flex items-center gap-1">
                <MapPin className="h-2.5 w-2.5" /> Coordinates
              </span>
              {copiedCoords ? (
                <Check className="h-3 w-3 text-[#30D158]" />
              ) : (
                <Copy className="h-2.5 w-2.5 opacity-60" />
              )}
            </div>
            <div className="mt-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-200">
              {copiedCoords ? 'Copied' : coordText}
            </div>
          </button>
        </div>

        {/* Folder Path */}
        {asset.folderPath.length > 0 && (
          <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-400">
            <FolderTree className="h-3 w-3 shrink-0 text-zinc-500" />
            <span className="truncate">
              {asset.folderPath.slice(1).join(' / ') || asset.folderPath[0]}
            </span>
          </div>
        )}

        {/* Independent Progress Tracking: Mowing, Spraying, Wicking */}
        {supportsProgress && (
          <div className="space-y-3 rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.07]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-tight text-zinc-200">
                Work Progress
              </span>
              {progress?.[activeOp]?.updatedAt ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    currentOpProgress.source === 'demo_sample'
                      ? 'bg-sky-400/12 text-sky-300 ring-1 ring-sky-400/25'
                      : 'bg-[#30D158]/12 text-[#32D74B] ring-1 ring-[#30D158]/25'
                  }`}
                >
                  {currentOpProgress.source === 'demo_sample'
                    ? 'Demo Sample'
                    : 'Saved Locally'}
                </span>
              ) : (
                <span className="text-[10px] text-zinc-500">Not logged</span>
              )}
            </div>

            {/* 3 independent activity cards with subtle progress bars */}
            <div className="grid grid-cols-3 gap-1.5">
              {OPERATIONS.map((op) => {
                const Icon = op.icon;
                const opRec = progress?.[op.id];
                const pct = opRec?.percent ?? 0;
                const status = opRec?.status ?? 'not_started';
                const isSelected = activeOp === op.id;
                const barColor =
                  status === 'completed'
                    ? 'bg-[#30D158]'
                    : status === 'in_progress'
                    ? 'bg-[#FF9F0A]'
                    : status === 'needs_rework'
                    ? 'bg-[#FF453A]'
                    : 'bg-white/20';

                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setActiveOp(op.id)}
                    className={`flex flex-col gap-1.5 rounded-xl px-2.5 py-2 text-left transition-all ${
                      isSelected
                        ? 'bg-white/[0.11] text-white ring-1 ring-[#FF6633]/70'
                        : 'bg-black/25 text-zinc-400 ring-1 ring-white/[0.05] hover:bg-white/[0.06] hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          isSelected ? 'text-[#FF6633]' : 'text-zinc-400'
                        }`}
                      />
                      <span className="font-mono text-[10px] font-medium tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <span className="text-[11px] font-medium">{op.label}</span>
                    <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Status quick pills */}
            <div className="grid grid-cols-4 gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const active = currentOpProgress.status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleStatusClick(opt.id, opt.defaultPct)}
                    className={`rounded-xl border py-1.5 text-[11px] font-medium transition-all active:scale-95 ${
                      active
                        ? opt.activeClass
                        : 'border-white/[0.06] bg-black/25 text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Refined completion slider */}
            <div className="flex items-center gap-3 pt-0.5">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={currentOpProgress.percent}
                onChange={(e) => handlePercentChange(Number(e.target.value))}
                aria-label={`${activeOp} completion percentage`}
                className="uv-range flex-1"
                style={{ background: sliderBackground }}
              />
              <span className="w-10 text-right font-mono text-xs font-semibold tabular-nums text-white">
                {currentOpProgress.percent}%
              </span>
            </div>

            {/* Minimal field note */}
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={handleNoteBlur}
              placeholder={`Add ${activeOp} note…`}
              className="w-full rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2 text-xs text-white placeholder:text-zinc-500 transition-colors focus:border-[#FF6633]/60 focus:outline-none"
            />
          </div>
        )}

        {asset.description && (
          <div className="rounded-2xl bg-white/[0.04] p-3 text-[11px] leading-relaxed text-zinc-300 ring-1 ring-white/[0.06]">
            {asset.description}
          </div>
        )}
      </div>
    </div>
  );
}
