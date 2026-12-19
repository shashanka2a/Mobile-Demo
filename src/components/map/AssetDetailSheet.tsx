'use client';

import React, { useState } from 'react';
import {
  X,
  Crosshair,
  Camera,
  Copy,
  Check,
  Scissors,
  Droplets,
  Sprout,
  FolderTree,
  Ruler,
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
    activeClass: 'bg-zinc-700 text-white border-zinc-500',
  },
  {
    id: 'in_progress',
    label: 'Active',
    defaultPct: 50,
    activeClass: 'bg-[#FF9F0A]/25 text-[#FF9F0A] border-[#FF9F0A]',
  },
  {
    id: 'completed',
    label: 'Done',
    defaultPct: 100,
    activeClass: 'bg-[#30D158]/25 text-[#30D158] border-[#30D158]',
  },
  {
    id: 'needs_rework',
    label: 'Rework',
    defaultPct: 75,
    activeClass: 'bg-[#FF453A]/25 text-[#FF453A] border-[#FF453A]',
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
  linkedPhotos,
  onClose,
  onZoomToAsset,
  onAddPhotoForAsset,
  onSelectPhoto,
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

  // Keep note draft aligned when switching assets or operation tabs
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

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[62%] flex-col rounded-t-3xl border-t border-[#3A3A3C] bg-[#18181B]/95 shadow-[0_-16px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      {/* Grab handle */}
      <div className="flex justify-center pt-2 pb-1">
        <div className="h-1 w-10 rounded-full bg-white/20" />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-4 pb-2.5 pt-1">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-[#FF6633]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF6633]">
              {CATEGORY_BADGE_LABELS[asset.category] || asset.layerGroupLabel}
            </span>
            {!asset.hasExplicitName && (
              <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                Unlabeled in KMZ
              </span>
            )}
          </div>
          <h2 className="mt-1 truncate text-base font-bold text-white">{asset.name}</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onZoomToAsset(asset)}
            title="Zoom to Asset"
            className="flex h-8 items-center gap-1 rounded-xl bg-[#2C2C2E] px-2.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] active:scale-95"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#FF6633]" />
            <span>Zoom</span>
          </button>
          <button
            type="button"
            onClick={() => onAddPhotoForAsset(asset)}
            title="Attach Geotagged Photo"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF6633]/20 text-[#FF6633] hover:bg-[#FF6633]/30 active:scale-95"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close asset details"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-zinc-400 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-4 pb-2 space-y-3 no-scrollbar">
        {/* Compact real KMZ metadata strip */}
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          {asset.kmlStatedAcres !== undefined && (
            <div className="rounded-xl border border-[#2C2C2E] bg-[#222226] px-2.5 py-2">
              <div className="text-[10px] text-zinc-400">KMZ Stated Area</div>
              <div className="font-mono text-xs font-bold text-white">
                {asset.kmlStatedAcres} acres
              </div>
            </div>
          )}
          {asset.measuredAcres !== undefined && (
            <div className="rounded-xl border border-[#2C2C2E] bg-[#222226] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-zinc-400">
                <Ruler className="h-3 w-3" />
                <span>Measured Area</span>
              </div>
              <div className="font-mono text-xs font-bold text-white">
                {asset.measuredAcres.toFixed(1)} acres
              </div>
            </div>
          )}
          {asset.measuredLengthMeters !== undefined && (
            <div className="rounded-xl border border-[#2C2C2E] bg-[#222226] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-zinc-400">
                <Ruler className="h-3 w-3" />
                <span>Measured Length</span>
              </div>
              <div className="font-mono text-xs font-bold text-white">
                {Math.round(asset.measuredLengthMeters * 3.28084).toLocaleString()} ft
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleCopyCoords}
            className="flex flex-col items-start rounded-xl border border-[#2C2C2E] bg-[#222226] px-2.5 py-2 text-left hover:border-[#3A3A3C]"
          >
            <div className="flex w-full items-center justify-between text-[10px] text-zinc-400">
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" /> Coordinates
              </span>
              {copiedCoords ? (
                <Check className="h-3 w-3 text-[#30D158]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </div>
            <div className="font-mono text-[11px] font-semibold text-zinc-200">
              {coordText}
            </div>
          </button>
        </div>

        {/* Folder Path */}
        {asset.folderPath.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-xl bg-[#222226]/70 px-2.5 py-1.5 text-[10px] text-zinc-400">
            <FolderTree className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <span className="truncate">{asset.folderPath.slice(1).join(' / ') || asset.folderPath[0]}</span>
          </div>
        )}

        {/* Independent Progress Tracking: Mowing, Spraying, Wicking */}
        {supportsProgress && (
          <div className="rounded-2xl border border-[#2E2E32] bg-[#202024] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                Work Progress
              </span>
              {progress?.[activeOp]?.updatedAt ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    currentOpProgress.source === 'demo_sample'
                      ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                      : 'bg-[#30D158]/15 text-[#30D158] ring-1 ring-[#30D158]/30'
                  }`}
                >
                  {currentOpProgress.source === 'demo_sample'
                    ? 'Sample Data'
                    : 'Field Update'}
                </span>
              ) : (
                <span className="text-[10px] text-zinc-500">Not logged</span>
              )}
            </div>

            {/* 3 independent activity tabs */}
            <div className="grid grid-cols-3 gap-1.5">
              {OPERATIONS.map((op) => {
                const Icon = op.icon;
                const opRec = progress?.[op.id];
                const pct = opRec?.percent ?? 0;
                const status = opRec?.status ?? 'not_started';
                const isSelected = activeOp === op.id;
                const dotColor =
                  status === 'completed'
                    ? 'bg-[#30D158]'
                    : status === 'in_progress'
                    ? 'bg-[#FF9F0A]'
                    : status === 'needs_rework'
                    ? 'bg-[#FF453A]'
                    : 'bg-zinc-600';

                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setActiveOp(op.id)}
                    className={`flex flex-col items-start gap-1 rounded-xl border px-2.5 py-2 text-left transition-all ${
                      isSelected
                        ? 'border-[#FF6633] bg-[#FF6633]/15 text-white'
                        : 'border-[#323236] bg-[#18181B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon className="h-3.5 w-3.5" />
                      <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                    </div>
                    <div className="flex w-full items-baseline justify-between">
                      <span className="text-[11px] font-bold">{op.label}</span>
                      <span className="font-mono text-[10px] opacity-80">{pct}%</span>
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
                    className={`rounded-lg border py-1.5 text-[11px] font-semibold transition-all active:scale-95 ${
                      active
                        ? opt.activeClass
                        : 'border-[#323236] bg-[#18181B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Completion percentage slider */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={currentOpProgress.percent}
                onChange={(e) => handlePercentChange(Number(e.target.value))}
                aria-label={`${activeOp} completion percentage`}
                className="h-1.5 flex-1 cursor-pointer accent-[#FF6633]"
              />
              <span className="w-10 text-right font-mono text-xs font-bold text-white">
                {currentOpProgress.percent}%
              </span>
            </div>

            {/* Optional short field note */}
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={handleNoteBlur}
              placeholder={`Add ${activeOp} note for ${asset.name}...`}
              className="w-full rounded-xl border border-[#323236] bg-[#141417] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#FF6633] focus:outline-none"
            />
          </div>
        )}

        {/* Linked Geotagged Photos */}
        {linkedPhotos.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-zinc-300">
                Linked Photos ({linkedPhotos.length})
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {linkedPhotos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => onSelectPhoto(photo)}
                  className="group relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#3A3A3C] bg-black"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || 'Field photo'}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
                  <span
                    className={`absolute bottom-1 left-1 rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                      photo.source === 'demo_sample'
                        ? 'bg-sky-500/90 text-black'
                        : 'bg-[#FF6633] text-white'
                    }`}
                  >
                    {photo.source === 'demo_sample' ? 'Sample' : 'Field'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {asset.description && (
          <div className="rounded-xl border border-[#2C2C2E] bg-[#222226] p-2.5 text-[11px] text-zinc-300">
            {asset.description}
          </div>
        )}
      </div>
    </div>
  );
}
