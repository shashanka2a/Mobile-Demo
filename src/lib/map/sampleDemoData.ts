'use client';

import type {
  AssetProgressRecord,
  GeotaggedPhoto,
  OperationProgress,
  ParsedSiteModel,
  ProgressStatus,
} from './types';

function makeOp(
  status: ProgressStatus,
  percent: number,
  note?: string
): OperationProgress {
  return {
    status,
    percent,
    note,
    updatedAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
    source: 'demo_sample',
  };
}

/**
 * Creates clearly labeled SVG sample field photo previews (never mistaken for real camera captures).
 * Real user-captured photos are stored separately with source: 'field_entry'.
 */
function buildSamplePhotoSvg(params: {
  title: string;
  subtitle: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${params.bgTop}"/>
      <stop offset="60%" stop-color="${params.bgBottom}"/>
      <stop offset="100%" stop-color="#1b2619"/>
    </linearGradient>
  </defs>
  <rect width="800" height="540" fill="url(#sky)"/>
  <g opacity="0.28" stroke="#93c5fd" stroke-width="2">
    <polygon points="40,380 340,290 420,310 120,420" fill="#1e3a5f"/>
    <polygon points="240,420 560,310 640,330 330,455" fill="#1e3a5f"/>
    <polygon points="450,455 760,340 790,365 510,490" fill="#1e3a5f"/>
  </g>
  <rect x="24" y="24" width="218" height="34" rx="17" fill="#000000" fill-opacity="0.72" stroke="${params.accent}" stroke-width="1.5"/>
  <text x="42" y="46" fill="${params.accent}" font-family="system-ui,sans-serif" font-size="13" font-weight="700" letter-spacing="1">SAMPLE DEMO PHOTO</text>
  <rect x="24" y="424" width="752" height="92" rx="16" fill="#121214" fill-opacity="0.86" stroke="#3A3A3C"/>
  <text x="44" y="460" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="22" font-weight="700">${params.title}</text>
  <text x="44" y="490" fill="#A1A1AA" font-family="system-ui,sans-serif" font-size="15">${params.subtitle}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Build clearly-tagged simulated demonstration progress ONLY for the built-in sample site.
 * Uses real asset IDs from the parsed KMZ and never fabricates assets or labels.
 */
export function buildDemoSampleProgress(
  site: ParsedSiteModel
): Record<string, AssetProgressRecord> {
  if (site.sourceType !== 'sample') return {};

  const panelBlocks = site.assets.filter(
    (a) => a.category === 'panel_block' && a.geometryType === 'polygon'
  );
  const records: Record<string, AssetProgressRecord> = {};

  panelBlocks.forEach((block, idx) => {
    // Deterministic realistic progress pattern across blocks for demo visualization
    let mowing: OperationProgress;
    let spraying: OperationProgress;
    let wicking: OperationProgress;

    if (idx < 5) {
      mowing = makeOp('completed', 100, 'Sample demo record: full pass completed.');
      spraying = makeOp('completed', 100, 'Sample demo record: perimeter & row spray complete.');
      wicking = makeOp(idx < 3 ? 'completed' : 'in_progress', idx < 3 ? 100 : 65);
    } else if (idx < 9) {
      mowing = makeOp('completed', 100);
      spraying = makeOp('in_progress', 55, 'Sample demo record: active crew pass.');
      wicking = makeOp('in_progress', 40);
    } else if (idx === 9) {
      mowing = makeOp('needs_rework', 75, 'Sample demo record: wet low spot requires follow-up.');
      spraying = makeOp('not_started', 0);
      wicking = makeOp('not_started', 0);
    } else if (idx < 13) {
      mowing = makeOp('in_progress', 50);
      spraying = makeOp('not_started', 0);
      wicking = makeOp('not_started', 0);
    } else {
      mowing = makeOp('not_started', 0);
      spraying = makeOp('not_started', 0);
      wicking = makeOp('not_started', 0);
    }

    records[block.id] = {
      key: `${site.contentHash}::${block.id}`,
      siteHash: site.contentHash,
      assetId: block.id,
      mowing,
      spraying,
      wicking,
      updatedAt: mowing.updatedAt,
    };
  });

  return records;
}

/**
 * Build clearly-tagged sample geotagged photos anchored strictly to real coordinates
 * extracted from the built-in sample KMZ.
 */
export function buildDemoSamplePhotos(site: ParsedSiteModel): GeotaggedPhoto[] {
  if (site.sourceType !== 'sample') return [];

  const blockA = site.assets.find(
    (a) => a.category === 'panel_block' && a.geometryType === 'polygon'
  );
  const inverter = site.assets.find((a) => a.category === 'inverter');
  const culvert = site.assets.find((a) => a.category === 'culvert');

  const photos: GeotaggedPhoto[] = [];

  if (blockA) {
    photos.push({
      id: `sample-photo-${site.contentHash.slice(0, 8)}-1`,
      siteHash: site.contentHash,
      assetId: blockA.id,
      assetName: blockA.name,
      lng: blockA.centroid[0],
      lat: blockA.centroid[1],
      coordSource: 'asset',
      caption: `Sample vegetation clearance check at ${blockA.name} (simulated demo photo).`,
      dataUrl: buildSamplePhotoSvg({
        title: `${blockA.name} — Vegetation Check`,
        subtitle: 'Simulated field inspection preview • Not an actual site photograph',
        accent: '#FF6633',
        bgTop: '#1c2b3a',
        bgBottom: '#2b4032',
      }),
      createdAt: new Date(Date.now() - 3600_000 * 4).toISOString(),
      source: 'demo_sample',
    });
  }

  if (inverter) {
    photos.push({
      id: `sample-photo-${site.contentHash.slice(0, 8)}-2`,
      siteHash: site.contentHash,
      assetId: inverter.id,
      assetName: inverter.name,
      lng: inverter.centroid[0],
      lat: inverter.centroid[1],
      coordSource: 'asset',
      caption: `Sample pad & weed-control inspection near ${inverter.name} (simulated demo photo).`,
      dataUrl: buildSamplePhotoSvg({
        title: `${inverter.name} — Pad Access`,
        subtitle: 'Simulated equipment pad preview • Replace or add real camera photos',
        accent: '#FFD60A',
        bgTop: '#24242b',
        bgBottom: '#343b2d',
      }),
      createdAt: new Date(Date.now() - 3600_000 * 2).toISOString(),
      source: 'demo_sample',
    });
  }

  if (culvert) {
    photos.push({
      id: `sample-photo-${site.contentHash.slice(0, 8)}-3`,
      siteHash: site.contentHash,
      assetId: culvert.id,
      assetName: culvert.name,
      lng: culvert.centroid[0],
      lat: culvert.centroid[1],
      coordSource: 'asset',
      caption: `Sample drainage & rip-rap check at ${culvert.name} (simulated demo photo).`,
      dataUrl: buildSamplePhotoSvg({
        title: `${culvert.name} — Drainage Check`,
        subtitle: 'Simulated culvert inspection preview • Toggle off in Layers if desired',
        accent: '#64D2FF',
        bgTop: '#17283b',
        bgBottom: '#1f3b4d',
      }),
      createdAt: new Date(Date.now() - 3600_000 * 1.5).toISOString(),
      source: 'demo_sample',
    });
  }

  return photos;
}
