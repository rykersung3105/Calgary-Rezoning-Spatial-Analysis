import React, { useMemo, useState } from 'react';
import type {
  CommunityRecord,
  LisaQuadrant,
  LiveAnalysisBundle,
  OutcomeCategoryKey,
} from '../../types/research.ts';
import {
  CalgaryInteractiveMap,
  type CalgaryFeatureCollection,
  type CalgaryMapFeature,
  type CalgaryMultiPolygonGeometry,
  type CalgaryPointCollection,
  type CalgaryPolygonGeometry,
} from './CalgaryInteractiveMap.tsx';

type MapViewMode = 'hdbscan' | 'lisa';
type HdbscanScope = 'established' | 'citywide';

const OUTCOME_OPTIONS: Array<{ key: OutcomeCategoryKey; label: string }> = [
  { key: 'total', label: 'Total Physical 311' },
  { key: 'wrs_new_carts', label: 'WRS New Carts (Move-In*)' },
  { key: 'wats_core', label: 'WATS Core (Pipes/Sewer)' },
  { key: 'roads', label: 'Roads & Sidewalks' },
  { key: 'wrs_ex_new_carts', label: 'WRS Operational Waste' },
  { key: 'trees', label: 'Parks & Trees' },
];

const LISA_COLORS: Record<LisaQuadrant, string> = {
  HH: '#EF4444',
  HL: '#84CC6C',
  LH: '#F59E0B',
  LL: '#2B4C7E',
  NS: '#334155',
};

const LISA_LABELS: Record<LisaQuadrant, string> = {
  HH: 'High Own Infill × High Neighbor 311 Change',
  HL: 'High Own Infill × Low Neighbor 311',
  LH: 'Low Own Infill × High Neighbor 311',
  LL: 'Low Own Infill × Low Neighbor 311',
  NS: 'Not Significant (p ≥ 0.05)',
};

interface HdbscanClusterVisualProps {
  bundle: LiveAnalysisBundle;
}

