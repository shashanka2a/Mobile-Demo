'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
  AssetProgressRecord,
  BasemapId,
  GeotaggedPhoto,
  MapAsset,
  OperationType,
  ParsedSiteModel,
  ProgressStatus,
} from '@/lib/map/types';
import type { ClientArcGisAuthState } from '@/lib/arcgis/clientAuth';

export type ActivityFilterMode = 'all' | OperationType;

export interface GpsPositionState {
  lat: number;
  lng: number;
  accuracyM: number;
  heading?: number | null;
  timestamp: number;
}

export interface ArcGisMapImperativeHandle {
  zoomToSite: () => void;
  zoomToAsset: (asset: MapAsset) => void;
  zoomToCoordinates: (lng: number, lat: number, zoom?: number) => void;
  getCenter: () => [number, number] | null;
}

interface ArcGisFieldMapProps {
  site: ParsedSiteModel | null;
  nativeKmlUrl?: string | null;
  authState: ClientArcGisAuthState;
  basemap: BasemapId;
  activityMode: ActivityFilterMode;
  layerVisibility: Record<string, boolean>;
  showLabels: boolean;
  showPhotos: boolean;
  showNativeKml: boolean;
  progressByAsset: Record<string, AssetProgressRecord>;
  photos: GeotaggedPhoto[];
  selectedAsset: MapAsset | null;
  selectedPhoto: GeotaggedPhoto | null;
  gpsPosition: GpsPositionState | null;
  onSelectAsset: (asset: MapAsset | null) => void;
  onSelectPhoto: (photo: GeotaggedPhoto | null) => void;
  onImageryStatusChange: (unavailable: boolean) => void;
  onNativeKmlStatusChange?: (status: 'idle' | 'loading' | 'loaded' | 'error', message?: string) => void;
  mapHandleRef: React.MutableRefObject<ArcGisMapImperativeHandle | null>;
}

const PROGRESS_COLORS: Record<ProgressStatus, { fill: string; stroke: string }> = {
  completed: { fill: 'rgba(48, 209, 88, 0.36)', stroke: '#30D158' },
  in_progress: { fill: 'rgba(255, 159, 10, 0.36)', stroke: '#FF9F0A' },
  needs_rework: { fill: 'rgba(255, 69, 58, 0.38)', stroke: '#FF453A' },
  not_started: { fill: 'rgba(148, 163, 184, 0.16)', stroke: 'rgba(226, 232, 240, 0.72)' },
};

const CATEGORY_DEFAULT_COLORS: Record<string, { fill: string; stroke: string }> = {
  panel_block: { fill: 'rgba(255, 102, 51, 0.22)', stroke: '#FF6633' },
  inverter: { fill: 'rgba(255, 214, 10, 0.35)', stroke: '#FFD60A' },
  water: { fill: 'rgba(10, 132, 255, 0.30)', stroke: '#38BDF8' },
  culvert: { fill: 'rgba(100, 210, 255, 0.90)', stroke: '#0EA5E9' },
  road: { fill: 'rgba(255, 159, 10, 0.20)', stroke: '#F59E0B' },
  fence: { fill: 'rgba(255, 55, 95, 0.15)', stroke: '#FB7185' },
  trench: { fill: 'rgba(191, 90, 242, 0.20)', stroke: '#C084FC' },
  exclusion: { fill: 'rgba(48, 209, 88, 0.25)', stroke: '#4ADE80' },
  structure: { fill: 'rgba(255, 159, 10, 0.30)', stroke: '#FF9F0A' },
  other: { fill: 'rgba(152, 152, 157, 0.25)', stroke: '#CBD5E1' },
};

