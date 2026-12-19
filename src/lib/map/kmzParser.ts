import JSZip from 'jszip';
import type {
  AssetCategory,
  GeoBounds,
  GeometryKind,
  LayerGroupInfo,
  MapAsset,
  ParsedSiteModel,
  SiteSourceType,
} from './types';

export const KMZ_PARSER_VERSION = 2;

const UNSUPPORTED_KML_TAGS = [
  'GroundOverlay',
  'PhotoOverlay',
  'ScreenOverlay',
  'NetworkLink',
  'Model',
  'gx:Track',
  'gx:MultiTrack',
];

const GENERIC_PLACEMARK_NAMES = new Set([
  '',
  'untitled polygon',
  'untitled path',
  'untitled placemark',
  'untitled',
  'polygon',
  'path',
  'line',
  'point',
]);

interface ResolvedKmlStyle {
  strokeColor?: string;
  strokeWidth?: number;
  fillColor?: string;
  fillEnabled?: boolean;
}

const EARTH_RADIUS_M = 6378137;
const SQ_METERS_PER_ACRE = 4046.8564224;

export async function computeContentHash(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback FNV-1a 64-bit-ish hash when subtle crypto is unavailable (non-HTTPS LAN IP)
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}-${bytes.length}`;
}

/**
 * Convert KML `aabbggrr` hex color into CSS `rgba(r, g, b, a)` or `#rrggbb`.
 */
function kmlColorToCss(kmlColor: string | null | undefined): string | undefined {
  if (!kmlColor) return undefined;
  const clean = kmlColor.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{8}$/.test(clean)) return undefined;
  const a = parseInt(clean.slice(0, 2), 16) / 255;
  const b = parseInt(clean.slice(2, 4), 16);
  const g = parseInt(clean.slice(4, 6), 16);
  const r = parseInt(clean.slice(6, 8), 16);
  if (a >= 0.99) {
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
      .toString(16)
      .padStart(2, '0')}`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(2))})`;
}

function getDirectChildText(el: Element, localName: string): string {
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i];
    if (child.localName === localName) {
      return (child.textContent || '').trim();
    }
  }
  return '';
}

function getDirectChildren(el: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].localName === localName) {
      out.push(el.children[i]);
    }
  }
  return out;
}

function parseCoordinateTupleList(raw: string): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const tokens = raw.trim().split(/\s+/);
  for (const tok of tokens) {
    if (!tok) continue;
    const parts = tok.split(',');
    if (parts.length < 2) continue;
    const lng = Number(parts[0]);
    const lat = Number(parts[1]);
    if (
      Number.isFinite(lng) &&
      Number.isFinite(lat) &&
      lng >= -180 &&
      lng <= 180 &&
      lat >= -90 &&
      lat <= 90
    ) {
      pts.push([lng, lat]);
    }
  }
  return pts;
}

function computeBounds(coords: Array<[number, number]>): GeoBounds {
  let xmin = Infinity;
  let ymin = Infinity;
  let xmax = -Infinity;
  let ymax = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < xmin) xmin = lng;
    if (lng > xmax) xmax = lng;
    if (lat < ymin) ymin = lat;
    if (lat > ymax) ymax = lat;
  }
  return { xmin, ymin, xmax, ymax };
}

function mergeBounds(a: GeoBounds | null, b: GeoBounds): GeoBounds {
  if (!a) return { ...b };
  return {
    xmin: Math.min(a.xmin, b.xmin),
    ymin: Math.min(a.ymin, b.ymin),
    xmax: Math.max(a.xmax, b.xmax),
    ymax: Math.max(a.ymax, b.ymax),
  };
}

