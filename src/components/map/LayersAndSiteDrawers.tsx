'use client';

import React, { useRef, useState } from 'react';
import {
  X,
  Layers,
  Eye,
  EyeOff,
  Tag,
  Camera,
  Upload,
  Globe,
  RotateCcw,
  Download,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { BasemapId, ParsedSiteModel } from '@/lib/map/types';
import type { ClientArcGisAuthState } from '@/lib/arcgis/clientAuth';

interface LayersSheetProps {
  site: ParsedSiteModel | null;
  basemap: BasemapId;
  layerVisibility: Record<string, boolean>;
  showLabels: boolean;
  showPhotos: boolean;
  showSampleData: boolean;
  hasNativeKml: boolean;
  showNativeKml: boolean;
  photoCount: number;
  onChangeBasemap: (basemap: BasemapId) => void;
  onToggleLayer: (groupId: string) => void;
  onToggleLabels: () => void;
  onTogglePhotos: () => void;
  onToggleSampleData: () => void;
  onToggleNativeKml: () => void;
  onClose: () => void;
}

export function LayersSheet({
  site,
  basemap,
  layerVisibility,
  showLabels,
  showPhotos,
  showSampleData,
  hasNativeKml,
  showNativeKml,
  photoCount,
  onChangeBasemap,
  onToggleLayer,
  onToggleLabels,
  onTogglePhotos,
  onToggleSampleData,
  onToggleNativeKml,
  onClose,
}: LayersSheetProps) {
  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex max-h-[72%] flex-col rounded-t-3xl border-t border-[#3A3A3C] bg-[#18181B]/95 shadow-[0_-16px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex justify-center pt-2 pb-1">
        <div className="h-1 w-10 rounded-full bg-white/20" />
      </div>

      <div className="flex items-center justify-between px-4 pb-2.5 pt-1">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#FF6633]" />
          <h3 className="text-sm font-bold text-white">Layers &amp; Imagery</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close layers"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-3.5 no-scrollbar">
        {/* Basemap Switcher */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Basemap
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'satellite', label: 'Satellite' },
                { id: 'hybrid', label: 'Hybrid' },
                { id: 'dark', label: 'Dark Map' },
              ] as const
            ).map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => onChangeBasemap(bm.id)}
                className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                  basemap === bm.id
                    ? 'border-[#FF6633] bg-[#FF6633]/20 text-white'
                    : 'border-[#2E2E32] bg-[#222226] text-zinc-400 hover:text-white'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Display toggles */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleLabels}
            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
              showLabels
                ? 'border-[#FF6633]/50 bg-[#FF6633]/15 text-white'
                : 'border-[#2E2E32] bg-[#222226] text-zinc-400'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5" /> KMZ Labels
            </span>
            <span className="text-[10px]">{showLabels ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePhotos}
            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
              showPhotos
                ? 'border-[#FF6633]/50 bg-[#FF6633]/15 text-white'
                : 'border-[#2E2E32] bg-[#222226] text-zinc-400'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5" /> Photos ({photoCount})
            </span>
            <span className="text-[10px]">{showPhotos ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Dynamic KMZ Infrastructure Layers */}
        {site && site.layerGroups.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              KMZ Overlays
            </div>
            <div className="divide-y divide-[#2A2A2E] overflow-hidden rounded-2xl border border-[#2E2E32] bg-[#202024]">
              {hasNativeKml && (
                <button
                  type="button"
                  onClick={onToggleNativeKml}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-[#2A2A2E]/60"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                    <span className="text-xs font-semibold text-white">
                      ArcGIS Native KMLLayer
                    </span>
                  </div>
                  {showNativeKml ? (
                    <Eye className="h-4 w-4 text-[#FF6633]" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-zinc-600" />
                  )}
                </button>
              )}

              {site.layerGroups.map((group) => {
                const visible = layerVisibility[group.id] ?? true;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => onToggleLayer(group.id)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-[#2A2A2E]/60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <span
                        className={`truncate text-xs font-semibold ${
                          visible ? 'text-white' : 'text-zinc-500'
                        }`}
                      >
                        {group.label}
                      </span>
                      <span className="rounded bg-[#2C2C2E] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        {group.featureCount}
                      </span>
                    </div>
                    {visible ? (
                      <Eye className="h-4 w-4 shrink-0 text-[#FF6633]" />
                    ) : (
                      <EyeOff className="h-4 w-4 shrink-0 text-zinc-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Explicit Sample Demo Data Toggle */}
        {site?.sourceType === 'sample' && (
          <button
            type="button"
            onClick={onToggleSampleData}
            className="flex w-full items-center justify-between rounded-2xl border border-sky-500/25 bg-sky-500/10 px-3 py-2.5 text-left"
          >
            <div className="pr-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Simulated Demo Progress &amp; Photos</span>
              </div>
              <p className="mt-0.5 text-[10px] text-zinc-400">
                Clearly badged demo overlays. Turn off to view only real KMZ geometry &amp; your field logs.
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                showSampleData
                  ? 'bg-sky-500 text-black'
                  : 'bg-zinc-700 text-zinc-300'
              }`}
            >
              {showSampleData ? 'ON' : 'OFF'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

interface SiteManagerSheetProps {
  site: ParsedSiteModel | null;
  authState: ClientArcGisAuthState;
  nativeKmlStatus: 'idle' | 'loading' | 'loaded' | 'error';
  nativeKmlMessage?: string;
  loadingSite: boolean;
  siteError: string | null;
  cacheHit: boolean;
  canInstallPwa: boolean;
  isIosBrowser: boolean;
  onUploadFile: (file: File) => void;
  onLoadHostedUrl: (url: string) => void;
  onResetToSample: () => void;
  onInstallPwa: () => void;
  onRetryAuth: () => void;
  onClose: () => void;
}

export function SiteManagerSheet({
  site,
  authState,
  nativeKmlStatus,
  nativeKmlMessage,
  loadingSite,
  siteError,
  cacheHit,
  canInstallPwa,
  isIosBrowser,
  onUploadFile,
  onLoadHostedUrl,
  onResetToSample,
  onInstallPwa,
  onRetryAuth,
  onClose,
}: SiteManagerSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState(site?.sourceUrl || '');
  const [showIosGuide, setShowIosGuide] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    onLoadHostedUrl(urlInput.trim());
  };

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex max-h-[82%] flex-col rounded-t-3xl border-t border-[#3A3A3C] bg-[#18181B]/95 shadow-[0_-16px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex justify-center pt-2 pb-1">
        <div className="h-1 w-10 rounded-full bg-white/20" />
      </div>

      <div className="flex items-center justify-between px-4 pb-2.5 pt-1">
        <h3 className="text-sm font-bold text-white">Project Map &amp; KMZ</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close site manager"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2C2C2E] text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-3 no-scrollbar">
        {/* Active Site Summary */}
        {site && (
          <div className="rounded-2xl border border-[#2E2E32] bg-[#202024] p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-bold text-white">
                {site.fileName}
              </span>
              <span className="shrink-0 rounded-md bg-[#FF6633]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF6633]">
                {cacheHit ? 'Cached' : 'Parsed'}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-400">
              <span>{site.assets.length} features</span>
              {site.totalStatedAcres > 0 && <span>{site.totalStatedAcres} ac (KMZ)</span>}
              <span className="font-mono text-[10px] text-zinc-500">
                #{site.contentHash.slice(0, 8)}
              </span>
            </div>
            {nativeKmlStatus !== 'idle' && (
              <div className="text-[10px] text-sky-300">
                ArcGIS Native KMLLayer:{' '}
                {nativeKmlStatus === 'loading'
                  ? 'Loading…'
                  : nativeKmlStatus === 'loaded'
                  ? 'Active'
                  : nativeKmlMessage || 'Unavailable'}
              </div>
            )}
            {site.warnings.length > 0 && (
              <div className="mt-1 rounded-xl bg-[#FF9F0A]/10 p-2 text-[10px] text-[#FF9F0A]">
                {site.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Upload / Replace KMZ or KML */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".kmz,.kml,application/vnd.google-earth.kmz,application/vnd.google-earth.kml+xml"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loadingSite}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#FF6633]/60 bg-[#FF6633]/10 py-3.5 text-xs font-bold text-white hover:bg-[#FF6633]/20 active:scale-[0.99] disabled:opacity-50"
        >
          <Upload className="h-4 w-4 text-[#FF6633]" />
          <span>{loadingSite ? 'Loading Map File…' : 'Upload / Replace KMZ or KML'}</span>
        </button>

        {/* Hosted Project KMZ URL */}
        <form onSubmit={handleUrlSubmit} className="space-y-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Hosted Project KMZ / KML URL
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Globe className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://.../project-map.kmz"
                className="w-full rounded-xl border border-[#323236] bg-[#141417] py-2 pl-8 pr-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#FF6633] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loadingSite || !urlInput.trim()}
              className="rounded-xl bg-[#2C2C2E] px-3 text-xs font-bold text-white hover:bg-[#3A3A3C] disabled:opacity-40"
            >
              Load
            </button>
          </div>
        </form>

        {siteError && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FF453A]/35 bg-[#FF453A]/10 p-2.5 text-[11px] text-[#FF6961]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{siteError}</span>
          </div>
        )}

        {/* Reset to Built-in Tupelo Sample */}
        {site?.sourceType !== 'sample' && (
          <button
            type="button"
            onClick={onResetToSample}
            disabled={loadingSite}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#323236] bg-[#222226] py-2.5 text-xs font-semibold text-zinc-200 hover:bg-[#2C2C2E]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#FF6633]" />
            <span>Restore Tupelo Project KMZ</span>
          </button>
        )}

        {/* ArcGIS OAuth Status */}
        <div className="rounded-2xl border border-[#2E2E32] bg-[#1D1D21] p-3 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-zinc-300">ArcGIS OAuth 2.0</span>
            {authState.authenticated ? (
              <span className="flex items-center gap-1 font-semibold text-[#30D158]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Authenticated
              </span>
            ) : (
              <span className="flex items-center gap-1 font-semibold text-[#FF9F0A]">
                <ShieldAlert className="h-3.5 w-3.5" />
                {authState.status === 'unconfigured'
                  ? 'Not Configured'
                  : authState.status === 'offline'
                  ? 'Offline'
                  : 'Auth Error'}
              </span>
            )}
          </div>
          {!authState.authenticated && authState.message && (
            <div className="mt-1.5 space-y-1.5 text-[10px] text-zinc-400">
              <p>{authState.message}</p>
              <button
                type="button"
                onClick={onRetryAuth}
                className="rounded-lg bg-[#2C2C2E] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#3A3A3C]"
              >
                Retry Token Fetch
              </button>
            </div>
          )}
        </div>

        {/* PWA Installation */}
        {(canInstallPwa || isIosBrowser) && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                if (canInstallPwa) onInstallPwa();
                else setShowIosGuide(!showIosGuide);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6633] py-2.5 text-xs font-bold text-white shadow hover:bg-[#E05526]"
            >
              <Download className="h-4 w-4" />
              <span>Install UtilityVision Map PWA</span>
            </button>
            {showIosGuide && (
              <p className="rounded-xl bg-[#222226] p-2.5 text-[11px] text-zinc-300">
                In Safari, tap the <strong>Share</strong> icon and choose{' '}
                <strong>Add to Home Screen</strong> to install `/map` as a standalone app.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