function makePhotoPinSvg(isSample: boolean, selected: boolean): string {
  const fill = isSample ? '#38BDF8' : '#FF6633';
  const ring = selected ? '#FFFFFF' : '#121214';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="44" viewBox="0 0 36 44">
    <path d="M18 42 C18 42 4 27 4 16 C4 8.3 10.3 2 18 2 C25.7 2 32 8.3 32 16 C32 27 18 42 18 42 Z" fill="${fill}" stroke="${ring}" stroke-width="2.5"/>
    <circle cx="18" cy="16" r="6" fill="#121214"/>
    <circle cx="18" cy="16" r="3" fill="#FFFFFF"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function isPublicHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function ArcGisFieldMap({
  site,
  nativeKmlUrl,
  authState,
  basemap,
  activityMode,
  layerVisibility,
  showLabels,
  showPhotos,
  showNativeKml,
  progressByAsset,
  photos,
  selectedAsset,
  selectedPhoto,
  gpsPosition,
  onSelectAsset,
  onSelectPhoto,
  onImageryStatusChange,
  onNativeKmlStatusChange,
  mapHandleRef,
}: ArcGisFieldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<any>(null);
  const mapRef = useRef<any>(null);
  const sdkRef = useRef<any>(null);
  const siteLayersRef = useRef<Map<string, any>>(new Map());
  const nativeKmlLayerRef = useRef<any>(null);
  const highlightLayerRef = useRef<any>(null);
  const photoLayerRef = useRef<any>(null);
  const gpsLayerRef = useRef<any>(null);
  const assetIndexRef = useRef<Map<string, MapAsset>>(new Map());
  const photoIndexRef = useRef<Map<string, GeotaggedPhoto>>(new Map());
  const onSelectAssetRef = useRef(onSelectAsset);
  const onSelectPhotoRef = useRef(onSelectPhoto);
  const [mapReady, setMapReady] = useState(false);
  const [mapInitError, setMapInitError] = useState<string | null>(null);
  const authReady = authState.status !== 'initializing';
  const authStateRef = useRef(authState);
  authStateRef.current = authState;
  const lastBasemapKeyRef = useRef<string | null>(null);

  onSelectAssetRef.current = onSelectAsset;
  onSelectPhotoRef.current = onSelectPhoto;

  // Keep latest lookup maps synced for click hit-tests
  useEffect(() => {
    const map = new Map<string, MapAsset>();
    if (site) {
      for (const a of site.assets) {
        map.set(a.id, a);
      }
    }
    assetIndexRef.current = map;
  }, [site]);

  useEffect(() => {
    const map = new Map<string, GeotaggedPhoto>();
    for (const p of photos) {
      map.set(p.id, p);
    }
    photoIndexRef.current = map;
  }, [photos]);

  // Build Esri World Imagery / Reference / Dark Gray TileLayer basemap (works reliably
  // with or without ArcGIS Basemap Styles v2 privileges).
  const buildTileBasemap = (sdk: any, basemapId: BasemapId) => {
    const { Basemap, TileLayer } = sdk;

    if (basemapId === 'dark') {
      return new Basemap({
        baseLayers: [
          new TileLayer({
            url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer',
          }),
        ],
        referenceLayers: [
          new TileLayer({
            url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer',
          }),
        ],
      });
    }

    const imagery = new TileLayer({
      url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer',
    });

    if (basemapId === 'hybrid') {
      return new Basemap({
        baseLayers: [imagery],
        referenceLayers: [
          new TileLayer({
            url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer',
          }),
        ],
      });
    }

    return new Basemap({
      baseLayers: [imagery],
    });
  };

  // Prefer authenticated ArcGIS Basemap Styles v2 when OAuth is active; if the OAuth app
  // lacks Basemap Styles v2 scope (401/403), automatically fall back to World_Imagery TileLayer.
  const applyBasemapWithFallback = (
    map: any,
    sdk: any,
    basemapId: BasemapId,
    auth: ClientArcGisAuthState,
    isCancelled: () => boolean
  ) => {
    const { Basemap } = sdk;

    if (auth.authenticated && auth.token) {
      const styleId =
        basemapId === 'satellite'
          ? 'arcgis/imagery'
          : basemapId === 'hybrid'
          ? 'arcgis/imagery/standard'
          : 'arcgis/streets-night';
      const styledBasemap = new Basemap({
        style: {
          id: styleId,
          apiKey: auth.token,
        },
      });
      map.basemap = styledBasemap;

      styledBasemap
        .load()
        .then(() => {
          if (!isCancelled()) onImageryStatusChange(false);
        })
        .catch(() => {
          if (isCancelled()) return;
          const fallback = buildTileBasemap(sdk, basemapId);
          map.basemap = fallback;
          fallback
            .load()
            .then(() => {
              if (!isCancelled()) onImageryStatusChange(false);
            })
            .catch(() => {
              if (!isCancelled()) onImageryStatusChange(true);
            });
        });
      return;
    }

    const tileBasemap = buildTileBasemap(sdk, basemapId);
    map.basemap = tileBasemap;
    tileBasemap
      .load()
      .then(() => {
        if (!isCancelled()) onImageryStatusChange(false);
      })
      .catch(() => {
        if (!isCancelled()) onImageryStatusChange(true);
      });
  };

  // Initialize ArcGIS Map & MapView once auth status settles from 'initializing'
  useEffect(() => {
    if (!authReady) return;
    if (viewRef.current || !containerRef.current) return;

    let cancelled = false;

    async function init() {
      try {
        const [
          { default: ArcGisMap },
          { default: MapView },
          { default: Basemap },
          { default: TileLayer },
          { default: _VectorTileLayer },
          { default: FeatureLayer },
          { default: GraphicsLayer },
          { default: KMLLayer },
          { default: Graphic },
          { default: Point },
          { default: Polyline },
          { default: Polygon },
          { default: Extent },
          { default: Circle },
          { default: SimpleFillSymbol },
          { default: SimpleLineSymbol },
          { default: SimpleMarkerSymbol },
          { default: PictureMarkerSymbol },
          { default: SimpleRenderer },
          { default: UniqueValueRenderer },
          { default: LabelClass },
        ] = await Promise.all([
          import('@arcgis/core/Map'),
          import('@arcgis/core/views/MapView'),
          import('@arcgis/core/Basemap'),
          import('@arcgis/core/layers/TileLayer'),
          import('@arcgis/core/layers/VectorTileLayer'),
          import('@arcgis/core/layers/FeatureLayer'),
          import('@arcgis/core/layers/GraphicsLayer'),
          import('@arcgis/core/layers/KMLLayer'),
          import('@arcgis/core/Graphic'),
          import('@arcgis/core/geometry/Point'),
          import('@arcgis/core/geometry/Polyline'),
          import('@arcgis/core/geometry/Polygon'),
          import('@arcgis/core/geometry/Extent'),
          import('@arcgis/core/geometry/Circle'),
          import('@arcgis/core/symbols/SimpleFillSymbol'),
          import('@arcgis/core/symbols/SimpleLineSymbol'),
          import('@arcgis/core/symbols/SimpleMarkerSymbol'),
          import('@arcgis/core/symbols/PictureMarkerSymbol'),
          import('@arcgis/core/renderers/SimpleRenderer'),
          import('@arcgis/core/renderers/UniqueValueRenderer'),
          import('@arcgis/core/layers/support/LabelClass'),
        ]);

        if (cancelled || !containerRef.current) return;

        const sdk = {
          ArcGisMap,
          MapView,
          Basemap,
          TileLayer,
          FeatureLayer,
          GraphicsLayer,
          KMLLayer,
          Graphic,
          Point,
          Polyline,
          Polygon,
          Extent,
          Circle,
          SimpleFillSymbol,
          SimpleLineSymbol,
          SimpleMarkerSymbol,
          PictureMarkerSymbol,
          SimpleRenderer,
          UniqueValueRenderer,
          LabelClass,
        };
        sdkRef.current = sdk;

        const map = new ArcGisMap();
        lastBasemapKeyRef.current = `${basemap}::${authStateRef.current.authenticated}::${authStateRef.current.token ?? ''}`;
        applyBasemapWithFallback(
          map,
          sdk,
          basemap,
          authStateRef.current,
          () => cancelled
        );

        const highlightLayer = new GraphicsLayer({ id: 'uv-selection-highlight' });
        const photoLayer = new GraphicsLayer({ id: 'uv-photo-markers' });
        const gpsLayer = new GraphicsLayer({ id: 'uv-gps-layer' });

        map.addMany([highlightLayer, photoLayer, gpsLayer]);
        mapRef.current = map;
        highlightLayerRef.current = highlightLayer;
        photoLayerRef.current = photoLayer;
        gpsLayerRef.current = gpsLayer;

        const initialExtent = site
          ? new Extent({
              xmin: site.bounds.xmin,
              ymin: site.bounds.ymin,
              xmax: site.bounds.xmax,
              ymax: site.bounds.ymax,
              spatialReference: { wkid: 4326 },
            }).expand(1.18)
          : undefined;

        const view = new MapView({
          container: containerRef.current,
          map,
          ...(initialExtent
            ? { extent: initialExtent }
            : { center: [-81.521, 29.603], zoom: 15 }),
          ui: {
            components: [],
          },
          constraints: {
            rotationEnabled: true,
            snapToZoom: false,
            minZoom: 3,
            maxZoom: 21,
          },
          popupEnabled: false,
        });

        viewRef.current = view;

        view.on('click', async (event: any) => {
          try {
            const response = await view.hitTest(event);
            const hits = response.results.filter(
              (r: any) => r.type === 'graphic'
            ) as any[];

            // 1. Prioritize photo markers
            const photoHit = hits.find(
              (r: any) =>
                r.graphic?.layer?.id === 'uv-photo-markers' &&
                r.graphic?.attributes?.photoId
            );
            if (photoHit) {
              const photo = photoIndexRef.current.get(photoHit.graphic.attributes.photoId);
              if (photo) {
                onSelectAssetRef.current(null);
                onSelectPhotoRef.current(photo);
                return;
              }
            }

            // 2. Prioritize point assets -> polyline assets -> polygon assets
            const priority = ['point', 'polyline', 'polygon'];
            for (const geomType of priority) {
              const match = hits.find(
                (r: any) =>
                  r.graphic?.attributes?.assetId &&
                  r.graphic?.geometry?.type === geomType
              );
              if (match) {
                const asset = assetIndexRef.current.get(match.graphic.attributes.assetId);
                if (asset) {
                  onSelectPhotoRef.current(null);
                  onSelectAssetRef.current(asset);
                  return;
                }
              }
            }

            // 3. Tapped empty space -> clear selection
            onSelectAssetRef.current(null);
            onSelectPhotoRef.current(null);
          } catch {
            // Ignore transient hitTest cancellations
          }
        });

        await view.when();
        if (!cancelled) {
          setMapInitError(null);
          setMapReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error ? err.message : 'ArcGIS MapView failed to initialize.';
          console.error('[UV Map] MapView init error:', err);
          setMapInitError(msg);
          setMapReady(true);
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
      }
      mapRef.current = null;
      siteLayersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  // Update basemap only when basemap toggle or auth token actually changes
  useEffect(() => {
    if (!mapReady || !mapRef.current || !sdkRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onImageryStatusChange(true);
      return;
    }
    const nextKey = `${basemap}::${authState.authenticated}::${authState.token ?? ''}`;
    if (lastBasemapKeyRef.current === nextKey) return;
    lastBasemapKeyRef.current = nextKey;

    let cancelled = false;
    applyBasemapWithFallback(
      mapRef.current,
      sdkRef.current,
      basemap,
      authState,
      () => cancelled
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, basemap, authState.authenticated, authState.token, onImageryStatusChange]);

  // Manage Native ArcGIS KMLLayer for publicly accessible hosted KMZ/KML URLs
  useEffect(() => {
    if (!mapReady || !mapRef.current || !sdkRef.current) return;
    const map = mapRef.current;
    const { KMLLayer } = sdkRef.current;

    if (nativeKmlLayerRef.current) {
      map.remove(nativeKmlLayerRef.current);
      nativeKmlLayerRef.current = null;
    }

    if (!nativeKmlUrl || !isPublicHttpUrl(nativeKmlUrl)) {
      onNativeKmlStatusChange?.('idle');
      return;
    }

    onNativeKmlStatusChange?.('loading');
    const kmlLayer = new KMLLayer({
      id: 'uv-native-kml-layer',
      url: nativeKmlUrl,
      visible: showNativeKml,
    });
    map.add(kmlLayer, 0);
    nativeKmlLayerRef.current = kmlLayer;

    kmlLayer
      .when(() => {
        onNativeKmlStatusChange?.('loaded');
        // If structured features aren't loaded, auto-zoom to native KMLLayer extent
        if (!site && kmlLayer.fullExtent && viewRef.current) {
          viewRef.current.goTo(kmlLayer.fullExtent.expand(1.18), { duration: 700 }).catch(() => {});
        }
      })
      .catch((err: any) => {
        onNativeKmlStatusChange?.(
          'error',
          err?.message || 'ArcGIS KMLLayer could not load this URL directly.'
        );
      });
  }, [mapReady, nativeKmlUrl]);

  // Toggle Native KML Layer visibility
  useEffect(() => {
    if (nativeKmlLayerRef.current) {
      nativeKmlLayerRef.current.visible = showNativeKml;
    }
  }, [showNativeKml]);

  // Build / rebuild structured FeatureLayers when active site changes
  useEffect(() => {
    if (!mapReady || !mapRef.current || !sdkRef.current || !viewRef.current) return;
    const map = mapRef.current;
    const view = viewRef.current;
    const sdk = sdkRef.current;

    // Remove previous site FeatureLayers
    siteLayersRef.current.forEach((layer) => {
      map.remove(layer);
    });
    siteLayersRef.current.clear();

    if (!site) return;

    const {
      FeatureLayer,
      Graphic,
      Point,
      Polyline,
      Polygon,
      Extent,
      SimpleFillSymbol,
      SimpleLineSymbol,
      SimpleMarkerSymbol,
      SimpleRenderer,
      LabelClass,
    } = sdk;

    // Group assets by (layerGroupId + geometryType) because ArcGIS FeatureLayer holds a single geometryType
    const buckets = new Map<
      string,
      { groupId: string; category: string; geomType: 'polygon' | 'polyline' | 'point'; assets: MapAsset[] }
    >();

    for (const asset of site.assets) {
      const bucketKey = `${asset.layerGroupId}::${asset.geometryType}`;
      let bucket = buckets.get(bucketKey);
      if (!bucket) {
        bucket = {
          groupId: asset.layerGroupId,
          category: asset.category,
          geomType: asset.geometryType,
          assets: [],
        };
        buckets.set(bucketKey, bucket);
      }
      bucket.assets.push(asset);
    }

    // Order layers so polygons render below polylines, and points render on top
    const geomZOrder: Record<string, number> = { polygon: 0, polyline: 1, point: 2 };
    const sortedBuckets = Array.from(buckets.entries()).sort((a, b) => {
      const diff = geomZOrder[a[1].geomType] - geomZOrder[b[1].geomType];
      if (diff !== 0) return diff;
      // Panel blocks above water polygons
      if (a[1].groupId === 'panel_blocks') return 1;
      if (b[1].groupId === 'panel_blocks') return -1;
      return 0;
    });

    const insertBaseIndex = nativeKmlLayerRef.current ? 1 : 0;
    let offset = 0;

    for (const [bucketKey, bucket] of sortedBuckets) {
      const graphics = bucket.assets.map((asset, idx) => {
        let geometry: any;
        if (asset.geometryType === 'point') {
          const [lng, lat] = asset.coordinates as [number, number];
          geometry = new Point({
            longitude: lng,
            latitude: lat,
            spatialReference: { wkid: 4326 },
          });
        } else if (asset.geometryType === 'polyline') {
          geometry = new Polyline({
            paths: asset.coordinates as Array<Array<[number, number]>>,
            spatialReference: { wkid: 4326 },
          });
        } else {
          geometry = new Polygon({
            rings: asset.coordinates as Array<Array<[number, number]>>,
            spatialReference: { wkid: 4326 },
          });
        }

        return new Graphic({
          geometry,
          attributes: {
            ObjectID: idx + 1,
            assetId: asset.id,
            name: asset.name,
            mapLabel: asset.mapLabel,
            category: asset.category,
            status: 'not_started',
            strokeColor: asset.styleStrokeColor || '',
          },
        });
      });

      const defaultPalette =
        CATEGORY_DEFAULT_COLORS[bucket.category] || CATEGORY_DEFAULT_COLORS.other;

      // Determine renderer
      let renderer: any;
      if (bucket.geomType === 'polygon') {
        renderer = new SimpleRenderer({
          symbol: new SimpleFillSymbol({
            color: defaultPalette.fill,
            outline: new SimpleLineSymbol({
              color: defaultPalette.stroke,
              width: bucket.category === 'panel_block' ? 2 : 1.5,
            }),
          }),
        });
      } else if (bucket.geomType === 'polyline') {
        // Respect distinct feeder/KML line colors when present
        const uniqueColors = Array.from(
          new Set(bucket.assets.map((a) => a.styleStrokeColor).filter(Boolean))
        ) as string[];
        const lineWidth =
          bucket.category === 'exclusion'
            ? 3.2
            : bucket.category === 'fence'
            ? 2.2
            : bucket.category === 'trench'
            ? 2.2
            : bucket.category === 'road'
            ? 1.7
            : 2.0;

        if (uniqueColors.length > 1) {
          renderer = new sdk.UniqueValueRenderer({
            field: 'strokeColor',
            defaultSymbol: new SimpleLineSymbol({
              color: defaultPalette.stroke,
              width: lineWidth,
            }),
            uniqueValueInfos: uniqueColors.map((col) => ({
              value: col,
              symbol: new SimpleLineSymbol({
                color: col,
                width: lineWidth,
                style: bucket.category === 'fence' ? 'short-dash' : 'solid',
              }),
            })),
          });
        } else {
          renderer = new SimpleRenderer({
            symbol: new SimpleLineSymbol({
              color: uniqueColors[0] || defaultPalette.stroke,
              width: lineWidth,
              style: bucket.category === 'fence' ? 'short-dash' : 'solid',
            }),
          });
        }
      } else {
        const isInverter = bucket.category === 'inverter';
        renderer = new SimpleRenderer({
          symbol: new SimpleMarkerSymbol({
            style: isInverter ? 'square' : 'circle',
            size: isInverter ? 8.5 : 7,
            color: defaultPalette.stroke,
            outline: {
              color: '#121214',
              width: 1.5,
            },
          }),
        });
      }

      // Crisp scale-aware labeling strictly from real KMZ labels
      const hasAnyLabels = bucket.assets.some((a) => Boolean(a.mapLabel));
      const labelingInfo = hasAnyLabels
        ? [
            new LabelClass({
              labelExpressionInfo: { expression: '$feature.mapLabel' },
              symbol: {
                type: 'text',
                color:
                  bucket.category === 'inverter'
                    ? '#FFE066'
                    : bucket.category === 'culvert'
                    ? '#BAE6FD'
                    : '#FFFFFF',
                haloColor: '#09090B',
                haloSize: 1.8,
                font: {
                  family: 'sans-serif',
                  size: bucket.category === 'panel_block' ? 10 : 9,
                  weight: 'bold',
                },
              } as any,
              labelPlacement:
                bucket.geomType === 'point' ? 'above-center' : 'always-horizontal',
              deconflictionStrategy: 'static',
              minScale:
                bucket.category === 'panel_block'
                  ? 45000
                  : bucket.category === 'inverter'
                  ? 14000
                  : 7500,
            }),
          ]
        : [];

      const layer = new FeatureLayer({
        id: `uv-site-${bucketKey}`,
        source: graphics,
        objectIdField: 'ObjectID',
        geometryType: bucket.geomType,
        spatialReference: { wkid: 4326 },
        fields: [
          { name: 'ObjectID', alias: 'ObjectID', type: 'oid' },
          { name: 'assetId', alias: 'Asset ID', type: 'string' },
          { name: 'name', alias: 'Name', type: 'string' },
          { name: 'mapLabel', alias: 'Label', type: 'string' },
          { name: 'category', alias: 'Category', type: 'string' },
          { name: 'status', alias: 'Status', type: 'string' },
          { name: 'strokeColor', alias: 'Stroke Color', type: 'string' },
        ],
        renderer,
        labelingInfo,
        labelsVisible: showLabels && hasAnyLabels,
        visible: layerVisibility[bucket.groupId] ?? true,
        popupEnabled: false,
      });

      map.add(layer, insertBaseIndex + offset);
      siteLayersRef.current.set(bucketKey, layer);
      offset += 1;
    }

    // Automatically fit map viewport to imported site boundaries
    const extent = new Extent({
      xmin: site.bounds.xmin,
      ymin: site.bounds.ymin,
      xmax: site.bounds.xmax,
      ymax: site.bounds.ymax,
      spatialReference: { wkid: 4326 },
    });
    view.goTo(extent.expand(1.18), { duration: 750 }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, site]);

  // Sync layer visibility & label toggles without rebuilding layers
  useEffect(() => {
    if (!mapReady) return;
    siteLayersRef.current.forEach((layer, bucketKey) => {
      const groupId = bucketKey.split('::')[0];
      layer.visible = layerVisibility[groupId] ?? true;
      layer.labelsVisible = showLabels && (layer.labelingInfo?.length ?? 0) > 0;
    });
  }, [mapReady, layerVisibility, showLabels]);

  // Dynamic progress choropleth coloring on Panel Blocks when activityMode or progress updates
  useEffect(() => {
    if (!mapReady || !sdkRef.current || !site) return;
    const panelLayer = siteLayersRef.current.get('panel_blocks::polygon');
    if (!panelLayer) return;

    const { SimpleFillSymbol, SimpleLineSymbol, SimpleRenderer, UniqueValueRenderer } =
      sdkRef.current;

    if (activityMode === 'all') {
      panelLayer.renderer = new SimpleRenderer({
        symbol: new SimpleFillSymbol({
          color: CATEGORY_DEFAULT_COLORS.panel_block.fill,
          outline: new SimpleLineSymbol({
            color: CATEGORY_DEFAULT_COLORS.panel_block.stroke,
            width: 2,
          }),
        }),
      });
      return;
    }

    // Build status-based UniqueValueRenderer keyed directly on assetId so updates are instant & crisp
    const panelAssets = site.assets.filter(
      (a) => a.layerGroupId === 'panel_blocks' && a.geometryType === 'polygon'
    );

    const uniqueValueInfos = panelAssets.map((asset) => {
      const rec = progressByAsset[asset.id];
      const status: ProgressStatus = rec?.[activityMode]?.status || 'not_started';
      const colors = PROGRESS_COLORS[status];
      return {
        value: asset.id,
        symbol: new SimpleFillSymbol({
          color: colors.fill,
          outline: new SimpleLineSymbol({
            color: colors.stroke,
            width: status === 'not_started' ? 1.5 : 2.3,
          }),
        }),
      };
    });

    panelLayer.renderer = new UniqueValueRenderer({
      field: 'assetId',
      defaultSymbol: new SimpleFillSymbol({
        color: PROGRESS_COLORS.not_started.fill,
        outline: new SimpleLineSymbol({
          color: PROGRESS_COLORS.not_started.stroke,
          width: 1.5,
        }),
      }),
      uniqueValueInfos,
    });
  }, [mapReady, site, activityMode, progressByAsset]);

  // Highlight currently selected asset on top of overlays
  useEffect(() => {
    if (!mapReady || !highlightLayerRef.current || !sdkRef.current) return;
    const layer = highlightLayerRef.current;
    const { Graphic, Point, Polyline, Polygon, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol } =
      sdkRef.current;

    layer.removeAll();
    if (!selectedAsset) return;

    if (selectedAsset.geometryType === 'polygon') {
      layer.add(
        new Graphic({
          geometry: new Polygon({
            rings: selectedAsset.coordinates,
            spatialReference: { wkid: 4326 },
          }),
          symbol: new SimpleFillSymbol({
            color: 'rgba(255, 102, 51, 0.34)',
            outline: new SimpleLineSymbol({
              color: '#FFFFFF',
              width: 3,
            }),
          }),
        })
      );
    } else if (selectedAsset.geometryType === 'polyline') {
      layer.add(
        new Graphic({
          geometry: new Polyline({
            paths: selectedAsset.coordinates,
            spatialReference: { wkid: 4326 },
          }),
          symbol: new SimpleLineSymbol({
            color: '#FFFFFF',
            width: 5,
          }),
        })
      );
      layer.add(
        new Graphic({
          geometry: new Polyline({
            paths: selectedAsset.coordinates,
            spatialReference: { wkid: 4326 },
          }),
          symbol: new SimpleLineSymbol({
            color: '#FF6633',
            width: 2.5,
          }),
        })
      );
    } else {
      const [lng, lat] = selectedAsset.coordinates as [number, number];
      layer.add(
        new Graphic({
          geometry: new Point({
            longitude: lng,
            latitude: lat,
            spatialReference: { wkid: 4326 },
          }),
          symbol: new SimpleMarkerSymbol({
            style: 'circle',
            size: 20,
            color: 'rgba(255, 102, 51, 0.35)',
            outline: {
              color: '#FFFFFF',
              width: 2.5,
            },
          }),
        })
      );
    }
  }, [mapReady, selectedAsset]);

  // Render Geotagged Photo Markers
  useEffect(() => {
    if (!mapReady || !photoLayerRef.current || !sdkRef.current) return;
    const layer = photoLayerRef.current;
    const { Graphic, Point, PictureMarkerSymbol } = sdkRef.current;

    layer.visible = showPhotos;
    layer.removeAll();

    for (const photo of photos) {
      const isSelected = selectedPhoto?.id === photo.id;
      const isSample = photo.source === 'demo_sample';
      layer.add(
        new Graphic({
          geometry: new Point({
            longitude: photo.lng,
            latitude: photo.lat,
            spatialReference: { wkid: 4326 },
          }),
          attributes: { photoId: photo.id },
          symbol: new PictureMarkerSymbol({
            url: makePhotoPinSvg(isSample, isSelected),
            width: isSelected ? 34 : 28,
            height: isSelected ? 42 : 34,
            yoffset: isSelected ? 19 : 15,
          }),
        })
      );
    }
  }, [mapReady, photos, showPhotos, selectedPhoto]);

  // Render Live Device GPS position & accuracy radius circle
  useEffect(() => {
    if (!mapReady || !gpsLayerRef.current || !sdkRef.current) return;
    const layer = gpsLayerRef.current;
    const { Graphic, Point, Circle, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol } =
      sdkRef.current;

    layer.removeAll();
    if (!gpsPosition) return;

    const pt = new Point({
      longitude: gpsPosition.lng,
      latitude: gpsPosition.lat,
      spatialReference: { wkid: 4326 },
    });

    if (gpsPosition.accuracyM > 1 && gpsPosition.accuracyM < 5000) {
      const accuracyRing = new Circle({
        center: pt,
        radius: gpsPosition.accuracyM,
        radiusUnit: 'meters',
        geodesic: true,
      });
      layer.add(
        new Graphic({
          geometry: accuracyRing,
          symbol: new SimpleFillSymbol({
            color: 'rgba(10, 132, 255, 0.16)',
            outline: new SimpleLineSymbol({
              color: 'rgba(10, 132, 255, 0.55)',
              width: 1.5,
            }),
          }),
        })
      );
    }

    layer.add(
      new Graphic({
        geometry: pt,
        symbol: new SimpleMarkerSymbol({
          style: 'circle',
          size: 13,
          color: '#0A84FF',
          outline: {
            color: '#FFFFFF',
            width: 2.5,
          },
        }),
      })
    );
  }, [mapReady, gpsPosition]);

  // Expose imperative camera methods to parent controls
  useEffect(() => {
    mapHandleRef.current = {
      zoomToSite: () => {
        const view = viewRef.current;
        const sdk = sdkRef.current;
        if (!view || !sdk) return;
        if (site) {
          const extent = new sdk.Extent({
            xmin: site.bounds.xmin,
            ymin: site.bounds.ymin,
            xmax: site.bounds.xmax,
            ymax: site.bounds.ymax,
            spatialReference: { wkid: 4326 },
          });
          view.goTo(extent.expand(1.18), { duration: 650 }).catch(() => {});
        } else if (nativeKmlLayerRef.current?.fullExtent) {
          view
            .goTo(nativeKmlLayerRef.current.fullExtent.expand(1.18), { duration: 650 })
            .catch(() => {});
        }
      },
      zoomToAsset: (asset: MapAsset) => {
        const view = viewRef.current;
        const sdk = sdkRef.current;
        if (!view || !sdk) return;
        if (asset.geometryType === 'point') {
          view
            .goTo({ center: asset.centroid, zoom: 19 }, { duration: 550 })
            .catch(() => {});
        } else {
          const extent = new sdk.Extent({
            xmin: asset.bounds.xmin,
            ymin: asset.bounds.ymin,
            xmax: asset.bounds.xmax,
            ymax: asset.bounds.ymax,
            spatialReference: { wkid: 4326 },
          });
          view.goTo(extent.expand(1.45), { duration: 550 }).catch(() => {});
        }
      },
      zoomToCoordinates: (lng: number, lat: number, zoom = 18) => {
        const view = viewRef.current;
        if (!view) return;
        view.goTo({ center: [lng, lat], zoom }, { duration: 600 }).catch(() => {});
      },
      getCenter: () => {
        const view = viewRef.current;
        if (!view?.center) return null;
        return [view.center.longitude, view.center.latitude];
      },
    };
  }, [mapHandleRef, site]);

  return (
    <div className="relative h-full w-full bg-[#0E1117]">
      <div
        ref={containerRef}
        className="h-full w-full touch-none outline-none"
        aria-label="UtilityVision ArcGIS Field Map"
      />
      {!mapReady && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#121214]/90 backdrop-blur-sm">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FF6633] border-t-transparent" />
          <span className="text-xs font-medium text-[#98989D]">
            Initializing ArcGIS MapView…
          </span>
        </div>
      )}
      {mapInitError && (
        <div className="absolute inset-x-4 bottom-20 z-30 rounded-xl border border-[#FF453A]/40 bg-[#1D1415]/95 p-3 text-xs text-[#FF6961]">
          {mapInitError}
        </div>
      )}
    </div>
  );
}