function computeRingAreaSqMeters(ring: Array<[number, number]>): number {
  if (ring.length < 3) return 0;
  let area = 0;
  const toRad = Math.PI / 180;
  for (let i = 0; i < ring.length; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[(i + 1) % ring.length];
    area += (lon2 - lon1) * toRad * (2 + Math.sin(lat1 * toRad) + Math.sin(lat2 * toRad));
  }
  return Math.abs((area * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

function computePolygonAcres(rings: Array<Array<[number, number]>>): number {
  if (!rings.length) return 0;
  let sqMeters = computeRingAreaSqMeters(rings[0]);
  for (let i = 1; i < rings.length; i++) {
    sqMeters -= computeRingAreaSqMeters(rings[i]);
  }
  return Math.max(0, sqMeters) / SQ_METERS_PER_ACRE;
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLng = (b[0] - a[0]) * toRad;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computePathsLengthMeters(paths: Array<Array<[number, number]>>): number {
  let total = 0;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      total += haversineMeters(path[i - 1], path[i]);
    }
  }
  return total;
}

function computePolygonCentroid(ring: Array<[number, number]>): [number, number] {
  if (!ring.length) return [0, 0];
  let sumX = 0;
  let sumY = 0;
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    sumX += (x0 + x1) * cross;
    sumY += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-12) {
    const b = computeBounds(ring);
    return [(b.xmin + b.xmax) / 2, (b.ymin + b.ymax) / 2];
  }
  return [sumX / (3 * area), sumY / (3 * area)];
}

function extractAcreageFromText(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:acres?|ac\.?)\b/i);
  if (!m) return undefined;
  const val = Number(m[1]);
  return Number.isFinite(val) ? val : undefined;
}

function normalizeBlockKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[-–—]\s*\d+(?:\.\d+)?\s*(?:acres?|ac\.?).*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function classifyFeature(
  folderPath: string[],
  rawName: string,
  geometryType: GeometryKind,
  rootSiteName = ''
): { category: AssetCategory; layerGroupId: string; layerGroupLabel: string; color: string } {
  const normRoot = rootSiteName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const specificFolders = folderPath.filter((seg, idx) => {
    const normSeg = seg
      .replace(/\.(kmz|kml)$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (idx <= 1 && normRoot && (normSeg === normRoot || normRoot.includes(normSeg))) {
      return false;
    }
    return true;
  });

  const joined = `${specificFolders.join(' / ')} ${rawName}`.toLowerCase();

  if (/\bdo\s*not\s*mow\b|exclusion|landscape\s*buffer|no[- ]?mow/.test(joined)) {
    return {
      category: 'exclusion',
      layerGroupId: 'exclusion',
      layerGroupLabel: 'Do Not Mow / Buffers',
      color: '#30D158',
    };
  }
  if (/\bculverts?\b|rip\s*rap/.test(joined)) {
    return {
      category: 'culvert',
      layerGroupId: 'culverts',
      layerGroupLabel: 'Culverts',
      color: '#64D2FF',
    };
  }
  if (/\binverters?\b|\binv\b|\bskid\b/.test(joined)) {
    return {
      category: 'inverter',
      layerGroupId: 'inverters',
      layerGroupLabel: 'Inverters',
      color: '#FFD60A',
    };
  }
  if (/\btrench\b|\bfeeder\b|\bcable\b|\bcab\b|\bconduit\b/.test(joined)) {
    return {
      category: 'trench',
      layerGroupId: 'trenches',
      layerGroupLabel: 'Cable Trenches',
      color: '#BF5AF2',
    };
  }
  if (/\bfence\b|\bperimeter\b|\bboundary\b/.test(joined)) {
    return {
      category: 'fence',
      layerGroupId: 'fence',
      layerGroupLabel: 'Perimeter Fence',
      color: '#FF375F',
    };
  }
  if (/\broads?\b|\baccess\b|\bdrive\b|\btrail\b/.test(joined)) {
    return {
      category: 'road',
      layerGroupId: 'roads',
      layerGroupLabel: 'Site Roads',
      color: '#FF9F0A',
    };
  }
  if (/\bwater\b|\bponds?\b|\bwetlands?\b|\bcanals?\b|\bditche?s?\b|\bstream\b|\bdrainage\b/.test(joined)) {
    return {
      category: 'water',
      layerGroupId: 'water',
      layerGroupLabel: 'Water & Wetlands',
      color: '#0A84FF',
    };
  }
  if (/\bpanels?\b|\bblocks?\b|\barrays?\b|\bmodules?\b/.test(joined) && geometryType !== 'polyline') {
    return {
      category: 'panel_block',
      layerGroupId: 'panel_blocks',
      layerGroupLabel: 'Panel Blocks',
      color: '#FF6633',
    };
  }
  if (/\bsubstation\b|\bbuilding\b|\bgate\b|\bpad\b|\bmet\b|\bweather\b/.test(joined)) {
    return {
      category: 'structure',
      layerGroupId: 'structures',
      layerGroupLabel: 'Structures',
      color: '#FF9F0A',
    };
  }

  return {
    category: 'other',
    layerGroupId: 'other',
    layerGroupLabel: 'Site Overlays',
    color: '#98989D',
  };
}

function buildCompactMapLabel(
  rawName: string,
  hasExplicitName: boolean,
  category: AssetCategory,
  kmlStatedAcres?: number
): string {
  if (!hasExplicitName) return '';
  if (category === 'panel_block') {
    // Keep actual KMZ block label concise while preserving real identifier
    const shortBlock = rawName
      .replace(/^Panel\s+/i, '')
      .replace(/[-–—]\s*\d+(?:\.\d+)?\s*(?:acres?|ac\.?).*$/i, '')
      .trim();
    if (kmlStatedAcres !== undefined) {
      return `${shortBlock} (${kmlStatedAcres} ac)`;
    }
    return shortBlock || rawName;
  }
  if (category === 'inverter') {
    return rawName.replace(/^INVERTER\s+/i, 'INV ').trim();
  }
  return rawName;
}

function parseStyles(doc: Document): Map<string, ResolvedKmlStyle> {
  const rawStyles = new Map<string, ResolvedKmlStyle>();
  const styleEls = Array.from(doc.getElementsByTagNameNS('*', 'Style'));

  for (const st of styleEls) {
    const id = st.getAttribute('id');
    if (!id) continue;
    const lineStyle = getDirectChildren(st, 'LineStyle')[0];
    const polyStyle = getDirectChildren(st, 'PolyStyle')[0];

    const resolved: ResolvedKmlStyle = {};
    if (lineStyle) {
      resolved.strokeColor = kmlColorToCss(getDirectChildText(lineStyle, 'color'));
      const w = Number(getDirectChildText(lineStyle, 'width'));
      if (Number.isFinite(w) && w > 0) resolved.strokeWidth = w;
    }
    if (polyStyle) {
      resolved.fillColor = kmlColorToCss(getDirectChildText(polyStyle, 'color'));
      const fillText = getDirectChildText(polyStyle, 'fill');
      if (fillText === '0') resolved.fillEnabled = false;
    }
    rawStyles.set(id, resolved);
  }

  const styleMaps = Array.from(doc.getElementsByTagNameNS('*', 'StyleMap'));
  for (const sm of styleMaps) {
    const id = sm.getAttribute('id');
    if (!id) continue;
    const pairs = getDirectChildren(sm, 'Pair');
    for (const pair of pairs) {
      if (getDirectChildText(pair, 'key') === 'normal') {
        const target = getDirectChildText(pair, 'styleUrl').replace(/^#/, '');
        const found = rawStyles.get(target);
        if (found) rawStyles.set(id, found);
        break;
      }
    }
  }

  return rawStyles;
}

function extractExtendedData(pm: Element): Record<string, string> | undefined {
  const ext = getDirectChildren(pm, 'ExtendedData')[0];
  if (!ext) return undefined;
  const record: Record<string, string> = {};
  const dataEls = Array.from(ext.getElementsByTagNameNS('*', 'Data'));
  for (const d of dataEls) {
    const key = d.getAttribute('name')?.trim();
    const val = getDirectChildText(d, 'value');
    if (key && val) record[key] = val;
  }
  const simpleEls = Array.from(ext.getElementsByTagNameNS('*', 'SimpleData'));
  for (const s of simpleEls) {
    const key = s.getAttribute('name')?.trim();
    const val = (s.textContent || '').trim();
    if (key && val) record[key] = val;
  }
  return Object.keys(record).length ? record : undefined;
}

function extractGeometriesFromNode(
  node: Element
): Array<{
  kind: GeometryKind;
  coordinates: [number, number] | Array<Array<[number, number]>>;
}> {
  const results: Array<{
    kind: GeometryKind;
    coordinates: [number, number] | Array<Array<[number, number]>>;
  }> = [];

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const tag = child.localName;

    if (tag === 'Point') {
      const coordsEl = child.getElementsByTagNameNS('*', 'coordinates')[0];
      const pts = parseCoordinateTupleList(coordsEl?.textContent || '');
      if (pts.length > 0) {
        results.push({ kind: 'point', coordinates: pts[0] });
      }
    } else if (tag === 'LineString') {
      const coordsEl = child.getElementsByTagNameNS('*', 'coordinates')[0];
      const pts = parseCoordinateTupleList(coordsEl?.textContent || '');
      if (pts.length >= 2) {
        results.push({ kind: 'polyline', coordinates: [pts] });
      }
    } else if (tag === 'Polygon') {
      const rings: Array<Array<[number, number]>> = [];
      const outer = child.getElementsByTagNameNS('*', 'outerBoundaryIs')[0];
      if (outer) {
        const coordsEl = outer.getElementsByTagNameNS('*', 'coordinates')[0];
        const pts = parseCoordinateTupleList(coordsEl?.textContent || '');
        if (pts.length >= 3) rings.push(pts);
      }
      const inners = Array.from(child.getElementsByTagNameNS('*', 'innerBoundaryIs'));
      for (const inner of inners) {
        const coordsEl = inner.getElementsByTagNameNS('*', 'coordinates')[0];
        const pts = parseCoordinateTupleList(coordsEl?.textContent || '');
        if (pts.length >= 3) rings.push(pts);
      }
      if (rings.length > 0) {
        results.push({ kind: 'polygon', coordinates: rings });
      }
    } else if (tag === 'MultiGeometry') {
      results.push(...extractGeometriesFromNode(child));
    }
  }

  return results;
}

export async function extractKmlTextFromBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ kmlText: string; warnings: string[] }> {
  const warnings: string[] = [];
  const bytes = new Uint8Array(buffer);
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05);

  if (isZip || fileName.toLowerCase().endsWith('.kmz')) {
    try {
      const zip = await JSZip.loadAsync(buffer);
      const kmlFiles = Object.keys(zip.files)
        .filter((name) => !zip.files[name].dir && name.toLowerCase().endsWith('.kml'))
        .sort((a, b) => {
          // Prefer root doc.kml if present
          if (a.toLowerCase() === 'doc.kml') return -1;
          if (b.toLowerCase() === 'doc.kml') return 1;
          return a.length - b.length;
        });

      if (kmlFiles.length === 0) {
        throw new Error('Archive does not contain a .kml document.');
      }
      if (kmlFiles.length > 1) {
        warnings.push(`KMZ contains ${kmlFiles.length} KML documents; loaded ${kmlFiles[0]}.`);
      }
      const kmlText = await zip.files[kmlFiles[0]].async('string');
      return { kmlText, warnings };
    } catch (err) {
      if (!isZip) {
        // Fall through to try parsing as raw XML KML
      } else {
        throw new Error(
          `Invalid KMZ archive: ${err instanceof Error ? err.message : 'Unable to unzip'}`
        );
      }
    }
  }

  const decoder = new TextDecoder('utf-8');
  const kmlText = decoder.decode(buffer);
  if (!kmlText.includes('<kml') && !kmlText.includes('<Placemark')) {
    throw new Error('File does not appear to be a valid KMZ or KML document.');
  }
  return { kmlText, warnings };
}

