# UtilityVision Field Map — ArcGIS Capabilities & Demo Overview

This document explains what **ArcGIS Maps SDK for JavaScript (`@arcgis/core`)** is capable of for solar and utility vegetation management, and what is actively demonstrated in the UtilityVision `/map` PWA.

---

## 1. What ArcGIS Is Capable Of

ArcGIS is a full geospatial platform built for enterprise field operations. Key capabilities relevant to UtilityVision include:

- **High-Resolution Satellite & Basemap Styles**
  - Access to ArcGIS Basemap Styles v2 (`arcgis/imagery`, `arcgis/imagery/standard`, `arcgis/streets-night`, topographic, terrain) and Esri World Imagery tiles.
  - Support for custom **drone orthomosaics** (`ImageryLayer` / `TileLayer` / `WMSLayer`) overlaid directly on top of base satellite imagery.
- **Native Geospatial Layer Formats**
  - **`KMLLayer`**: Renders hosted `.kmz` / `.kml` files directly via ArcGIS's KML utility service.
  - **`FeatureLayer`**: High-performance WebGL rendering of polygons, polylines, and points (thousands of features at 60 fps) with custom renderers, dynamic attribute filtering, and interactive hit-testing.
  - **`GraphicsLayer`**: Real-time overlays for live GPS tracking, accuracy rings, selection highlights, and custom markers.
  - **GeoJSON, Shapefile, CSV, OGC (WMS/WFS/WMTS), and ArcGIS Feature Services** for syncing with utility GIS databases.
- **Dynamic Symbology & Thematic Visualization**
  - `UniqueValueRenderer` and `ClassBreaksRenderer` to color-code zones in real time by operational status (e.g., mowing, spraying, wicking, herbicide restrictions, hazard severity).
  - Scale-aware `LabelClass` expressions with dark halos and deconfliction so labels stay readable from full-site overview down to individual rows.
- **Spatial Analysis, Geometry & Measurement**
  - Client-side geodesic area/length calculations, buffers, intersections, point-in-polygon checks (e.g., geofencing crew GPS against "Do Not Mow" exclusion zones or active chemical buffers).
- **Enterprise Sync & Offline Maps**
  - Hosted ArcGIS Feature Services for multi-crew real-time synchronization.
  - Offline map areas / Mobile Map Packages (`.mmpk`) and Tile Packages (`.tpkx`) for true offline satellite imagery in zero-signal sites (requires ArcGIS Online/Enterprise licensing).
- **3D & Advanced Field Tools**
  - `SceneView` for 3D terrain/slope analysis, elevation profiles, and routing/directions to site gates or inverters.

---

## 2. What Is Shown in This Demo (`/map`)

The `/map` route is a client-ready, Raptor Maps-inspired **UtilityVision Field Map PWA** powered by `@arcgis/core` 5.2.

### Authentication & Basemaps
- **Server-Side OAuth 2.0 (`/api/arcgis/token`)**: Exchanges `ARCGIS_CLIENT_ID` and `ARCGIS_CLIENT_SECRET` on the server (never exposed to the browser), caches tokens in memory, and auto-renews them before expiry.
- **Basemap Switcher**: Supports **Satellite**, **Hybrid** (imagery + place/road labels), and **Dark Map**. Uses authenticated ArcGIS Basemap Styles v2 when OAuth privileges are active, with automatic fallback to Esri's `World_Imagery` `TileLayer` so imagery never fails blank.

### Real Project KMZ Overlays (`WICKD_Tupelo Panel Mapping.kmz`)
By default, `/map` loads the real **Tupelo Solar** KMZ (`public/samples/WICKD_Tupelo_Panel_Mapping.kmz`) and automatically frames the map around its boundaries:
- **Panel Blocks (`19` polygons)**: `Panel Block A` through `Panel Block S`, displaying actual KMZ block names and stated acreages (`337 ac` total).
- **Inverters (`42` features)**: `21` labeled inverter points (`INVERTER 1`–`21`) plus `21` inverter pad outlines.
- **Culverts (`20` points)**: `18` Canal Culverts (`Culvert`) and `2` Veg Culverts (`Culvert + Rip Rap`).
- **Water & Wetlands (`19` features)**: Substation ponds, wetlands, and canals/ditches.
- **Site Roads (`64` polylines)**: Internal access roads.
- **Perimeter Fence (`6` polylines)**: Site boundary fencing.
- **Cable Trenches (`21` polylines)**: Color-preserved AC feeder trenches (`12B Blue`, `12A Green`, `11B Red`, `11A Magenta`).
- **Do Not Mow / Buffers (`2` polylines)**: Landscape buffer exclusion lines.

