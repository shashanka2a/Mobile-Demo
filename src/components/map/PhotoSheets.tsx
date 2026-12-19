'use client';

import React, { useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  X,
  Crosshair,
  Trash2,
  MapPin,
  Maximize2,
} from 'lucide-react';
import type { GeotaggedPhoto, MapAsset } from '@/lib/map/types';
import type { GpsPositionState } from './ArcGisFieldMap';

interface PhotoCaptureSheetProps {
  selectedAsset: MapAsset | null;
  gpsPosition: GpsPositionState | null;
  mapCenter: [number, number] | null;
  siteCenter: [number, number];
  onCancel: () => void;
  onSavePhoto: (params: {
    dataUrl: string;
    caption: string;
    lat: number;
    lng: number;
    accuracyM?: number;
    coordSource: 'gps' | 'asset' | 'map_center';
    assetId?: string;
    assetName?: string;
  }) => void;
}

async function compressImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  // Resize large phone camera captures to max 1280px for fast IndexedDB persistence
  return new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 1280;
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim) {
        resolve(dataUrl);
        return;
      }
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function PhotoCaptureSheet({
  selectedAsset,
  gpsPosition,
  mapCenter,
  siteCenter,
  onCancel,
  onSavePhoto,
}: PhotoCaptureSheetProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const defaultSource: 'gps' | 'asset' | 'map_center' = selectedAsset
    ? 'asset'
    : gpsPosition
    ? 'gps'
    : 'map_center';

  const [coordSource, setCoordSource] = useState<'gps' | 'asset' | 'map_center'>(defaultSource);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState(
    selectedAsset ? `${selectedAsset.name} — ` : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const resolvedCoords = (() => {
    if (coordSource === 'gps' && gpsPosition) {
      return { lat: gpsPosition.lat, lng: gpsPosition.lng, accuracyM: gpsPosition.accuracyM };
    }
    if (coordSource === 'asset' && selectedAsset) {
      return { lat: selectedAsset.centroid[1], lng: selectedAsset.centroid[0] };
    }
    const center = mapCenter || siteCenter;
    return { lat: center[1], lng: center[0] };
  })();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSave = () => {
    if (!previewUrl) {
      setError('Capture or choose a photo first.');
      return;
    }
    onSavePhoto({
      dataUrl: previewUrl,
      caption: caption.trim() || 'Field Photo',
      lat: resolvedCoords.lat,
      lng: resolvedCoords.lng,
      accuracyM: resolvedCoords.accuracyM,
      coordSource,
      assetId: selectedAsset?.id,
      assetName: selectedAsset?.name,
    });
  };

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex max-h-[78%] flex-col rounded-t-3xl border-t border-[#3A3A3C] bg-[#18181B]/95 shadow-[0_-16px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex justify-center pt-2 pb-1">
        <div className="h-1 w-10 rounded-full bg-white/20" />
      </div>

      <div className="flex items-center justify-between px-4 pb-2.5 pt-1">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-[#FF6633]" />
          <h3 className="text-sm font-bold text-white">Add Geotagged Photo</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close photo capture"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-3 no-scrollbar">
        {/* Hidden native camera & gallery file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {previewUrl ? (
          <div className="relative overflow-hidden rounded-2xl border border-[#3A3A3C] bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Captured field preview"
              className="max-h-44 w-full object-cover"
            />
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="absolute right-2 top-2 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur"
            >
              Retake
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={processing}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#FF6633]/40 bg-[#FF6633]/15 py-5 text-xs font-bold text-white hover:bg-[#FF6633]/25 active:scale-95"
            >
              <Camera className="h-6 w-6 text-[#FF6633]" />
              <span>Take Photo</span>
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={processing}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#3A3A3C] bg-[#222226] py-5 text-xs font-bold text-white hover:bg-[#2C2C2E] active:scale-95"
            >
              <ImageIcon className="h-6 w-6 text-sky-400" />
              <span>Choose Image</span>
            </button>
          </div>
        )}

        {/* Geotag source selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-zinc-300">Pin Location</span>
            <span className="font-mono text-[10px] text-zinc-400">
              {resolvedCoords.lat.toFixed(5)}, {resolvedCoords.lng.toFixed(5)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!gpsPosition}
              onClick={() => setCoordSource('gps')}
              className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-colors ${
                coordSource === 'gps'
                  ? 'border-[#0A84FF] bg-[#0A84FF]/20 text-[#64D2FF]'
                  : 'border-[#323236] bg-[#222226] text-zinc-400 disabled:opacity-40'
              }`}
            >
              Device GPS
            </button>
            <button
              type="button"
              disabled={!selectedAsset}
              onClick={() => setCoordSource('asset')}
              className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-colors ${
                coordSource === 'asset'
                  ? 'border-[#FF6633] bg-[#FF6633]/20 text-[#FF6633]'
                  : 'border-[#323236] bg-[#222226] text-zinc-400 disabled:opacity-40'
              }`}
            >
              Selected Asset
            </button>
            <button
              type="button"
              onClick={() => setCoordSource('map_center')}
              className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-colors ${
                coordSource === 'map_center'
                  ? 'border-[#FF6633] bg-[#FF6633]/20 text-[#FF6633]'
                  : 'border-[#323236] bg-[#222226] text-zinc-400'
              }`}
            >
              Map Center
            </button>
          </div>
        </div>

        {/* Caption */}
        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Caption (e.g. Row 4 wicking completed)..."
          className="w-full rounded-xl border border-[#323236] bg-[#141417] px-3 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#FF6633] focus:outline-none"
        />

        {error && <p className="text-xs font-medium text-[#FF453A]">{error}</p>}

        <button
          type="button"
          onClick={handleSave}
          disabled={!previewUrl || processing}
          className="w-full rounded-2xl bg-[#FF6633] py-3 text-xs font-bold text-white shadow-lg transition-all hover:bg-[#E05526] active:scale-[0.98] disabled:opacity-40"
        >
          {processing ? 'Processing Photo…' : 'Save Geotagged Photo'}
        </button>
      </div>
    </div>
  );
}

interface PhotoPreviewSheetProps {
  photo: GeotaggedPhoto;
  onClose: () => void;
  onZoomToPhoto: (photo: GeotaggedPhoto) => void;
  onDeletePhoto: (id: string) => void;
}

export function PhotoPreviewSheet({
  photo,
  onClose,
  onZoomToPhoto,
  onDeletePhoto,
}: PhotoPreviewSheetProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const isSample = photo.source === 'demo_sample';

  return (
    <>
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[64%] flex-col rounded-t-3xl border-t border-[#3A3A3C] bg-[#18181B]/95 shadow-[0_-16px_40px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex justify-center pt-2 pb-1">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-1">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  isSample
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-[#FF6633]/20 text-[#FF6633]'
                }`}
              >
                {isSample ? 'Sample Demo Photo' : 'Field Photo'}
              </span>
              {photo.assetName && (
                <span className="truncate text-[11px] font-medium text-zinc-400">
                  {photo.assetName}
                </span>
              )}
            </div>
            <h3 className="mt-1 truncate text-sm font-bold text-white">
              {photo.caption}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onZoomToPhoto(photo)}
              title="Zoom to Photo Pin"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-white hover:bg-[#3A3A3C]"
            >
              <Crosshair className="h-4 w-4 text-[#FF6633]" />
            </button>
            {!isSample && (
              <button
                type="button"
                onClick={() => onDeletePhoto(photo.id)}
                title="Delete Field Photo"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF453A]/15 text-[#FF453A] hover:bg-[#FF453A]/25"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo preview"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 space-y-2.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className="group relative block w-full overflow-hidden rounded-2xl border border-[#3A3A3C] bg-black"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.dataUrl}
              alt={photo.caption}
              className="max-h-48 w-full object-cover"
            />
            <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur">
              <Maximize2 className="h-3 w-3" /> Expand
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#222226] px-3 py-2 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1 font-mono text-zinc-200">
              <MapPin className="h-3.5 w-3.5 text-[#FF6633]" />
              {photo.lat.toFixed(5)}, {photo.lng.toFixed(5)}
              {photo.accuracyM ? ` (±${Math.round(photo.accuracyM)}m)` : ''}
            </span>
            <span className="text-[10px]">
              {new Date(photo.createdAt).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>
      </div>

      {fullscreen && (
        <div
          onClick={() => setFullscreen(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
            aria-label="Close fullscreen image"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.dataUrl}
            alt={photo.caption}
            className="max-h-[82dvh] max-w-full rounded-2xl object-contain"
          />
          <p className="mt-3 max-w-md text-center text-xs text-zinc-300">{photo.caption}</p>
        </div>
      )}
    </>
  );
}
