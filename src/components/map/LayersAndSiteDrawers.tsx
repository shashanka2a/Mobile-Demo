'use client';

import React, { useRef, useState } from 'react';
import {
  X,
  Layers,
  Tag,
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

function TogglePill({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? 'bg-[#FF6633]' : 'bg-white/[0.14]'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
  );
}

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

const BASEMAP_OPTIONS: Array<{
  id: BasemapId;
  label: string;
  swatchClass: string;
}> = [
  {
    id: 'satellite',
    label: 'Satellite',
    swatchClass: 'bg-gradient-to-br from-[#23392D] via-[#1B2B28] to-[#11191D]',
  },
  {
    id: 'hybrid',
    label: 'Hybrid',
    swatchClass: 'bg-gradient-to-br from-[#2A3F32] via-[#1E2E36] to-[#151D26]',
  },
  {
    id: 'dark',
    label: 'Dark',
    swatchClass: 'bg-gradient-to-br from-[#22252C] via-[#17191E] to-[#0D0E12]',
  },
];

export function LayersSheet({
  site,
  basemap,
  layerVisibility,
  showLabels,
  showSampleData,
  hasNativeKml,
  showNativeKml,
  onChangeBasemap,
  onToggleLayer,
  onToggleLabels,
  onToggleSampleData,
  onToggleNativeKml,
  onClose,
}: LayersSheetProps) {
  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="uv-fade-in pointer-events-auto absolute inset-0 z-30 bg-black/30 backdrop-blur-[1px]"
      />
      <div
        className="uv-glass-sheet uv-sheet-enter pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex max-h-[74%] flex-col rounded-t-[28px] border-t border-white/[0.09]"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-9 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between px-4 pb-3 pt-1">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#FF6633]" />
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Map Layers
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layers"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-zinc-400 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-1 no-scrollbar">
          {/* Visual Basemap Picker */}
          <div className="space-y-2">
            <div className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              Imagery
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BASEMAP_OPTIONS.map((bm) => {
                const active = basemap === bm.id;
                return (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => onChangeBasemap(bm.id)}
                    className={`group flex flex-col overflow-hidden rounded-2xl p-1.5 text-left transition-all ${
                      active
                        ? 'bg-white/[0.1] ring-1 ring-[#FF6633]'
                        : 'bg-white/[0.04] ring-1 ring-white/[0.07] hover:bg-white/[0.07]'
                    }`}
                  >
                    <div
                      className={`relative h-9 w-full overflow-hidden rounded-xl ${bm.swatchClass}`}
                    >
                      <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(to_right,rgba(255,255,255,0.16)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.16)_1px,transparent_1px)] [background-size:10px_10px]" />
                      {bm.id === 'hybrid' && (
                        <span className="absolute bottom-1 right-1.5 rounded bg-black/55 px-1 text-[8px] font-medium text-white/80">
                          Aa
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-1.5 px-0.5 text-[11px] font-medium ${
                        active ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200'
                      }`}
                    >
                      {bm.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Labels Toggle */}
          <button
            type="button"
            onClick={onToggleLabels}
            className="flex w-full items-center justify-between rounded-2xl bg-white/[0.04] px-3.5 py-2.5 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.07]"
          >
            <span className="flex items-center gap-2.5 text-xs font-medium text-white">
              <Tag className="h-3.5 w-3.5 text-zinc-400" />
              KMZ Feature Labels
            </span>
            <TogglePill checked={showLabels} />
          </button>

          {/* Dynamic KMZ Infrastructure Layers */}
          {site && site.layerGroups.length > 0 && (
            <div className="space-y-2">
              <div className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                Overlays
              </div>
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.06]">
                {hasNativeKml && (
                  <button
                    type="button"
                    onClick={onToggleNativeKml}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                      <span className="text-xs font-medium text-white">
                        ArcGIS Native KMLLayer
                      </span>
                    </div>
                    <TogglePill checked={showNativeKml} />
                  </button>
                )}

                {site.layerGroups.map((group) => {
                  const visible = layerVisibility[group.id] ?? true;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => onToggleLayer(group.id)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5 pr-3">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full transition-opacity ${
                            visible ? 'opacity-100' : 'opacity-30'
                          }`}
                          style={{ backgroundColor: group.color }}
                        />
                        <span
                          className={`truncate text-xs font-medium transition-colors ${
                            visible ? 'text-white' : 'text-zinc-500'
                          }`}
                        >
                          {group.label}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                          {group.featureCount}
                        </span>
                      </div>
                      <TogglePill checked={visible} />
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
              className="flex w-full items-center justify-between rounded-2xl bg-sky-400/[0.07] px-3.5 py-2.5 text-left ring-1 ring-sky-400/20 transition-colors hover:bg-sky-400/[0.11]"
            >
              <div className="pr-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-sky-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Simulated Demo Progress</span>
                </div>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Turn off to view only real KMZ geometry &amp; your field logs.
                </p>
              </div>
              <TogglePill checked={showSampleData} />
            </button>
          )}
        </div>
      </div>
    </>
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
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="uv-fade-in pointer-events-auto absolute inset-0 z-30 bg-black/30 backdrop-blur-[1px]"
      />
      <div
        className="uv-glass-sheet uv-sheet-enter pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex max-h-[82%] flex-col rounded-t-[28px] border-t border-white/[0.09]"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-9 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between px-4 pb-3 pt-1">
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            Project Map &amp; KMZ
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close site manager"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-zinc-400 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 pb-1 no-scrollbar">
          {/* Active Site Summary */}
          {site && (
            <div className="space-y-1.5 rounded-2xl bg-white/[0.04] p-3.5 ring-1 ring-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-white">
                  {site.fileName}
                </span>
                <span className="shrink-0 rounded-full bg-[#FF6633]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#FF8157]">
                  {cacheHit ? 'Cached' : 'Parsed'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-zinc-400">
                <span>{site.assets.length} features</span>
                {site.totalStatedAcres > 0 && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span>{site.totalStatedAcres} ac</span>
                  </>
                )}
                <span className="text-zinc-600">·</span>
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
                <div className="mt-1 rounded-xl bg-[#FF9F0A]/10 p-2 text-[10px] text-[#FFB340]">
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
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#FF6633]/45 bg-[#FF6633]/[0.08] py-3.5 text-xs font-semibold text-white transition-all hover:bg-[#FF6633]/[0.14] active:scale-[0.99] disabled:opacity-50"
          >
            <Upload className="h-4 w-4 text-[#FF6633]" />
            <span>{loadingSite ? 'Loading Map File…' : 'Upload / Replace KMZ or KML'}</span>
          </button>

          {/* Hosted Project KMZ URL */}
          <form onSubmit={handleUrlSubmit} className="space-y-1.5">
            <label className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              Hosted KMZ / KML URL
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://.../project-map.kmz"
                  className="w-full rounded-xl border border-white/[0.08] bg-black/30 py-2.5 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 transition-colors focus:border-[#FF6633]/60 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loadingSite || !urlInput.trim()}
                className="rounded-xl bg-white/[0.1] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.16] disabled:opacity-40"
              >
                Load
              </button>
            </div>
          </form>

          {siteError && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 p-3 text-[11px] text-[#FF6961]">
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
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/[0.05] py-2.5 text-xs font-medium text-zinc-200 ring-1 ring-white/[0.07] transition-colors hover:bg-white/[0.09]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#FF6633]" />
              <span>Restore Tupelo Project KMZ</span>
            </button>
          )}

          {/* ArcGIS OAuth Status */}
          <div className="rounded-2xl bg-white/[0.03] px-3.5 py-2.5 text-[11px] ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-zinc-300">ArcGIS OAuth 2.0</span>
              {authState.authenticated ? (
                <span className="flex items-center gap-1 font-medium text-[#32D74B]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                </span>
              ) : (
                <span className="flex items-center gap-1 font-medium text-[#FFB340]">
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
                  className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-[10px] font-medium text-white hover:bg-white/[0.14]"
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
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6633] py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#E85B2C]"
              >
                <Download className="h-4 w-4" />
                <span>Install Map App</span>
              </button>
              {showIosGuide && (
                <p className="rounded-2xl bg-white/[0.04] p-3 text-[11px] leading-relaxed text-zinc-300 ring-1 ring-white/[0.06]">
                  In Safari, tap <strong>Share</strong> and choose{' '}
                  <strong>Add to Home Screen</strong> to install as a standalone app.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