### Hybrid `KMLLayer` + Structured `FeatureLayer` Architecture
- **Hosted Public KMZ URLs**: Prioritizes ArcGIS's native `KMLLayer` directly from the URL (also shareable via `/map?kmz=<url>`), and enriches with structured `FeatureLayer`s when fetchable.
- **Local KMZ/KML Upload & Replacement**: Upload any `.kmz` or `.kml` file from your device to replace the active site map; the parser (`src/lib/map/kmzParser.ts`) computes a SHA-256 content hash, caches parsed features in **IndexedDB**, and invalidates only when the source file changes.
- **No Fabricated Data**: Labels and boundaries come strictly from the KMZ; unlabeled features display their actual KML folder context and an `Unlabeled in KMZ` badge.

### Interactive Field Workflows
- **Independent Progress Tracking (`Site` / `Mow` / `Spray` / `Wick`)**:
  - Switching between `Mow`, `Spray`, and `Wick` dynamically re-colors all Panel Blocks on the map (`Pending`, `Active`, `Done`, `Rework`) with live site completion percentage and acreage telemetry.
  - Tapping any block opens a contextual bottom sheet to update each activity's status, completion `%`, and field notes independently, persisted to IndexedDB.
- **Search & Map Highlighting**: Instant search across all KMZ assets and geotagged photos; selecting a result smoothly zooms to the feature, highlights it on the map, and opens its detail sheet.
- **Layer Visibility Controls**: Dynamic layer toggles with feature counts, plus toggles for `KMZ Labels`, `Photos`, and `Simulated Demo Progress & Photos`.
- **Live Device GPS**: Uses `navigator.geolocation.watchPosition` to render a live blue GPS dot, geodesic accuracy circle, accuracy indicator (`±Xm`), distance-from-site indicator, and recenter/full-site overview controls.
- **Geotagged Field Photos**: Capture photos from the mobile camera or gallery, auto-geotagged to device GPS, selected asset, or map center, rendered as interactive map pins with a preview sheet and fullscreen lightbox.
- **Clear Sample vs. Field Distinction**: Built-in demo progress and sample photos are explicitly badged (`Sample Data` / `Sample Demo Photo`) and separated from user-recorded `Field Update` / `Field Photo` entries.

### PWA & Offline Behavior
- Independently installable on iOS and Android with `/map` as `start_url` (`public/manifest.json`), UtilityVision app icons, standalone display mode, and safe-area insets.
- **Desktop**: Centered, viewport-scaled mobile device frame without walkthrough clutter.
- **Mobile / Standalone**: Full-screen, edge-to-edge native-like experience.
- **Honest Offline Handling**: Service worker (`public/sw.js`) caches the `/map` app shell and IndexedDB persists imported KMZs, progress, and photos locally. When offline, the app explicitly notifies the user that online satellite imagery is unavailable rather than claiming offline map tiles.

---

## 3. Potential Next Steps for Production

Capabilities ArcGIS supports that are **not** enabled in this local demo yet:
- **Multi-Crew Live Sync**: Connecting progress updates and geotagged photos to Supabase or ArcGIS Feature Services so field crews and the management dashboard see updates in real time.
- **Drone Orthomosaic Overlays**: Layering high-res site drone imagery over base satellite tiles.
- **Geofenced Safety Alerts**: Real-time proximity alerts when crew GPS approaches `Do Not Mow` buffers, wetlands, or logged hazards.
- **True Offline Basemap Tiles**: Packaging site-specific tile caches (`.tpkx` / `.mmpk`) for crews operating in zero-cell-service areas.