export const HdbscanClusterVisual: React.FC<HdbscanClusterVisualProps> = ({ bundle }) => {
  const [viewMode, setViewMode] = useState<MapViewMode>('hdbscan');
  const [hdbScope, setHdbScope] = useState<HdbscanScope>('established');
  const [outcomeKey, setOutcomeKey] = useState<OutcomeCategoryKey>('total');
  const [selectedCommCode, setSelectedCommCode] = useState<string>('CAP');
  const [hoveredCommCode, setHoveredCommCode] = useState<string | null>(null);

  const commByCode = useMemo(() => {
    const map = new Map<string, CommunityRecord>();
    for (const c of bundle.communities) {
      map.set(c.commCode, c);
    }
    return map;
  }, [bundle.communities]);

  const activeLisaCounts = bundle.lisaSummary[outcomeKey] ?? {
    HH: 0,
    HL: 0,
    LH: 0,
    LL: 0,
    NS: 0,
  };

  const activeOutcomeLabel =
    OUTCOME_OPTIONS.find((o) => o.key === outcomeKey)?.label ?? 'Total Physical 311';

  const polygons: CalgaryFeatureCollection = useMemo(() => {
    const features: CalgaryMapFeature<CalgaryPolygonGeometry | CalgaryMultiPolygonGeometry>[] =
      bundle.communities.map((c) => {
        if (viewMode === 'hdbscan') {
          const inScope = hdbScope === 'citywide' || c.isEstablished;
          return {
            type: 'Feature',
            geometry: c.geometry,
            properties: {
              featureId: c.commCode,
              fillColor: !inScope ? '#1E293B' : c.isEstablished ? '#203956' : '#3E2B18',
              fillOpacity: !inScope ? 0.25 : 0.45,
              strokeColor: c.isEstablished ? 'rgba(96, 165, 250, 0.32)' : 'rgba(245, 158, 11, 0.35)',
              strokeWidth: 0.75,
            },
          };
        }

        if (!c.isEstablished) {
          return {
            type: 'Feature',
            geometry: c.geometry,
            properties: {
              featureId: c.commCode,
              fillColor: '#1E293B',
              fillOpacity: 0.28,
              strokeColor: 'rgba(100, 116, 139, 0.35)',
              strokeWidth: 0.55,
            },
          };
        }

        const quad = c.lisa[outcomeKey]?.q ?? 'NS';
        return {
          type: 'Feature',
          geometry: c.geometry,
          properties: {
            featureId: c.commCode,
            fillColor: LISA_COLORS[quad],
            fillOpacity: quad === 'NS' ? 0.42 : 0.82,
            strokeColor: 'rgba(15, 23, 42, 0.72)',
            strokeWidth: 0.8,
          },
        };
      });

    return { type: 'FeatureCollection', features };
  }, [bundle.communities, hdbScope, outcomeKey, viewMode]);

  const points: CalgaryPointCollection = useMemo(() => {
    if (viewMode !== 'hdbscan') {
      return { type: 'FeatureCollection', features: [] };
    }
    const filtered =
      hdbScope === 'established'
        ? bundle.hdbscanPoints.filter((p) => p.stratumGroup === 'established')
        : bundle.hdbscanPoints;

    return {
      type: 'FeatureCollection',
      features: filtered.map((pt) => {
        const clustered = hdbScope === 'established' ? pt.isClustered : pt.isCityClustered;
        const color = !clustered
          ? '#64748B'
          : pt.stratumGroup === 'established'
          ? '#84CC6C'
          : '#F59E0B';
        return {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [pt.lng, pt.lat],
          },
          properties: {
            pointId: pt.id,
            color,
            radius: clustered ? (pt.units >= 6 ? 3.9 : 2.9) : 2.1,
            opacity: clustered ? 0.88 : 0.45,
            strokeColor: '#0B1522',
          },
        };
      }),
    };
  }, [bundle.hdbscanPoints, hdbScope, viewMode]);

  const activeCommCode = hoveredCommCode || selectedCommCode;
  const activeComm = commByCode.get(activeCommCode);

  const commClusterStats = useMemo(() => {
    const map = new Map<string, { totalPts: number; clusteredPts: number; totalUnits: number }>();
    for (const pt of bundle.hdbscanPoints) {
      const cur = map.get(pt.commCode) || { totalPts: 0, clusteredPts: 0, totalUnits: 0 };
      cur.totalPts += 1;
      cur.totalUnits += pt.units;
      if (pt.stratumGroup === 'established' ? pt.isClustered : pt.isCityClustered) {
        cur.clusteredPts += 1;
      }
      map.set(pt.commCode, cur);
    }
    return map;
  }, [bundle.hdbscanPoints]);

  const activeClusterSummary = activeComm ? commClusterStats.get(activeComm.commCode) : undefined;

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex flex-wrap border border-[#2B4769] bg-[#0B1522] p-0.5"
            role="group"
            aria-label="Clustering layer mode"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'hdbscan'}
              onClick={() => setViewMode('hdbscan')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                viewMode === 'hdbscan'
                  ? 'bg-[#1B426E] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Parcel HDBSCAN Clusters
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'lisa'}
              onClick={() => setViewMode('lisa')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                viewMode === 'lisa'
                  ? 'bg-[#1B426E] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Bivariate Local Moran’s I (N = 176)
            </button>
          </div>

          {viewMode === 'hdbscan' && (
            <div
              className="inline-flex border border-[#2B4769] bg-[#0B1522] p-0.5"
              role="group"
              aria-label="HDBSCAN scope selector"
            >
              <button
                type="button"
                aria-pressed={hdbScope === 'established'}
                onClick={() => setHdbScope('established')}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  hdbScope === 'established'
                    ? 'bg-[#1B426E] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Established ({bundle.meta.hdbscanEstClusters})
              </button>
              <button
                type="button"
                aria-pressed={hdbScope === 'citywide'}
                onClick={() => setHdbScope('citywide')}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  hdbScope === 'citywide'
                    ? 'bg-[#1B426E] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Citywide ({bundle.meta.hdbscanCityClusters})
              </button>
            </div>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
          <span className="font-medium text-[#94A3B8] font-muted">311 Outcome:</span>
          <select
            value={outcomeKey}
            onChange={(e) => setOutcomeKey(e.target.value as OutcomeCategoryKey)}
            className="border border-[#2B4769] bg-[#0B1522] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC]"
          >
            {OUTCOME_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Map + Side Readout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="border border-[#233B57] bg-[#0D1A29] p-3">
            <CalgaryInteractiveMap
              data={polygons}
              points={points}
              bounds={bundle.meta.bounds}
              selectedId={selectedCommCode}
              onSelect={(fid) => setSelectedCommCode(fid)}
              onHoverChange={setHoveredCommCode}
              bottomLeftNote={
                viewMode === 'hdbscan'
                  ? `Parcel HDBSCAN (min=5) · ${
                      hdbScope === 'established' ? 'Established Communities' : 'All Residential'
                    }`
                  : `Bivariate LISA · ${activeOutcomeLabel}`
              }
              bottomRightNote="EPSG:32611 · Queen Contiguity"
              ariaLabel="Interactive Calgary map showing HDBSCAN parcel clusters and Bivariate Local Moran's I"
              renderTooltip={(fid) => {
                const c = commByCode.get(fid);
                if (!c) return null;
                const lisaInfo = c.lisa[outcomeKey];
                return (
                  <div>
                    <div className="font-semibold text-[#F8FAFC]">{c.name}</div>
                    <div className="text-[10px] text-[#94A3B8] font-muted">
                      {c.isRcgBlanket
                        ? 'Established Core R-CG'
                        : c.isEstablished
                        ? 'Established (Non-R-CG)'
                        : 'Greenfield R-G Suburb'}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#84CC6C] tabular-nums">
                      Density Units: {c.pwMmUnits} ({c.pwMmPer1k.toFixed(1)}/1k)
                    </div>
                    {viewMode === 'lisa' && c.isEstablished && lisaInfo && (
                      <div className="mt-0.5 font-mono text-[10px] text-[#CBD5E1] tabular-nums">
                        LISA: {lisaInfo.q} (p = {lisaInfo.p.toFixed(3)})
                      </div>
                    )}
                  </div>
                );
              }}
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#233B57] pt-2.5 text-xs text-[#E2E8F0]">
              {viewMode === 'hdbscan' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#84CC6C]" />
                    <span>Established Infill Cluster</span>
                  </span>
                  {hdbScope === 'citywide' && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                      <span>Greenfield R-G Cluster</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#64748B]" />
                    <span>Dispersed Build (Noise)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 border border-[#60A5FA]/40 bg-[#203956]" />
                    <span>Established District</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-3 w-3 border ${
                        hdbScope === 'citywide'
                          ? 'border-[#F59E0B]/40 bg-[#3E2B18]'
                          : 'border-[#64748B]/40 bg-[#1E293B]'
                      }`}
                    />
                    <span>Greenfield District{hdbScope === 'established' ? ' (Outside Scope)' : ''}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 border border-[#64748B] bg-[#18191B]" />
                    <span>Excluded Non-Residential</span>
                  </span>
                </>
              ) : (
                (['HH', 'HL', 'LH', 'LL', 'NS'] as LisaQuadrant[]).map((q) => (
                  <span key={q} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 border border-[#0B1522]"
                      style={{ backgroundColor: LISA_COLORS[q] }}
                    />
                    <span>
                      {q} ({activeLisaCounts[q]})
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-start gap-4 lg:col-span-5">
          {viewMode === 'hdbscan' ? (
            <div className="border border-[#233B57] bg-[#0D1A29] p-4">
              <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#84CC6C]">
                Density-Based Micro-Clustering
              </span>
              <h4 className="mt-1 font-serif text-base font-semibold text-[#F8FAFC]">
                HDBSCAN Parcel Concentration Summary
              </h4>
              <dl className="mt-3 space-y-2 border-t border-[#233B57] pt-3 font-mono text-xs tabular-nums">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#94A3B8]">Established Clusters (min = 5):</dt>
                  <dd className="shrink-0 whitespace-nowrap text-right font-semibold text-[#84CC6C]">
                    {bundle.meta.hdbscanEstClusters} ({bundle.meta.hdbscanEstClusteredUnitPct.toFixed(1)}% units)
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#94A3B8]">Established Post-Enactment Builds:</dt>
                  <dd className="shrink-0 whitespace-nowrap text-right text-[#F8FAFC]">
                    {bundle.meta.hdbscanEstPermits.toLocaleString()} permits ·{' '}
                    {bundle.meta.hdbscanEstUnits.toLocaleString()} units
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#94A3B8]">Citywide Residential Clusters:</dt>
                  <dd className="shrink-0 whitespace-nowrap text-right font-semibold text-[#F8FAFC]">
                    {bundle.meta.hdbscanCityClusters} ({bundle.meta.hdbscanCityClusteredUnitPct.toFixed(1)}% units)
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">
                Rather than slicing streets across fixed boundaries, HDBSCAN detects tight street-level pockets directly from parcel coordinates in UTM metres, revealing that over{' '}
                <strong className="text-[#F8FAFC]">
                  {bundle.meta.hdbscanEstClusteredUnitPct.toFixed(1)}%
                </strong>{' '}
                of completed density units in established neighborhoods fall inside localized clusters.
              </p>
            </div>
          ) : (
            <div className="border border-[#233B57] bg-[#0D1A29] p-4">
              <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#84CC6C]">
                Bivariate LISA (N = 176 Established)
              </span>
              <h4 className="mt-1 font-serif text-base font-semibold text-[#F8FAFC]">
                {activeOutcomeLabel}
              </h4>
              <dl className="mt-3 space-y-2 border-t border-[#233B57] pt-3 text-xs">
                {(['HH', 'HL', 'LH', 'LL'] as LisaQuadrant[]).map((q) => (
                  <div key={q} className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-2 text-[#CBD5E1]">
                      <span
                        className="h-2.5 w-2.5 shrink-0"
                        style={{ backgroundColor: LISA_COLORS[q] }}
                      />
                      <span>{LISA_LABELS[q]}</span>
                    </dt>
                    <dd className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {activeLisaCounts[q]}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">
                {outcomeKey === 'wrs_new_carts'
                  ? `Under WRS New Carts* (move-in positive control), ${activeLisaCounts.HH} High-High pockets emerge across active infill neighborhoods (Shaganappi, Rosscarrock, West Hillhurst, Richmond, Rosemont...) alongside ${activeLisaCounts.HL} High-Low outliers.`
                  : outcomeKey === 'wats_core'
                  ? `Under WATS Core pipes, ${activeLisaCounts.HH} High-High pockets appear (Wildwood, Taradale, Haysboro) alongside ${activeLisaCounts.HL} High-Low corridors (University District, Windsor Park) and ${activeLisaCounts.LH} Low-High aging-pipe areas.`
                  : outcomeKey === 'total'
                  ? `Under Total Physical 311, ${activeLisaCounts.HH} High-High communities (Panorama Hills, Bonavista Downs, Rutland Park, Taradale, Haysboro) contrast with ${activeLisaCounts.HL} High-Low resilient corridors (Banff Trail, Capitol Hill, Mount Pleasant...) absorbing high infill without elevated neighbor 311 calls.`
                  : outcomeKey === 'roads'
                  ? `Across Roads & Sidewalks, ${activeLisaCounts.HH} High-High pockets appear alongside ${activeLisaCounts.HL} High-Low infill corridors and ${activeLisaCounts.LH} Low-High aging-street areas.`
                  : outcomeKey === 'wrs_ex_new_carts'
                  ? `Across WRS Operational Waste, ${activeLisaCounts.HH} High-High pockets appear compared with ${activeLisaCounts.HL} High-Low corridors and ${activeLisaCounts.LH} Low-High districts.`
                  : `Across Parks & Trees, ${activeLisaCounts.HH} High-High pockets appear compared with ${activeLisaCounts.HL} High-Low corridors and ${activeLisaCounts.LH} Low-High districts.`}
              </p>
            </div>
          )}

          {/* Selected Community Inspector */}
          {activeComm && (
            <div className="border border-[#233B57] bg-[#0D1A29] p-4">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#233B57] pb-2">
                <div>
                  <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                    {activeComm.name}
                  </h4>
                  <p className="text-[11px] text-[#94A3B8] font-muted">
                    {activeComm.sector} ·{' '}
                    {activeComm.isRcgBlanket
                      ? `Core R-CG (${activeComm.pctRcg2026}%)`
                      : activeComm.isEstablished
                      ? 'Established (Non-R-CG)'
                      : `Greenfield (${activeComm.pctRg2026}% R-G)`}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#84CC6C]">
                  {activeComm.commCode} · {hoveredCommCode ? 'Hover' : 'Pinned'}
                </span>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#94A3B8] font-muted">Completed Density / 1k</dt>
                  <dd className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                    {activeComm.pwMmPer1k.toFixed(1)} ({activeComm.pwMmUnits} units)
                  </dd>
                </div>
                <div>
                  <dt className="text-[#94A3B8] font-muted">Clustered Builds</dt>
                  <dd className="font-mono text-[#E2E8F0] tabular-nums">
                    {activeClusterSummary
                      ? `${activeClusterSummary.clusteredPts}/${activeClusterSummary.totalPts} permits`
                      : '0 permits'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#94A3B8] font-muted">Median Age / Density</dt>
                  <dd className="font-mono text-[#E2E8F0] tabular-nums">
                    {activeComm.medianBuildAge} yrs · {activeComm.grossDensityPerHa.toFixed(1)}/ha
                  </dd>
                </div>
                <div>
                  <dt className="text-[#94A3B8] font-muted">Pre → Post {outcomeKey === 'wrs_new_carts' ? 'Carts' : '311'}</dt>
                  <dd className="font-mono text-[#E2E8F0] tabular-nums">
                    {activeComm.preRates[outcomeKey].toFixed(1)} →{' '}
                    {activeComm.postRates[outcomeKey].toFixed(1)}/1k
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