export async function parseKmzOrKmlBuffer(params: {
  buffer: ArrayBuffer;
  fileName: string;
  sourceType: SiteSourceType;
  sourceUrl?: string;
  contentHash?: string;
}): Promise<ParsedSiteModel> {
  const { buffer, fileName, sourceType, sourceUrl } = params;
  const contentHash = params.contentHash || (await computeContentHash(buffer));
  const { kmlText, warnings } = await extractKmlTextFromBuffer(buffer, fileName);

  const domParser = new DOMParser();
  const doc = domParser.parseFromString(kmlText, 'text/xml');
  const parseError = doc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error('KML XML is malformed and could not be parsed.');
  }

  const unsupportedElements: string[] = [];
  for (const tag of UNSUPPORTED_KML_TAGS) {
    const localTag = tag.includes(':') ? tag.split(':')[1] : tag;
    const found = doc.getElementsByTagNameNS('*', localTag);
    if (found.length > 0) {
      unsupportedElements.push(`${tag} (${found.length})`);
    }
  }
  if (unsupportedElements.length > 0) {
    warnings.push(
      `Skipped unsupported KML elements: ${unsupportedElements.join(', ')}.`
    );
  }

  const styles = parseStyles(doc);
  const rootDoc = doc.getElementsByTagNameNS('*', 'Document')[0];
  const rootDocName = rootDoc ? getDirectChildText(rootDoc, 'name') : '';
  const cleanSiteName = (rootDocName || fileName)
    .replace(/\.(kmz|kml)$/i, '')
    .replace(/_/g, ' ')
    .trim();

  interface RawPlacemarkItem {
    rawName: string;
    hasExplicitName: boolean;
    folderPath: string[];
    description?: string;
    extendedData?: Record<string, string>;
    style?: ResolvedKmlStyle;
    kind: GeometryKind;
    coordinates: [number, number] | Array<Array<[number, number]>>;
  }

  const rawItems: RawPlacemarkItem[] = [];
  let skippedInvalidGeom = 0;

  function walkContainer(el: Element, folderPath: string[]) {
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i];
      const tag = child.localName;
      if (tag === 'Document' || tag === 'Folder') {
        const name = getDirectChildText(child, 'name');
        const nextPath = name ? [...folderPath, name] : folderPath;
        walkContainer(child, nextPath);
      } else if (tag === 'Placemark') {
        const rawName = getDirectChildText(child, 'name');
        const hasExplicitName = !GENERIC_PLACEMARK_NAMES.has(rawName.toLowerCase());
        const description = getDirectChildText(child, 'description') || undefined;
        const extendedData = extractExtendedData(child);
        const styleUrl = getDirectChildText(child, 'styleUrl').replace(/^#/, '');
        const style = styleUrl ? styles.get(styleUrl) : undefined;

        const geoms = extractGeometriesFromNode(child);
        if (geoms.length === 0) {
          skippedInvalidGeom += 1;
          continue;
        }
        for (const g of geoms) {
          rawItems.push({
            rawName,
            hasExplicitName,
            folderPath,
            description,
            extendedData,
            style,
            kind: g.kind,
            coordinates: g.coordinates,
          });
        }
      }
    }
  }

  walkContainer(doc.documentElement, []);

  if (skippedInvalidGeom > 0) {
    warnings.push(
      `${skippedInvalidGeom} placemark(s) had missing or invalid coordinates and were skipped.`
    );
  }

  // Match panel block label points (e.g., "Panel Block A- 10 Acres") onto their matching Polygon
  // ("Panel Block A") so we preserve exact KMZ acreage without duplicating blocks in search/layers.
  const panelLabelAcresByKey = new Map<string, { acres?: number; labelPoint: [number, number] }>();
  const consumedLabelPointIndices = new Set<number>();

  const panelPolygonKeys = new Set<string>();
  for (const item of rawItems) {
    if (item.kind === 'polygon' && item.hasExplicitName) {
      const cls = classifyFeature(item.folderPath, item.rawName, item.kind, cleanSiteName);
      if (cls.category === 'panel_block') {
        panelPolygonKeys.add(normalizeBlockKey(item.rawName));
      }
    }
  }

  rawItems.forEach((item, idx) => {
    if (item.kind === 'point' && item.hasExplicitName) {
      const cls = classifyFeature(item.folderPath, item.rawName, item.kind, cleanSiteName);
      if (cls.category === 'panel_block') {
        const key = normalizeBlockKey(item.rawName);
        if (panelPolygonKeys.has(key)) {
          panelLabelAcresByKey.set(key, {
            acres: extractAcreageFromText(item.rawName),
            labelPoint: item.coordinates as [number, number],
          });
          consumedLabelPointIndices.add(idx);
        }
      }
    }
  });

  const assets: MapAsset[] = [];
  const layerGroupMap = new Map<
    string,
    {
      id: string;
      label: string;
      category: AssetCategory;
      color: string;
      featureCount: number;
      geomSet: Set<GeometryKind>;
    }
  >();

  let overallBounds: GeoBounds | null = null;
  let totalStatedAcres = 0;
  let totalMeasuredAcres = 0;

  rawItems.forEach((item, idx) => {
    if (consumedLabelPointIndices.has(idx)) return;

    const cls = classifyFeature(item.folderPath, item.rawName, item.kind, cleanSiteName);
    const deepestFolder =
      [...item.folderPath]
        .reverse()
        .find((f) => f && f.toLowerCase() !== cleanSiteName.toLowerCase()) ||
      cls.layerGroupLabel;

    // Never fabricate names: use real KMZ name, or the real KML folder name if unnamed
    const displayName = item.hasExplicitName ? item.rawName : deepestFolder;

    let bounds: GeoBounds;
    let centroid: [number, number];
    let measuredAcres: number | undefined;
    let measuredLengthMeters: number | undefined;
    let kmlStatedAcres = extractAcreageFromText(
      `${item.rawName} ${item.description || ''}`
    );

    if (item.kind === 'point') {
      const pt = item.coordinates as [number, number];
      bounds = { xmin: pt[0], ymin: pt[1], xmax: pt[0], ymax: pt[1] };
      centroid = pt;
    } else if (item.kind === 'polyline') {
      const paths = item.coordinates as Array<Array<[number, number]>>;
      const flat = paths.flat();
      bounds = computeBounds(flat);
      const midPath = paths[0];
      centroid = midPath[Math.floor(midPath.length / 2)] || [
        (bounds.xmin + bounds.xmax) / 2,
        (bounds.ymin + bounds.ymax) / 2,
      ];
      measuredLengthMeters = computePathsLengthMeters(paths);
    } else {
      const rings = item.coordinates as Array<Array<[number, number]>>;
      bounds = computeBounds(rings[0]);
      centroid = computePolygonCentroid(rings[0]);
      measuredAcres = computePolygonAcres(rings);

      if (cls.category === 'panel_block') {
        const key = normalizeBlockKey(item.rawName);
        const matchedLabel = panelLabelAcresByKey.get(key);
        if (matchedLabel) {
          if (kmlStatedAcres === undefined && matchedLabel.acres !== undefined) {
            kmlStatedAcres = matchedLabel.acres;
          }
          centroid = matchedLabel.labelPoint;
        }
        if (kmlStatedAcres !== undefined) totalStatedAcres += kmlStatedAcres;
        totalMeasuredAcres += measuredAcres;
      }
    }

    overallBounds = mergeBounds(overallBounds, bounds);

    const mapLabel = buildCompactMapLabel(
      item.rawName,
      item.hasExplicitName,
      cls.category,
      kmlStatedAcres
    );

    // Stable deterministic ID per content hash + index + name
    const slug = displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const id = `${cls.layerGroupId}-${slug || 'feat'}-${idx + 1}`;

    assets.push({
      id,
      name: displayName,
      rawKmlName: item.rawName,
      hasExplicitName: item.hasExplicitName,
      mapLabel,
      category: cls.category,
      layerGroupId: cls.layerGroupId,
      layerGroupLabel: cls.layerGroupLabel,
      geometryType: item.kind,
      coordinates: item.coordinates,
      bounds,
      centroid,
      kmlStatedAcres,
      measuredAcres,
      measuredLengthMeters,
      folderPath: item.folderPath,
      description: item.description,
      extendedData: item.extendedData,
      styleStrokeColor: item.style?.strokeColor,
      styleStrokeWidth: item.style?.strokeWidth,
      styleFillColor: item.style?.fillColor,
    });

    const existing = layerGroupMap.get(cls.layerGroupId);
    if (existing) {
      existing.featureCount += 1;
      existing.geomSet.add(item.kind);
    } else {
      layerGroupMap.set(cls.layerGroupId, {
        id: cls.layerGroupId,
        label: cls.layerGroupLabel,
        category: cls.category,
        color: cls.color,
        featureCount: 1,
        geomSet: new Set([item.kind]),
      });
    }
  });

  if (assets.length === 0 || !overallBounds) {
    throw new Error('No valid geographic features were found in this KMZ/KML file.');
  }

  const finalBounds: GeoBounds = overallBounds;

  const GROUP_ORDER = [
    'panel_blocks',
    'inverters',
    'culverts',
    'water',
    'roads',
    'fence',
    'trenches',
    'exclusion',
    'structures',
    'other',
  ];

  const layerGroups: LayerGroupInfo[] = Array.from(layerGroupMap.values())
    .sort((a, b) => {
      const ia = GROUP_ORDER.indexOf(a.id);
      const ib = GROUP_ORDER.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((g) => ({
      id: g.id,
      label: g.label,
      category: g.category,
      color: g.color,
      featureCount: g.featureCount,
      geometryTypes: Array.from(g.geomSet),
      defaultVisible: true,
    }));

  const center: [number, number] = [
    (finalBounds.xmin + finalBounds.xmax) / 2,
    (finalBounds.ymin + finalBounds.ymax) / 2,
  ];

  return {
    parserVersion: KMZ_PARSER_VERSION,
    contentHash,
    fileName,
    siteName: cleanSiteName || 'Imported Project Site',
    sourceType,
    sourceUrl,
    parsedAt: new Date().toISOString(),
    bounds: finalBounds,
    center,
    totalStatedAcres: Number(totalStatedAcres.toFixed(1)),
    totalMeasuredAcres: Number(totalMeasuredAcres.toFixed(1)),
    assets,
    layerGroups,
    unsupportedElements,
    warnings,
  };
}
