export type AssetCategory =
  | 'panel_block'
  | 'inverter'
  | 'road'
  | 'fence'
  | 'water'
  | 'culvert'
  | 'trench'
  | 'exclusion'
  | 'structure'
  | 'other';

export type GeometryKind = 'polygon' | 'polyline' | 'point';

export interface GeoBounds {
  xmin: number; // minLng
  ymin: number; // minLat
  xmax: number; // maxLng
  ymax: number; // maxLat
}

export interface MapAsset {
  id: string;
  /** Display label derived strictly from KMZ placemark name or KML folder context. Never fabricated. */
  name: string;
  /** Exact <name> text from the KML placemark (empty string if absent). */
  rawKmlName: string;
  /** True when the placemark had a meaningful non-generic name in KML. */
  hasExplicitName: boolean;
  /** Concise map label (e.g. "Block A · 10 ac" or "INV 1"), empty if not explicitly labeled in KMZ. */
  mapLabel: string;
  category: AssetCategory;
  layerGroupId: string;
  layerGroupLabel: string;
  geometryType: GeometryKind;
  /**
   * Coordinates in [lng, lat] WGS84 order:
   * - point: [lng, lat]
   * - polyline: Array<Array<[lng, lat]>> (one or more paths)
   * - polygon: Array<Array<[lng, lat]>> (outer ring + optional inner rings)
   */
  coordinates:
    | [number, number]
    | Array<Array<[number, number]>>;
  bounds: GeoBounds;
  centroid: [number, number]; // [lng, lat]
  /** Acreage explicitly stated in KMZ label/description if present. */
  kmlStatedAcres?: number;
  /** Geodesic area computed from polygon geometry. */
  measuredAcres?: number;
  /** Geodesic length computed from polyline geometry. */
  measuredLengthMeters?: number;
  folderPath: string[];
  description?: string;
  extendedData?: Record<string, string>;
  styleStrokeColor?: string;
  styleStrokeWidth?: number;
  styleFillColor?: string;
}

export interface LayerGroupInfo {
  id: string;
  label: string;
  category: AssetCategory;
  color: string;
  featureCount: number;
  geometryTypes: GeometryKind[];
  defaultVisible: boolean;
}

export type SiteSourceType = 'sample' | 'upload' | 'url';

export interface ParsedSiteModel {
  parserVersion: number;
  contentHash: string;
  fileName: string;
  siteName: string;
  sourceType: SiteSourceType;
  sourceUrl?: string;
  parsedAt: string;
  bounds: GeoBounds;
  center: [number, number]; // [lng, lat]
  totalStatedAcres: number;
  totalMeasuredAcres: number;
  assets: MapAsset[];
  layerGroups: LayerGroupInfo[];
  unsupportedElements: string[];
  warnings: string[];
}

export type OperationType = 'mowing' | 'spraying' | 'wicking';

export type ProgressStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'needs_rework';

export type DataSourceTag = 'demo_sample' | 'field_entry';

export interface OperationProgress {
  status: ProgressStatus;
  percent: number; // 0..100
  note?: string;
  updatedAt: string;
  source: DataSourceTag;
}

export interface AssetProgressRecord {
  key: string; // `${siteHash}::${assetId}`
  siteHash: string;
  assetId: string;
  mowing: OperationProgress;
  spraying: OperationProgress;
  wicking: OperationProgress;
  updatedAt: string;
}

export interface GeotaggedPhoto {
  id: string;
  siteHash: string;
  assetId?: string;
  assetName?: string;
  lat: number;
  lng: number;
  accuracyM?: number;
  coordSource: 'gps' | 'asset' | 'map_center';
  caption: string;
  dataUrl: string;
  createdAt: string;
  source: DataSourceTag;
}

export type BasemapId = 'satellite' | 'hybrid' | 'dark';

export interface StoredSiteRecord {
  contentHash: string;
  fileName: string;
  siteName: string;
  sourceType: SiteSourceType;
  sourceUrl?: string;
  rawBytes: ArrayBuffer;
  updatedAt: string;
}

export interface MapPreferences {
  id: 'default';
  activeSiteHash?: string;
  basemap: BasemapId;
  showSampleData: boolean;
  layerVisibility: Record<string, boolean>;
}
