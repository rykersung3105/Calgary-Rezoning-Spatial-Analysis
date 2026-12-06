import React, { useEffect, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  ScaleControl,
  prewarm,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  DATA_OVERLAY_BEFORE_ID,
  createCalgaryDarkMapStyle,
} from './calgaryMapStyle.ts';

export type LngLat = [number, number];

if (typeof window !== 'undefined') {
  const resolvedWorkerUrl = new URL(maplibreWorkerUrl, document.baseURI || window.location.href).href;
  setWorkerUrl(resolvedWorkerUrl);
  prewarm();
}

export interface CalgaryMapFeatureProps {
  featureId: string;
  fillColor: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWidth?: number;
}

export interface CalgaryPolygonGeometry {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface CalgaryMultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

export interface CalgaryMapFeature<
  G extends CalgaryPolygonGeometry | CalgaryMultiPolygonGeometry =
    | CalgaryPolygonGeometry
    | CalgaryMultiPolygonGeometry
> {
  type: 'Feature';
  geometry: G;
  properties: CalgaryMapFeatureProps;
}

export interface CalgaryPointFeature {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: {
    pointId: string;
    color: string;
    radius: number;
    opacity: number;
    strokeColor: string;
  };
}

export interface CalgaryPointCollection {
  type: 'FeatureCollection';
  features: CalgaryPointFeature[];
}

export interface CalgaryFeatureCollection {
  type: 'FeatureCollection';
  features: CalgaryMapFeature[];
}

export interface CalgaryInteractiveMapProps {
  data: CalgaryFeatureCollection;
  points?: CalgaryPointCollection;
  bounds: [LngLat, LngLat];
  selectedId?: string | null;
  hoveredId?: string | null;
  onHoverChange?: (featureId: string | null) => void;
  onSelect?: (featureId: string) => void;
  renderTooltip?: (featureId: string) => React.ReactNode;
  bottomLeftNote: string;
  bottomRightNote: string;
  ariaLabel: string;
  heightClassName?: string;
  maxZoom?: number;
}

const SOURCE_ID = 'calgary-data';
const FILL_LAYER_ID = 'calgary-data-fill';
const OUTLINE_LAYER_ID = 'calgary-data-outline';
const HIGHLIGHT_LAYER_ID = 'calgary-data-highlight';
const POINT_SOURCE_ID = 'calgary-points';
const POINT_LAYER_ID = 'calgary-points-circle';
const EMPTY_POINTS: CalgaryPointCollection = { type: 'FeatureCollection', features: [] };

const CalgaryInteractiveMapInner: React.FC<CalgaryInteractiveMapProps> = ({
  data,
  points = EMPTY_POINTS,
  bounds,
  selectedId = null,
  hoveredId = null,
  onHoverChange,
  onSelect,
  renderTooltip,
  bottomLeftNote,
  bottomRightNote,
  ariaLabel,
  heightClassName = 'h-[400px] sm:h-[440px]',
  maxZoom = 13.8,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapReadyRef = useRef<boolean>(false);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const containerSizeRef = useRef<{ w: number; h: number }>({ w: 480, h: 440 });
  const lastHoveredIdRef = useRef<string | null>(null);
  const pendingHoverIdRef = useRef<string | null>(null);
  const hoverRafRef = useRef<number>(0);
  const lastEmittedHoverIdRef = useRef<string | null>(null);
  const lastSelectedIdRef = useRef<string | null>(null);
  const lastAppliedDataRef = useRef<CalgaryFeatureCollection | null>(null);
  const lastAppliedPointsRef = useRef<CalgaryPointCollection | null>(null);

  const [shouldMount, setShouldMount] = useState<boolean>(false);
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [internalHoveredId, setInternalHoveredId] = useState<string | null>(null);

  // Keep latest props in refs so MapLibre event listeners never read stale closures
  const dataRef = useRef(data);
  dataRef.current = data;
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const onHoverChangeRef = useRef(onHoverChange);
  onHoverChangeRef.current = onHoverChange;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const activeHoverId = hoveredId ?? internalHoveredId;

  // Lazy-mount WebGL map when scrolled near viewport to preserve GPU context budget
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || shouldMount) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldMount(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMount(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldMount]);

  // Initialize MapLibre GL JS instance
  useEffect(() => {
    if (!shouldMount) return;
    const container = mapContainerRef.current;
    if (!container) return;

    let map: MapLibreMap;
    try {
      const [[minLon, minLat], [maxLon, maxLat]] = boundsRef.current;
      map = new MapLibreMap({
        container,
        style: createCalgaryDarkMapStyle(),
        bounds: boundsRef.current,
        fitBoundsOptions: { padding: 20 },
        maxBounds: [
          [minLon - 0.35, minLat - 0.25],
          [maxLon + 0.35, maxLat + 0.25],
        ],
        minZoom: 8.8,
        maxZoom,
        cooperativeGestures: true,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL initialization failed');
      return;
    }

    mapRef.current = map;
    mapReadyRef.current = false;

    const scaleCtrl = new ScaleControl({ maxWidth: 96, unit: 'metric' });
    map.addControl(scaleCtrl, 'bottom-left');

    const applyFeatureStateSafe = (
      id: string | null,
      state: { hover?: boolean; selected?: boolean }
    ) => {
      if (!id || !map.getSource(SOURCE_ID)) return;
      try {
        map.setFeatureState({ source: SOURCE_ID, id }, state);
      } catch {
        // Ignore if feature id is not in active subset
      }
    };

    const ensureDataLayers = () => {
      if (mapRef.current !== map || mapReadyRef.current) return;
      if (!map.getStyle()) return;
      map.fitBounds(boundsRef.current, { padding: 20, duration: 0 });

      if (!map.getSource(SOURCE_ID)) {
        map.addSource(SOURCE_ID, {
          type: 'geojson',
          data: dataRef.current as Parameters<GeoJSONSource['setData']>[0],
          promoteId: 'featureId',
        });
        lastAppliedDataRef.current = dataRef.current;
      }

      const beforeId = map.getLayer(DATA_OVERLAY_BEFORE_ID) ? DATA_OVERLAY_BEFORE_ID : undefined;

      if (!map.getLayer(FILL_LAYER_ID)) {
        map.addLayer(
          {
            id: FILL_LAYER_ID,
            type: 'fill',
            source: SOURCE_ID,
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': ['coalesce', ['get', 'fillOpacity'], 0.72],
            },
          },
          beforeId
        );
      }

      if (!map.getLayer(OUTLINE_LAYER_ID)) {
        map.addLayer(
          {
            id: OUTLINE_LAYER_ID,
            type: 'line',
            source: SOURCE_ID,
            paint: {
              'line-color': ['coalesce', ['get', 'strokeColor'], 'rgba(20, 24, 30, 0.55)'],
              'line-width': ['coalesce', ['get', 'strokeWidth'], 0.55],
            },
          },
          beforeId
        );
      }

      if (!map.getLayer(HIGHLIGHT_LAYER_ID)) {
        map.addLayer(
          {
            id: HIGHLIGHT_LAYER_ID,
            type: 'line',
            source: SOURCE_ID,
            paint: {
              'line-color': '#FFFFFF',
              'line-width': [
                'case',
                ['boolean', ['feature-state', 'selected'], false],
                2.5,
                ['boolean', ['feature-state', 'hover'], false],
                2.0,
                0,
              ],
              'line-opacity': [
                'case',
                [
                  'any',
                  ['boolean', ['feature-state', 'selected'], false],
                  ['boolean', ['feature-state', 'hover'], false],
                ],
                1,
                0,
              ],
            },
          },
          beforeId
        );
      }

      if (selectedIdRef.current) {
        applyFeatureStateSafe(selectedIdRef.current, { selected: true });
        lastSelectedIdRef.current = selectedIdRef.current;
      }

      if (!map.getSource(POINT_SOURCE_ID)) {
        map.addSource(POINT_SOURCE_ID, {
          type: 'geojson',
          data: pointsRef.current as Parameters<GeoJSONSource['setData']>[0],
        });
        lastAppliedPointsRef.current = pointsRef.current;
      }

      if (!map.getLayer(POINT_LAYER_ID)) {
        map.addLayer(
          {
            id: POINT_LAYER_ID,
            type: 'circle',
            source: POINT_SOURCE_ID,
            paint: {
              'circle-color': ['get', 'color'],
              'circle-radius': ['coalesce', ['get', 'radius'], 3.2],
              'circle-opacity': ['coalesce', ['get', 'opacity'], 0.85],
              'circle-stroke-color': ['coalesce', ['get', 'strokeColor'], '#0B1522'],
              'circle-stroke-width': 0.5,
            },
          },
          beforeId
        );
      }

      mapReadyRef.current = true;
      setMapLoaded(true);
    };

    map.on('load', ensureDataLayers);
    map.on('styledata', ensureDataLayers);
    map.on('error', (evt) => {
      console.warn('[CalgaryInteractiveMap] MapLibre error:', evt?.error ?? evt);
      ensureDataLayers();
    });

    const scheduleHoverCommit = (fid: string | null) => {
      pendingHoverIdRef.current = fid;
      if (hoverRafRef.current !== 0) return;
      hoverRafRef.current = window.requestAnimationFrame(() => {
        hoverRafRef.current = 0;
        const nextId = pendingHoverIdRef.current;
        if (nextId === lastEmittedHoverIdRef.current) return;
        lastEmittedHoverIdRef.current = nextId;
        setInternalHoveredId(nextId);
        onHoverChangeRef.current?.(nextId);
      });
    };

    // Zero-lag GPU hover: direct DOM tooltip positioning + feature-state highlight (no setFilter!)
    map.on('mousemove', FILL_LAYER_ID, (e) => {
      const feat = e.features?.[0];
      const fid = feat?.properties?.featureId ? String(feat.properties.featureId) : null;

      if (tooltipElRef.current && fid) {
        const { w, h } = containerSizeRef.current;
        const tx = Math.min(Math.max(10, e.point.x + 14), Math.max(10, w - 235));
        const ty = Math.min(Math.max(46, e.point.y - 12), Math.max(46, h - 88));
        tooltipElRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }

      if (fid !== lastHoveredIdRef.current) {
        if (lastHoveredIdRef.current) {
          applyFeatureStateSafe(lastHoveredIdRef.current, { hover: false });
        }
        if (fid) {
          applyFeatureStateSafe(fid, { hover: true });
        }
        lastHoveredIdRef.current = fid;
        map.getCanvas().style.cursor = fid ? 'pointer' : '';
        scheduleHoverCommit(fid);
      }
    });

    map.on('mouseleave', FILL_LAYER_ID, () => {
      if (lastHoveredIdRef.current) {
        applyFeatureStateSafe(lastHoveredIdRef.current, { hover: false });
        lastHoveredIdRef.current = null;
      }
      map.getCanvas().style.cursor = '';
      scheduleHoverCommit(null);
    });

    const canvas = map.getCanvas();
    const handleContextLost = (evt: Event) => {
      evt.preventDefault();
      setWebglError('WebGL context lost. Scroll or refresh to restore the interactive map.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
      ensureDataLayers();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    map.on('click', FILL_LAYER_ID, (e) => {
      const feat = e.features?.[0];
      const fid = feat?.properties?.featureId ? String(feat.properties.featureId) : null;
      if (fid) {
        onSelectRef.current?.(fid);
      }
    });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const rect = entries[0]?.contentRect;
            if (rect) {
              containerSizeRef.current = { w: rect.width, h: rect.height };
            }
            map.resize();
          })
        : null;
    ro?.observe(container);

    return () => {
      ro?.disconnect();
      if (hoverRafRef.current !== 0) {
        window.cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = 0;
      }
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      mapReadyRef.current = false;
      lastHoveredIdRef.current = null;
      pendingHoverIdRef.current = null;
      lastEmittedHoverIdRef.current = null;
      lastSelectedIdRef.current = null;
      lastAppliedDataRef.current = null;
      lastAppliedPointsRef.current = null;
      setMapLoaded(false);
      mapRef.current = null;
      map.remove();
    };
  }, [shouldMount, maxZoom]);

  // Sync GeoJSON features when active filters/regimes/layers change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current || data === lastAppliedDataRef.current) return;
    const src = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!src) return;

    lastAppliedDataRef.current = data;
    src.setData(data as Parameters<GeoJSONSource['setData']>[0]);
    try {
      map.removeFeatureState({ source: SOURCE_ID });
    } catch {
      // Ignore if source not yet initialized
    }
    lastHoveredIdRef.current = null;
    if (selectedIdRef.current) {
      try {
        map.setFeatureState({ source: SOURCE_ID, id: selectedIdRef.current }, { selected: true });
        lastSelectedIdRef.current = selectedIdRef.current;
      } catch {
        lastSelectedIdRef.current = null;
      }
    }
  }, [data, mapLoaded]);

  // Sync pinned/selected feature state without re-filtering
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current || !map.getSource(SOURCE_ID)) return;
    if (lastSelectedIdRef.current && lastSelectedIdRef.current !== selectedId) {
      try {
        map.setFeatureState(
          { source: SOURCE_ID, id: lastSelectedIdRef.current },
          { selected: false }
        );
      } catch {
        // Ignore if previous id no longer exists in active source
      }
    }
    if (selectedId) {
      try {
        map.setFeatureState({ source: SOURCE_ID, id: selectedId }, { selected: true });
      } catch {
        // Ignore if id not in active source
      }
    }
    lastSelectedIdRef.current = selectedId;
  }, [selectedId, mapLoaded]);

  // Sync optional point overlay layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current || points === lastAppliedPointsRef.current) return;
    const src = map.getSource(POINT_SOURCE_ID) as GeoJSONSource | undefined;
    if (!src) return;
    lastAppliedPointsRef.current = points;
    src.setData(points as Parameters<GeoJSONSource['setData']>[0]);
  }, [points, mapLoaded]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 220 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 220 });
  const handleResetView = () => {
    mapRef.current?.fitBounds(boundsRef.current, { padding: 20, duration: 350 });
  };

  return (
    <div ref={wrapperRef} className="relative overflow-hidden bg-[#18191B]">
      <div
        className={`relative w-full ${heightClassName}`}
        role="region"
        aria-label={ariaLabel}
      >
        <div ref={mapContainerRef} className="h-full w-full" />

        {!mapLoaded && !webglError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#18191B]/90 text-xs font-mono text-[#94A3B8]">
            Initializing Calgary vector basemap &amp; WebGL overlay...
          </div>
        )}

        {webglError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#18191B] p-6 text-center text-xs text-[#CBD5E1]">
            <p className="font-serif text-sm font-semibold text-[#F87171]">
              Interactive WebGL Map Unavailable
            </p>
            <p className="mt-1 max-w-sm text-[#94A3B8]">{webglError}</p>
          </div>
        )}

        {/* Top-Left: Minimal Zoom + Reset Controls */}
        <div className="pointer-events-auto absolute top-2.5 left-2.5 z-10 inline-flex border border-[#2D3542] bg-[#12151B]/90 backdrop-blur-sm">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-7 w-7 items-center justify-center text-[#E2E8F0] transition-colors hover:bg-[#1E2633] hover:text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-7 w-7 items-center justify-center border-l border-[#2D3542] text-[#E2E8F0] transition-colors hover:bg-[#1E2633] hover:text-white cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset view to Calgary extent"
            title="Reset view to Calgary"
            className="flex h-7 w-7 items-center justify-center border-l border-[#2D3542] text-[#CBD5E1] transition-colors hover:bg-[#1E2633] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>

        {/* Top-Right: Subtle North Arrow */}
        <div
          className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex h-7 items-center gap-1 border border-[#2D3542] bg-[#12151B]/85 px-2 backdrop-blur-sm"
          title="True North"
        >
          <svg width="10" height="14" viewBox="0 0 12 16" aria-hidden="true">
            <polygon points="6,1 1,14 6,11" fill="#E2E8F0" />
            <polygon points="6,1 11,14 6,11" fill="#12151B" stroke="#E2E8F0" strokeWidth="1" />
          </svg>
          <span className="font-mono text-[10px] font-semibold text-[#E2E8F0]">N</span>
        </div>

        {/* Direct-DOM Positioned Floating Hover Tooltip */}
        <div
          ref={tooltipElRef}
          className={`pointer-events-none absolute top-0 left-0 z-20 max-w-[230px] border border-[#3B4657] bg-[#12151B]/95 px-2.5 py-2 text-[11px] leading-snug text-[#F1F5F9] shadow-lg backdrop-blur-sm transition-opacity duration-75 ${
            activeHoverId && renderTooltip ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {activeHoverId && renderTooltip ? renderTooltip(activeHoverId) : null}
        </div>
      </div>

      {/* Crisp Cartographic Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#233B57] bg-[#0B0F15] px-3 py-1.5 font-mono text-[10px] text-[#CBD5E1]">
        <span>{bottomLeftNote}</span>
        <div className="flex items-center gap-3 text-[#94A3B8]">
          <span>{bottomRightNote}</span>
          <span aria-hidden="true">·</span>
          <span>Basemap: © OpenFreeMap / © OSM</span>
        </div>
      </div>
    </div>
  );
};

export const CalgaryInteractiveMap = React.memo(CalgaryInteractiveMapInner);
