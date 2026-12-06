import type { StyleSpecification } from 'maplibre-gl';

export const DATA_OVERLAY_BEFORE_ID = 'calgary-label-water';

/**
 * Calgary Pulse-inspired dark OpenStreetMap vector style:
 * dark charcoal land, muted olive-green parks, dark slate-teal rivers,
 * dusty-mauve highway corridors with route shields, and a crisp arterial road grid
 * that keeps Calgary's geography immediately readable beneath translucent overlays.
 */
export function createCalgaryDarkMapStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Calgary Pulse Dark OSM Atlas',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#18191B',
        },
      },
      {
        id: 'landuse-urban',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'all',
          ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
          [
            'in',
            ['get', 'class'],
            ['literal', ['residential', 'commercial', 'industrial', 'retail', 'neighbourhood']],
          ],
        ],
        paint: {
          'fill-color': '#202226',
          'fill-opacity': 0.65,
        },
      },
      {
        id: 'landcover-natural',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: [
          'all',
          ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
          ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'wetland']]],
        ],
        paint: {
          'fill-color': '#1E2A1C',
          'fill-opacity': 0.72,
        },
      },
      {
        id: 'landuse-park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
        paint: {
          'fill-color': '#253622',
          'fill-opacity': 0.82,
        },
      },
      {
        id: 'aeroway-area',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: [
          'all',
          ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
          ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron', 'runway']]],
        ],
        paint: {
          'fill-color': '#22272F',
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'aeroway-runway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['in', ['get', 'class'], ['literal', ['runway', 'taxiway']]],
        ],
        paint: {
          'line-color': '#424B59',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            9,
            ['match', ['get', 'class'], 'runway', 1.5, 0.5],
            13,
            ['match', ['get', 'class'], 'runway', 4.5, 1.6],
          ],
        },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: [
          'all',
          ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        paint: {
          'fill-color': '#1B313B',
          'fill-antialias': true,
        },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        paint: {
          'line-color': '#244250',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 13, 2.4],
        },
      },
      {
        id: 'boundary-admin',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['<=', ['get', 'admin_level'], 8],
        paint: {
          'line-color': '#323741',
          'line-width': 0.9,
          'line-dasharray': [3, 2],
          'line-opacity': 0.65,
        },
      },
      {
        id: 'roads-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 12,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['in', ['get', 'class'], ['literal', ['minor', 'service']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#2D3138',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 15, 1.3],
        },
      },
      {
        id: 'roads-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9.5,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#3E434C',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9.5, 0.55, 14, 1.8],
        },
      },
      {
        id: 'roads-primary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['==', ['get', 'class'], 'primary'],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#5A595F',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 14, 2.4],
        },
      },
      {
        id: 'roads-motorway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'motorway_link']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#7E5F68',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.3, 14, 3.0],
        },
      },

      // --- LABEL LAYERS (Inserted above data overlays via DATA_OVERLAY_BEFORE_ID) ---
      {
        id: 'calgary-label-water',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 11,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 450,
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12],
          'text-letter-spacing': 0.08,
        },
        paint: {
          'text-color': '#7FA4B5',
          'text-halo-color': 'rgba(20, 22, 26, 0.92)',
          'text-halo-width': 1.5,
        },
      },
      {
        id: 'calgary-label-highway-ref',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 9,
        filter: [
          'all',
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
          ['has', 'ref'],
        ],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 360,
          'text-field': ['to-string', ['get', 'ref']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 9.5,
          'text-rotation-alignment': 'viewport',
          'text-keep-upright': true,
          'text-padding': 8,
        },
        paint: {
          'text-color': '#E2C9D0',
          'text-halo-color': '#2B1E22',
          'text-halo-width': 2.4,
        },
      },
      {
        id: 'calgary-label-roads',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 11.5,
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['motorway', 'trunk', 'primary']],
        ],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 340,
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 9.5, 14, 11.5],
          'text-max-angle': 30,
        },
        paint: {
          'text-color': '#CBD5E1',
          'text-halo-color': 'rgba(20, 22, 26, 0.92)',
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'calgary-label-aerodrome',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'aerodrome_label',
        minzoom: 10,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name'], ['get', 'iata']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'text-max-width': 10,
        },
        paint: {
          'text-color': '#CBD5E1',
          'text-halo-color': 'rgba(20, 22, 26, 0.92)',
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'calgary-label-places-regional',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 8,
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8.5,
            ['match', ['get', 'class'], 'city', 12.5, 10],
            13,
            ['match', ['get', 'class'], 'city', 15.5, 12],
          ],
          'text-max-width': 9,
          'text-padding': 8,
        },
        paint: {
          'text-color': '#E5E7EB',
          'text-halo-color': 'rgba(20, 22, 26, 0.94)',
          'text-halo-width': 1.8,
        },
      },
      {
        id: 'calgary-label-places-local',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 11.5,
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['suburb', 'quarter', 'neighbourhood']],
        ],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 9.5, 14, 12],
          'text-max-width': 9,
          'text-padding': 6,
        },
        paint: {
          'text-color': '#D1D5DB',
          'text-halo-color': 'rgba(20, 22, 26, 0.94)',
          'text-halo-width': 1.7,
        },
      },
    ],
  };
}
