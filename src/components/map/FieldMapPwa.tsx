'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  X,
  Layers,
  Maximize2,
  LocateFixed,
  Camera,
  FolderOpen,
  WifiOff,
  ShieldAlert,
  Scissors,
  Droplets,
  Sprout,
  LayoutGrid,
  MapPin,
} from 'lucide-react';
import {
  ArcGisFieldMap,
  isPublicHttpUrl,
  type ActivityFilterMode,
  type ArcGisMapImperativeHandle,
  type GpsPositionState,
} from './ArcGisFieldMap';
import { MapViewportShell } from './MapViewportShell';
import { AssetDetailSheet } from './AssetDetailSheet';
import { PhotoCaptureSheet, PhotoPreviewSheet } from './PhotoSheets';
import { LayersSheet, SiteManagerSheet } from './LayersAndSiteDrawers';
import {
  initializeArcGisAuth,
  stopArcGisAuthRenewal,
  subscribeArcGisAuth,
  type ClientArcGisAuthState,
} from '@/lib/arcgis/clientAuth';
import {
  KMZ_PARSER_VERSION,
  computeContentHash,
  parseKmzOrKmlBuffer,
} from '@/lib/map/kmzParser';
import {
  deletePhoto,
  getMapPreferences,
  getParsedSiteCache,
  getPhotosForSite,
  getProgressForSite,
  getStoredSite,
  saveAssetProgress,
  saveMapPreferences,
  saveParsedSiteCache,
  savePhoto,
  saveStoredSite,
} from '@/lib/map/indexedDb';
import {
  buildDemoSamplePhotos,
  buildDemoSampleProgress,
} from '@/lib/map/sampleDemoData';
import type {
  AssetProgressRecord,
  BasemapId,
  GeotaggedPhoto,
  MapAsset,
  OperationProgress,
  OperationType,
  ParsedSiteModel,
} from '@/lib/map/types';

const DEFAULT_SAMPLE_KMZ_URL = '/samples/WICKD_Tupelo_Panel_Mapping.kmz';
const DEFAULT_SAMPLE_FILENAME = 'WICKD_Tupelo Panel Mapping.kmz';

type ActiveDrawer = 'none' | 'layers' | 'site' | 'capture_photo';

function distanceMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function FieldMapPwa() {
  const searchParams = useSearchParams();
  const mapHandleRef = useRef<ArcGisMapImperativeHandle | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);
  const deferredPromptRef = useRef<any>(null);
  const searchBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [authState, setAuthState] = useState<ClientArcGisAuthState>({
    status: 'initializing',
    authenticated: false,
    configured: false,
    token: null,
    expiresAt: null,
    message: null,
    errorCode: null,
  });

  const [isOffline, setIsOffline] = useState(false);
  const [imageryUnavailable, setImageryUnavailable] = useState(false);
  const [authBannerDismissed, setAuthBannerDismissed] = useState(false);

  // Site & KMZ state
  const [site, setSite] = useState<ParsedSiteModel | null>(null);
  const [nativeKmlUrl, setNativeKmlUrl] = useState<string | null>(null);
  const [nativeKmlStatus, setNativeKmlStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [nativeKmlMessage, setNativeKmlMessage] = useState<string | undefined>();
  const [loadingSite, setLoadingSite] = useState(true);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [cacheHit, setCacheHit] = useState(false);

  // Map presentation & filters
  const [basemap, setBasemap] = useState<BasemapId>('satellite');
  const [activityMode, setActivityMode] = useState<ActivityFilterMode>('all');
  const [layerVisibility, setLayerVisibility] = useState<Record<string, boolean>>({});
  const [showLabels, setShowLabels] = useState(true);
  const [showPhotos, setShowPhotos] = useState(true);
  const [showNativeKml, setShowNativeKml] = useState(true);
  const [showSampleData, setShowSampleData] = useState(true);

  // Field data persisted in IndexedDB
  const [storedProgress, setStoredProgress] = useState<Record<string, AssetProgressRecord>>({});
  const [storedPhotos, setStoredPhotos] = useState<GeotaggedPhoto[]>([]);

  // Active selection & UI sheets
  const [selectedAsset, setSelectedAsset] = useState<MapAsset | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<GeotaggedPhoto | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  // Device GPS state
  const [gpsPosition, setGpsPosition] = useState<GpsPositionState | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'acquiring' | 'active' | 'denied' | 'error'>('idle');
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);

  // PWA install prompt
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isIosBrowser, setIsIosBrowser] = useState(false);

  // Register Service Worker + listen for online/offline & PWA installability
  useEffect(() => {
    setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false);

    const handleOnline = () => {
      setIsOffline(false);
      setImageryUnavailable(false);
      void initializeArcGisAuth();
    };
    const handleOffline = () => {
      setIsOffline(true);
      setImageryUnavailable(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as any)?.standalone);
    setIsIosBrowser(isIos && !isStandalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e;
      setCanInstallPwa(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  // Initialize & subscribe to server-side ArcGIS OAuth 2.0 token service
  useEffect(() => {
    const unsub = subscribeArcGisAuth(setAuthState);
    void initializeArcGisAuth();
    return () => {
      unsub();
      stopArcGisAuthRenewal();
    };
  }, []);

  // Hydrate persisted progress & photos for a parsed site
  const hydrateSiteFieldData = useCallback(async (model: ParsedSiteModel) => {
    try {
      const [progList, photoList] = await Promise.all([
        getProgressForSite(model.contentHash),
        getPhotosForSite(model.contentHash),
      ]);
      const progMap: Record<string, AssetProgressRecord> = {};
      for (const rec of progList) {
        progMap[rec.assetId] = rec;
      }
      setStoredProgress(progMap);
      setStoredPhotos(photoList);
    } catch {
      setStoredProgress({});
      setStoredPhotos([]);
    }
  }, []);

  // Core KMZ/KML loader with SHA-256 content-hash cache invalidation in IndexedDB
  const loadFromBuffer = useCallback(
    async (params: {
      buffer: ArrayBuffer;
      fileName: string;
      sourceType: 'sample' | 'upload' | 'url';
      sourceUrl?: string;
    }) => {
      setLoadingSite(true);
      setSiteError(null);
      try {
        const contentHash = await computeContentHash(params.buffer);
        let model = await getParsedSiteCache(contentHash, KMZ_PARSER_VERSION).catch(
          () => undefined
        );
        let wasCached = Boolean(model);

        if (!model) {
          model = await parseKmzOrKmlBuffer({
            buffer: params.buffer,
            fileName: params.fileName,
            sourceType: params.sourceType,
            sourceUrl: params.sourceUrl,
            contentHash,
          });
          await saveParsedSiteCache(model).catch(() => {});
          wasCached = false;
        }

        // Persist raw bytes & active site hash in IndexedDB for offline reload
        await saveStoredSite({
          contentHash: model.contentHash,
          fileName: model.fileName,
          siteName: model.siteName,
          sourceType: model.sourceType,
          sourceUrl: model.sourceUrl,
          rawBytes: params.buffer,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});

        const prefs = await getMapPreferences();
        await saveMapPreferences({
          ...prefs,
          activeSiteHash: model.contentHash,
        }).catch(() => {});

        setCacheHit(wasCached);
        setSite(model);
        setSelectedAsset(null);
        setSelectedPhoto(null);
        setNativeKmlUrl(
          params.sourceType === 'url' && isPublicHttpUrl(params.sourceUrl)
            ? params.sourceUrl || null
            : null
        );
        await hydrateSiteFieldData(model);
      } catch (err) {
        setSiteError(
          err instanceof Error ? err.message : 'Unable to parse the selected KMZ/KML file.'
        );
      } finally {
        setLoadingSite(false);
      }
    },
    [hydrateSiteFieldData]
  );

  const loadDefaultSampleKmz = useCallback(async () => {
    setLoadingSite(true);
    setSiteError(null);
    try {
      const res = await fetch(DEFAULT_SAMPLE_KMZ_URL);
      if (!res.ok) {
        throw new Error(`Could not load built-in sample KMZ (HTTP ${res.status}).`);
      }
      const buffer = await res.arrayBuffer();
      await loadFromBuffer({
        buffer,
        fileName: DEFAULT_SAMPLE_FILENAME,
        sourceType: 'sample',
      });
    } catch (err) {
      setSiteError(err instanceof Error ? err.message : 'Failed to load default site KMZ.');
      setLoadingSite(false);
    }
  }, [loadFromBuffer]);

  const handleLoadHostedUrl = useCallback(
    async (rawUrl: string) => {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        setSiteError('Please enter a valid http(s) KMZ or KML URL.');
        return;
      }

      const fileName =
        decodeURIComponent(parsedUrl.pathname.split('/').pop() || 'hosted-project.kmz');
      const isPublic = isPublicHttpUrl(rawUrl);

      setLoadingSite(true);
      setSiteError(null);

      // Prioritize native ArcGIS KMLLayer for publicly reachable URLs
      if (isPublic) {
        setNativeKmlUrl(rawUrl);
      } else {
        setNativeKmlUrl(null);
      }

      try {
        // Attempt direct fetch first (works for same-origin or CORS-enabled hosts),
        // then fall back to our safe server-side proxy for structured FeatureLayer interaction
        let res: Response | null = null;
        try {
          const direct = await fetch(rawUrl);
          if (direct.ok) res = direct;
        } catch {
          // CORS-restricted remote host — try proxy below
        }

        if (!res && isPublic) {
          res = await fetch(`/api/kmz/proxy?url=${encodeURIComponent(rawUrl)}`);
        }

        if (!res || !res.ok) {
          if (isPublic) {
            // Native ArcGIS KMLLayer will still render on its own even if direct structured indexing fails
            setSite(null);
            setLoadingSite(false);
            setSiteError(
              'Loaded via ArcGIS native KMLLayer only (source server blocked structured feature indexing).'
            );
            return;
          }
          throw new Error('Unable to download the hosted KMZ/KML URL.');
        }

        const buffer = await res.arrayBuffer();
        await loadFromBuffer({
          buffer,
          fileName,
          sourceType: 'url',
          sourceUrl: rawUrl,
        });
        setActiveDrawer('none');
      } catch (err) {
        setSiteError(err instanceof Error ? err.message : 'Unable to load hosted KMZ URL.');
        setLoadingSite(false);
      }
    },
    [loadFromBuffer]
  );

  // Initial boot: restore preferences, check ?kmz= query param or IndexedDB active site, else Tupelo sample
  useEffect(() => {
    let mounted = true;
    async function boot() {
      const prefs = await getMapPreferences();
      if (!mounted) return;
      setBasemap(prefs.basemap);
      setShowSampleData(prefs.showSampleData);
      setLayerVisibility(prefs.layerVisibility || {});

      const queryKmz = searchParams.get('kmz')?.trim();
      if (queryKmz) {
        await handleLoadHostedUrl(queryKmz);
        return;
      }

      if (prefs.activeSiteHash) {
        const cachedModel = await getParsedSiteCache(
          prefs.activeSiteHash,
          KMZ_PARSER_VERSION
        ).catch(() => undefined);
        if (cachedModel && mounted) {
          setCacheHit(true);
          setSite(cachedModel);
          setNativeKmlUrl(
            cachedModel.sourceType === 'url' && isPublicHttpUrl(cachedModel.sourceUrl)
              ? cachedModel.sourceUrl || null
              : null
          );
          await hydrateSiteFieldData(cachedModel);
          setLoadingSite(false);
          return;
        }
        const storedRaw = await getStoredSite(prefs.activeSiteHash).catch(() => undefined);
        if (storedRaw && mounted) {
          await loadFromBuffer({
            buffer: storedRaw.rawBytes,
            fileName: storedRaw.fileName,
            sourceType: storedRaw.sourceType,
            sourceUrl: storedRaw.sourceUrl,
          });
          return;
        }
      }

      await loadDefaultSampleKmz();
    }

    void boot();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Merge sample demo progress & user field entries (user field entries ALWAYS override sample records)
  const effectiveProgressByAsset = useMemo(() => {
    if (!site) return {};
    const sample =
      showSampleData && site.sourceType === 'sample'
        ? buildDemoSampleProgress(site)
        : {};
    return { ...sample, ...storedProgress };
  }, [site, showSampleData, storedProgress]);

  const effectivePhotos = useMemo(() => {
    if (!site) return [];
    const sample =
      showSampleData && site.sourceType === 'sample'
        ? buildDemoSamplePhotos(site)
        : [];
    return [...storedPhotos, ...sample];
  }, [site, showSampleData, storedPhotos]);

  // Persist user progress updates immediately to IndexedDB as source: 'field_entry'
  const handleUpdateProgress = useCallback(
    (
      assetId: string,
      op: OperationType,
      next: Pick<OperationProgress, 'status' | 'percent' | 'note'>
    ) => {
      if (!site) return;
      const now = new Date().toISOString();
      const existing = effectiveProgressByAsset[assetId];
      const baseOp = (): OperationProgress => ({
        status: 'not_started',
        percent: 0,
        updatedAt: '',
        source: 'field_entry',
      });

      const updatedRecord: AssetProgressRecord = {
        key: `${site.contentHash}::${assetId}`,
        siteHash: site.contentHash,
        assetId,
        mowing: existing?.mowing || baseOp(),
        spraying: existing?.spraying || baseOp(),
        wicking: existing?.wicking || baseOp(),
        [op]: {
          status: next.status,
          percent: next.percent,
          note: next.note,
          updatedAt: now,
          source: 'field_entry',
        },
        updatedAt: now,
      };

      setStoredProgress((prev) => ({ ...prev, [assetId]: updatedRecord }));
      void saveAssetProgress(updatedRecord).catch(() => {});
    },
    [site, effectiveProgressByAsset]
  );

  // Live site completion metrics for active activityMode (Mowing / Spraying / Wicking)
  const activitySummary = useMemo(() => {
    if (!site || activityMode === 'all') return null;
    const blocks = site.assets.filter(
      (a) => a.category === 'panel_block' && a.geometryType === 'polygon'
    );
    if (blocks.length === 0) return null;

    let totalAcres = 0;
    let completedAcres = 0;
    let doneCount = 0;
    let activeCount = 0;
    let reworkCount = 0;

    for (const block of blocks) {
      const ac = block.kmlStatedAcres ?? block.measuredAcres ?? 1;
      totalAcres += ac;
      const opRec = effectiveProgressByAsset[block.id]?.[activityMode];
      const pct = opRec?.percent ?? 0;
      const status = opRec?.status ?? 'not_started';
      completedAcres += (ac * pct) / 100;
      if (status === 'completed') doneCount += 1;
      else if (status === 'in_progress') activeCount += 1;
      else if (status === 'needs_rework') reworkCount += 1;
    }

    const overallPct = totalAcres > 0 ? Math.round((completedAcres / totalAcres) * 100) : 0;
    return {
      totalBlocks: blocks.length,
      doneCount,
      activeCount,
      reworkCount,
      totalAcres: Math.round(totalAcres),
      completedAcres: Math.round(completedAcres),
      overallPct,
    };
  }, [site, activityMode, effectiveProgressByAsset]);

  // Search across named KMZ assets + geotagged photos
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !site) return [];

    const matches: Array<{
      id: string;
      kind: 'asset' | 'photo';
      title: string;
      subtitle: string;
      asset?: MapAsset;
      photo?: GeotaggedPhoto;
    }> = [];

    for (const asset of site.assets) {
      const haystack = `${asset.name} ${asset.mapLabel} ${asset.layerGroupLabel} ${asset.folderPath.join(' ')}`.toLowerCase();
      if (haystack.includes(q)) {
        const areaStr =
          asset.kmlStatedAcres !== undefined
            ? ` · ${asset.kmlStatedAcres} ac`
            : asset.measuredAcres !== undefined
            ? ` · ${asset.measuredAcres.toFixed(1)} ac`
            : '';
        matches.push({
          id: asset.id,
          kind: 'asset',
          title: asset.name,
          subtitle: `${asset.layerGroupLabel}${areaStr}`,
          asset,
        });
      }
      if (matches.length >= 16) break;
    }

    for (const photo of effectivePhotos) {
      if (
        photo.caption.toLowerCase().includes(q) ||
        (photo.assetName || '').toLowerCase().includes(q)
      ) {
        matches.push({
          id: photo.id,
          kind: 'photo',
          title: photo.caption,
          subtitle: photo.source === 'demo_sample' ? 'Sample Demo Photo' : 'Field Photo',
          photo,
        });
      }
      if (matches.length >= 20) break;
    }

    return matches;
  }, [searchQuery, site, effectivePhotos]);

  // File upload handler (KMZ/KML replacement)
  const handleUploadFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      await loadFromBuffer({
        buffer,
        fileName: file.name,
        sourceType: 'upload',
      });
      setActiveDrawer('none');
    },
    [loadFromBuffer]
  );

  // Live Device GPS tracking & recenter
  const handleGpsAction = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsErrorMsg('Geolocation is not supported by this browser.');
      return;
    }

    // If GPS is already locked, recenter immediately
    if (gpsPosition && gpsWatchIdRef.current !== null) {
      mapHandleRef.current?.zoomToCoordinates(gpsPosition.lng, gpsPosition.lat, 18);
      return;
    }

    setGpsStatus('acquiring');
    setGpsErrorMsg(null);

    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
    }

    let recenteredOnce = false;
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next: GpsPositionState = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
          heading: pos.coords.heading,
          timestamp: pos.timestamp,
        };
        setGpsPosition(next);
        setGpsStatus('active');
        setGpsErrorMsg(null);
        if (!recenteredOnce) {
          recenteredOnce = true;
          mapHandleRef.current?.zoomToCoordinates(next.lng, next.lat, 17);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsErrorMsg('Location permission denied. Enable GPS in browser settings.');
        } else {
          setGpsStatus('error');
          setGpsErrorMsg('Unable to acquire GPS fix.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  }, [gpsPosition]);

  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  // Distance from device GPS to active site center
  const gpsDistanceFromSiteMiles = useMemo(() => {
    if (!gpsPosition || !site) return null;
    return distanceMiles(gpsPosition.lat, gpsPosition.lng, site.center[1], site.center[0]);
  }, [gpsPosition, site]);

  // Save newly captured geotagged field photo
  const handleSavePhoto = useCallback(
    async (params: {
      dataUrl: string;
      caption: string;
      lat: number;
      lng: number;
      accuracyM?: number;
      coordSource: 'gps' | 'asset' | 'map_center';
      assetId?: string;
      assetName?: string;
    }) => {
      if (!site) return;
      const newPhoto: GeotaggedPhoto = {
        id: `field-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        siteHash: site.contentHash,
        assetId: params.assetId,
        assetName: params.assetName,
        lat: params.lat,
        lng: params.lng,
        accuracyM: params.accuracyM,
        coordSource: params.coordSource,
        caption: params.caption,
        dataUrl: params.dataUrl,
        createdAt: new Date().toISOString(),
        source: 'field_entry',
      };
      setStoredPhotos((prev) => [newPhoto, ...prev]);
      await savePhoto(newPhoto).catch(() => {});
      setActiveDrawer('none');
      setSelectedAsset(null);
      setSelectedPhoto(newPhoto);
      mapHandleRef.current?.zoomToCoordinates(newPhoto.lng, newPhoto.lat, 18);
    },
    [site]
  );

  const handleDeletePhoto = useCallback(async (id: string) => {
    setStoredPhotos((prev) => prev.filter((p) => p.id !== id));
    setSelectedPhoto(null);
    await deletePhoto(id).catch(() => {});
  }, []);

  const persistPrefs = useCallback(
    (patch: {
      basemap?: BasemapId;
      showSampleData?: boolean;
      layerVisibility?: Record<string, boolean>;
    }) => {
      void getMapPreferences()
        .then((curr) =>
          saveMapPreferences({
            ...curr,
            ...patch,
          })
        )
        .catch(() => {});
    },
    []
  );

  const handleToggleLayer = (groupId: string) => {
    setLayerVisibility((prev) => {
      const next = { ...prev, [groupId]: !(prev[groupId] ?? true) };
      persistPrefs({ layerVisibility: next });
      return next;
    });
  };

  const handleChangeBasemap = (next: BasemapId) => {
    setBasemap(next);
    persistPrefs({ basemap: next });
  };

  const handleToggleSampleData = () => {
    setShowSampleData((prev) => {
      const next = !prev;
      persistPrefs({ showSampleData: next });
      return next;
    });
  };

  const handleInstallPwa = async () => {
    const prompt = deferredPromptRef.current;
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice.catch(() => {});
    deferredPromptRef.current = null;
    setCanInstallPwa(false);
  };

  const linkedAssetPhotos = useMemo(() => {
    if (!selectedAsset) return [];
    return effectivePhotos.filter((p) => p.assetId === selectedAsset.id);
  }, [selectedAsset, effectivePhotos]);

  const anyOverlayOpen =
    activeDrawer !== 'none' || selectedAsset !== null || selectedPhoto !== null;

  return (
    <MapViewportShell
      isOffline={isOffline}
      siteLabel={site ? site.siteName : 'UV Field Map'}
    >
      {/* Full-bleed ArcGIS Map Canvas */}
      <ArcGisFieldMap
        site={site}
        nativeKmlUrl={nativeKmlUrl}
        authState={authState}
        basemap={basemap}
        activityMode={activityMode}
        layerVisibility={layerVisibility}
        showLabels={showLabels}
        showPhotos={showPhotos}
        showNativeKml={showNativeKml}
        progressByAsset={effectiveProgressByAsset}
        photos={effectivePhotos}
        selectedAsset={selectedAsset}
        selectedPhoto={selectedPhoto}
        gpsPosition={gpsPosition}
        onSelectAsset={(asset) => {
          setActiveDrawer('none');
          setSelectedAsset(asset);
        }}
        onSelectPhoto={(photo) => {
          setActiveDrawer('none');
          setSelectedPhoto(photo);
        }}
        onImageryStatusChange={setImageryUnavailable}
        onNativeKmlStatusChange={(status, msg) => {
          setNativeKmlStatus(status);
          setNativeKmlMessage(msg);
        }}
        mapHandleRef={mapHandleRef}
      />

      {/* Top Floating Controls: Search + Site Manager + Activity Mode */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 px-3"
        style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }}
      >
        {/* Row 1: Back to UV App + Search + KMZ Manager */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <Link
            href="/"
            aria-label="Back to UtilityVision Demo"
            title="Back to UtilityVision App"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#161618]/90 text-white shadow-lg backdrop-blur-md hover:bg-[#242428] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 text-[#FF6633]" />
          </Link>

          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (searchBlurTimerRef.current) clearTimeout(searchBlurTimerRef.current);
                setSearchFocused(true);
              }}
              onClick={() => {
                if (searchBlurTimerRef.current) clearTimeout(searchBlurTimerRef.current);
                setSearchFocused(true);
              }}
              onBlur={() => {
                searchBlurTimerRef.current = setTimeout(() => setSearchFocused(false), 180);
              }}
              onChange={(e) => {
                if (searchBlurTimerRef.current) clearTimeout(searchBlurTimerRef.current);
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search blocks, inverters, culverts..."
              aria-label="Search site infrastructure"
              className="h-10 w-full rounded-2xl border border-white/10 bg-[#161618]/90 pl-9 pr-8 text-xs font-medium text-white shadow-lg backdrop-blur-md placeholder:text-zinc-400 focus:border-[#FF6633] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Instant Search Results Dropdown */}
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-40 max-h-60 overflow-y-auto rounded-2xl border border-[#3A3A3C] bg-[#18181B]/95 p-1.5 shadow-2xl backdrop-blur-xl no-scrollbar">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-3 text-center text-xs text-zinc-400">
                    No matching features in active KMZ.
                  </div>
                ) : (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchFocused(false);
                        setSearchQuery('');
                        setActiveDrawer('none');
                        if (item.kind === 'asset' && item.asset) {
                          setSelectedPhoto(null);
                          setSelectedAsset(item.asset);
                          mapHandleRef.current?.zoomToAsset(item.asset);
                        } else if (item.kind === 'photo' && item.photo) {
                          setSelectedAsset(null);
                          setSelectedPhoto(item.photo);
                          mapHandleRef.current?.zoomToCoordinates(
                            item.photo.lng,
                            item.photo.lat,
                            18
                          );
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-[#2C2C2E]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {item.title}
                        </div>
                        <div className="truncate text-[10px] text-zinc-400">
                          {item.subtitle}
                        </div>
                      </div>
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF6633]" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedAsset(null);
              setSelectedPhoto(null);
              setActiveDrawer(activeDrawer === 'site' ? 'none' : 'site');
            }}
            aria-label="Project KMZ & Map Settings"
            title="Project KMZ & Settings"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border shadow-lg backdrop-blur-md active:scale-95 ${
              activeDrawer === 'site'
                ? 'border-[#FF6633] bg-[#FF6633] text-white'
                : 'border-white/10 bg-[#161618]/90 text-white hover:bg-[#242428]'
            }`}
          >
            <FolderOpen className="h-4 w-4" />
          </button>
        </div>

        {/* Row 2: Compact Activity Progress Segmented Bar (All / Mow / Spray / Wick) */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/10 bg-[#161618]/88 p-1 shadow-lg backdrop-blur-md">
          {(
            [
              { id: 'all', label: 'Site', icon: LayoutGrid },
              { id: 'mowing', label: 'Mow', icon: Scissors },
              { id: 'spraying', label: 'Spray', icon: Droplets },
              { id: 'wicking', label: 'Wick', icon: Sprout },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = activityMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setActivityMode(mode.id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition-all ${
                  active
                    ? 'bg-[#FF6633] text-white shadow-sm'
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Progress Telemetry Strip when a specific operation mode is selected */}
        {activitySummary && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#161618]/85 px-3 py-1.5 text-[10px] backdrop-blur-md">
            <div className="flex items-center gap-2 font-semibold text-white">
              <span className="font-mono text-[#30D158]">{activitySummary.overallPct}%</span>
              <span className="text-zinc-300">
                {activitySummary.completedAcres}/{activitySummary.totalAcres} ac
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#30D158]" />
                {activitySummary.doneCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#FF9F0A]" />
                {activitySummary.activeCount}
              </span>
              {activitySummary.reworkCount > 0 && (
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#FF453A]" />
                  {activitySummary.reworkCount}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Offline / Unavailable Online Imagery Banner (explicit & honest) */}
        {(isOffline || imageryUnavailable) && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#FF9F0A]/40 bg-[#1C1914]/92 px-3 py-2 text-[11px] text-[#FFD60A] shadow-lg backdrop-blur-md">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span className="leading-snug">
              Online satellite imagery unavailable. Cached KMZ overlays, progress &amp; photos remain active locally.
            </span>
          </div>
        )}

        {/* Non-crashing ArcGIS OAuth Configuration Notice (dismissible pill) */}
        {!isOffline &&
          !authBannerDismissed &&
          (authState.status === 'unconfigured' ||
            authState.status === 'invalid_credentials') && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-[#FF9F0A]/35 bg-[#18181B]/90 px-3 py-1.5 text-[10px] text-amber-200 shadow backdrop-blur-md">
              <button
                type="button"
                onClick={() => setActiveDrawer('site')}
                className="flex items-center gap-1.5 text-left hover:text-white"
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#FF9F0A]" />
                <span>
                  {authState.status === 'unconfigured'
                    ? 'ArcGIS OAuth not set in .env.local — using public imagery fallback'
                    : 'ArcGIS OAuth credentials invalid — tap to check status'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAuthBannerDismissed(true)}
                aria-label="Dismiss auth notice"
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

        {/* GPS error toast if permission denied */}
        {gpsErrorMsg && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-[#FF453A]/35 bg-[#1D1415]/92 px-3 py-1.5 text-[11px] text-[#FF6961] backdrop-blur-md">
            <span>{gpsErrorMsg}</span>
            <button
              type="button"
              onClick={() => setGpsErrorMsg(null)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Floating Map Action Rail (Raptor Maps compact controls) */}
      <div className="pointer-events-auto absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedAsset(null);
            setSelectedPhoto(null);
            setActiveDrawer(activeDrawer === 'layers' ? 'none' : 'layers');
          }}
          aria-label="Layers and basemap"
          title="Layers & Basemap"
          className={`flex h-10 w-10 items-center justify-center rounded-2xl border shadow-lg backdrop-blur-md transition-all active:scale-95 ${
            activeDrawer === 'layers'
              ? 'border-[#FF6633] bg-[#FF6633] text-white'
              : 'border-white/10 bg-[#161618]/90 text-white hover:bg-[#242428]'
          }`}
        >
          <Layers className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => mapHandleRef.current?.zoomToSite()}
          aria-label="Full site overview"
          title="Full-Site Overview"
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-[#161618]/90 text-white shadow-lg backdrop-blur-md transition-all hover:bg-[#242428] active:scale-95"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleGpsAction}
          aria-label="Live GPS position and recenter"
          title="Live GPS / Recenter"
          className={`flex h-10 w-10 items-center justify-center rounded-2xl border shadow-lg backdrop-blur-md transition-all active:scale-95 ${
            gpsStatus === 'active'
              ? 'border-[#0A84FF]/60 bg-[#0A84FF]/25 text-[#64D2FF]'
              : gpsStatus === 'acquiring'
              ? 'border-[#0A84FF]/50 bg-[#161618]/90 text-[#0A84FF] animate-pulse'
              : 'border-white/10 bg-[#161618]/90 text-white hover:bg-[#242428]'
          }`}
        >
          <LocateFixed className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedPhoto(null);
            setActiveDrawer('capture_photo');
          }}
          aria-label="Add geotagged photo"
          title="Add Geotagged Photo"
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FF6633]/60 bg-[#FF6633] text-white shadow-lg transition-all hover:bg-[#E05526] active:scale-95"
        >
          <Camera className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom Compact Site / GPS Telemetry Pill (hidden when a bottom sheet is open) */}
      {!anyOverlayOpen && (
        <div
          className="pointer-events-none absolute inset-x-3 bottom-0 z-20 flex items-end justify-between gap-2"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => setActiveDrawer('site')}
            className="pointer-events-auto flex max-w-[65%] items-center gap-2 rounded-2xl border border-white/10 bg-[#161618]/90 px-3 py-2 text-left shadow-lg backdrop-blur-md hover:bg-[#222226]"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF6633]" />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-bold text-white">
                {loadingSite ? 'Loading site…' : site?.siteName || 'No KMZ Loaded'}
              </div>
              {site && (
                <div className="truncate text-[10px] text-zinc-400">
                  {site.totalStatedAcres > 0
                    ? `${site.totalStatedAcres} ac`
                    : `${site.assets.length} features`}
                  {effectivePhotos.length > 0 ? ` · ${effectivePhotos.length} photos` : ''}
                </div>
              )}
            </div>
          </button>

          {gpsPosition && (
            <button
              type="button"
              onClick={() =>
                gpsDistanceFromSiteMiles && gpsDistanceFromSiteMiles > 2
                  ? mapHandleRef.current?.zoomToSite()
                  : mapHandleRef.current?.zoomToCoordinates(
                      gpsPosition.lng,
                      gpsPosition.lat,
                      18
                    )
              }
              className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-[#0A84FF]/40 bg-[#161618]/90 px-2.5 py-2 text-[10px] font-mono font-semibold text-[#64D2FF] shadow-lg backdrop-blur-md"
            >
              <span className="h-2 w-2 rounded-full bg-[#0A84FF]" />
              <span>
                ±{Math.round(gpsPosition.accuracyM)}m
                {gpsDistanceFromSiteMiles && gpsDistanceFromSiteMiles > 2
                  ? ` · ${Math.round(gpsDistanceFromSiteMiles)}mi`
                  : ''}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Contextual Bottom Sheets */}
      {selectedAsset && activeDrawer === 'none' && (
        <AssetDetailSheet
          asset={selectedAsset}
          progress={effectiveProgressByAsset[selectedAsset.id]}
          linkedPhotos={linkedAssetPhotos}
          onClose={() => setSelectedAsset(null)}
          onZoomToAsset={(asset) => mapHandleRef.current?.zoomToAsset(asset)}
          onAddPhotoForAsset={() => setActiveDrawer('capture_photo')}
          onSelectPhoto={(photo) => {
            setSelectedAsset(null);
            setSelectedPhoto(photo);
            mapHandleRef.current?.zoomToCoordinates(photo.lng, photo.lat, 18);
          }}
          onUpdateProgress={handleUpdateProgress}
        />
      )}

      {selectedPhoto && activeDrawer === 'none' && (
        <PhotoPreviewSheet
          photo={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
          onZoomToPhoto={(photo) =>
            mapHandleRef.current?.zoomToCoordinates(photo.lng, photo.lat, 18)
          }
          onDeletePhoto={handleDeletePhoto}
        />
      )}

      {activeDrawer === 'capture_photo' && site && (
        <PhotoCaptureSheet
          selectedAsset={selectedAsset}
          gpsPosition={gpsPosition}
          mapCenter={mapHandleRef.current?.getCenter() ?? null}
          siteCenter={site.center}
          onCancel={() => setActiveDrawer('none')}
          onSavePhoto={handleSavePhoto}
        />
      )}

      {activeDrawer === 'layers' && (
        <LayersSheet
          site={site}
          basemap={basemap}
          layerVisibility={layerVisibility}
          showLabels={showLabels}
          showPhotos={showPhotos}
          showSampleData={showSampleData}
          hasNativeKml={Boolean(nativeKmlUrl)}
          showNativeKml={showNativeKml}
          photoCount={effectivePhotos.length}
          onChangeBasemap={handleChangeBasemap}
          onToggleLayer={handleToggleLayer}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onTogglePhotos={() => setShowPhotos((v) => !v)}
          onToggleSampleData={handleToggleSampleData}
          onToggleNativeKml={() => setShowNativeKml((v) => !v)}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'site' && (
        <SiteManagerSheet
          site={site}
          authState={authState}
          nativeKmlStatus={nativeKmlStatus}
          nativeKmlMessage={nativeKmlMessage}
          loadingSite={loadingSite}
          siteError={siteError}
          cacheHit={cacheHit}
          canInstallPwa={canInstallPwa}
          isIosBrowser={isIosBrowser}
          onUploadFile={handleUploadFile}
          onLoadHostedUrl={handleLoadHostedUrl}
          onResetToSample={() => {
            setActiveDrawer('none');
            void loadDefaultSampleKmz();
          }}
          onInstallPwa={handleInstallPwa}
          onRetryAuth={() => void initializeArcGisAuth({ forceRefresh: true })}
          onClose={() => setActiveDrawer('none')}
        />
      )}
    </MapViewportShell>
  );
}
