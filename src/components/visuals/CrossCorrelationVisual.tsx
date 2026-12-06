import React, { useMemo, useState } from 'react';
import type {
  CommunityRecord,
  LiveAnalysisBundle,
  NonTotalOutcomeKey,
  OutcomeCategoryKey,
} from '../../types/research.ts';
import {
  CalgaryInteractiveMap,
  type CalgaryFeatureCollection,
  type CalgaryMapFeature,
  type CalgaryMultiPolygonGeometry,
  type CalgaryPolygonGeometry,
} from './CalgaryInteractiveMap.tsx';

const CCF_SERIES: Array<{
  key: NonTotalOutcomeKey;
  short: string;
  label: string;
  color: string;
  dashed?: boolean;
}> = [
  { key: 'wrs_new_carts', short: 'New Carts*', label: 'WRS New Carts (Move-In Control)', color: '#F59E0B' },
  { key: 'wats_core', short: 'WATS Core', label: 'WATS Core (Pipes / Sewer)', color: '#38BDF8' },
  { key: 'roads', short: 'Roads', label: 'Roads & Sidewalks', color: '#84CC6C', dashed: true },
  { key: 'wrs_ex_new_carts', short: 'WRS ex-Carts', label: 'WRS Operational Waste', color: '#C084FC', dashed: true },
  { key: 'trees', short: 'Trees', label: 'Parks & Trees', color: '#94A3B8', dashed: true },
];

const SPEARMAN_COLS: Array<{ key: OutcomeCategoryKey; short: string; label: string }> = [
  { key: 'total', short: 'Total', label: 'Total Physical 311' },
  { key: 'wats_core', short: 'WATS Core', label: 'WATS Core (Pipes/Sewer)' },
  { key: 'roads', short: 'Roads', label: 'Roads & Sidewalks' },
  { key: 'wrs_ex_new_carts', short: 'WRS ex-Carts', label: 'WRS Operational Waste' },
  { key: 'wrs_new_carts', short: 'New Carts*', label: 'WRS New Carts (Move-In Control)' },
  { key: 'trees', short: 'Trees', label: 'Parks & Trees' },
];

const LAGS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;

const getRColor = (r: number): string => {
  if (r >= 0.46) return '#EF4444';
  if (r >= 0.25) return '#F87171';
  if (r <= -0.46) return '#0284C7';
  if (r <= -0.25) return '#38BDF8';
  return '#475569';
};

const getROpacity = (r: number): number => {
  if (Math.abs(r) >= 0.46) return 0.85;
  if (Math.abs(r) >= 0.25) return 0.76;
  return 0.56;
};

const sigStars = (p: number): string => {
  if (p < 0.001) return '***';
  if (p < 0.01) return '**';
  if (p < 0.05) return '*';
  return '';
};

interface CrossCorrelationVisualProps {
  bundle: LiveAnalysisBundle;
  panel?: 'ccf' | 'spearman' | 'both';
}

export const CrossCorrelationVisual: React.FC<CrossCorrelationVisualProps> = ({
  bundle,
  panel = 'both',
}) => {
  const [selectedLag, setSelectedLag] = useState<number>(0);
  const [selectedAsset, setSelectedAsset] = useState<NonTotalOutcomeKey>('wrs_new_carts');
  const [hoveredCommCode, setHoveredCommCode] = useState<string | null>(null);
  const [selectedCommCode, setSelectedCommCode] = useState<string>('SHG');
  const [hoveredCell, setHoveredCell] = useState<{
    rowLabel: string;
    colLabel: string;
    rho: number;
    p: number;
  } | null>(null);

  const commByCode = useMemo(() => {
    const map = new Map<string, CommunityRecord>();
    for (const c of bundle.communities) {
      map.set(c.commCode, c);
    }
    return map;
  }, [bundle.communities]);

  const lagIdx = selectedLag + 4;

  const mapData: CalgaryFeatureCollection = useMemo(() => {
    const features: CalgaryMapFeature<CalgaryPolygonGeometry | CalgaryMultiPolygonGeometry>[] =
      bundle.communities.map((c) => {
        if (!c.isEstablished) {
          return {
            type: 'Feature',
            geometry: c.geometry,
            properties: {
              featureId: c.commCode,
              fillColor: '#1E293B',
              fillOpacity: 0.26,
              strokeColor: 'rgba(100, 116, 139, 0.35)',
              strokeWidth: 0.55,
            },
          };
        }
        const series = c.commLagR[selectedAsset];
        const rVal = series ? series[lagIdx] ?? 0 : 0;
        const isSig = Math.abs(rVal) >= 0.46;
        return {
          type: 'Feature',
          geometry: c.geometry,
          properties: {
            featureId: c.commCode,
            fillColor: getRColor(rVal),
            fillOpacity: getROpacity(rVal),
            strokeColor: isSig ? '#F8FAFC' : 'rgba(15, 23, 42, 0.72)',
            strokeWidth: isSig ? 1.15 : 0.7,
          },
        };
      });
    return { type: 'FeatureCollection', features };
  }, [bundle.communities, lagIdx, selectedAsset]);

  const activeComm = commByCode.get(hoveredCommCode || selectedCommCode);
  const activeSeriesMeta =
    CCF_SERIES.find((s) => s.key === selectedAsset) ?? CCF_SERIES[0];
  const activeAssetLabel = activeSeriesMeta.label;

  // Lag profile SVG geometry
  const yMin = -0.14;
  const yMax = 0.24;
  const plotL = 44;
  const plotR = 450;
  const plotT = 22;
  const plotB = 186;
  const mapX = (lag: number) => plotL + ((lag + 4) / 8) * (plotR - plotL);
  const mapY = (v: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, v));
    return plotB - ((clamped - yMin) / (yMax - yMin)) * (plotB - plotT);
  };

  const activeSeriesPts = bundle.ccfSeries[selectedAsset] ?? [];
  const activeRibbon = useMemo(() => {
    const upper = activeSeriesPts.map((pt) => `${mapX(pt.lag).toFixed(1)},${mapY(pt.ciHi).toFixed(1)}`);
    const lower = [...activeSeriesPts].reverse().map((pt) => `${mapX(pt.lag).toFixed(1)},${mapY(pt.ciLo).toFixed(1)}`);
    return [...upper, ...lower].join(' ');
  }, [activeSeriesPts]);

  const showCcf = panel === 'ccf' || panel === 'both';
  const showSpearman = panel === 'spearman' || panel === 'both';

  const SPEARMAN_ROW_LABELS: Record<string, string> = {
    mm_ground: 'Density Units (Primary)',
    rowhouse_th: 'Rowhouse & Townhouse',
    two_family: 'Two-Family Semi-Detached',
    suite_impr: 'Improvement Basement Suites',
    apartment: 'Apartments (Control)',
  };

  return (
    <div className="space-y-6">
      {showCcf && (
        <>
          {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div
          className="inline-flex flex-wrap border border-[#2B4769] bg-[#0B1522] p-0.5"
          role="group"
          aria-label="311 asset selector for community correlation map"
        >
          {CCF_SERIES.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={selectedAsset === s.key}
              onClick={() => setSelectedAsset(s.key)}
              className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                selectedAsset === s.key
                  ? 'bg-[#1B426E] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {s.short}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Select completion quarter lag">
          {LAGS.map((lag) => (
            <button
              key={lag}
              type="button"
              aria-pressed={selectedLag === lag}
              onClick={() => setSelectedLag(lag)}
              className={`border px-2 py-1 font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
                selectedLag === lag
                  ? 'border-[#84CC6C] bg-[#142840] font-semibold text-[#84CC6C]'
                  : 'border-[#2B4769] bg-[#0B1522] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {lag > 0 ? `+${lag}Q` : `${lag}Q`}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Community CCF Map + Lag Profile Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <div className="border border-[#233B57] bg-[#0D1A29] p-3">
            <CalgaryInteractiveMap
              data={mapData}
              bounds={bundle.meta.bounds}
              selectedId={selectedCommCode}
              onSelect={(fid) => setSelectedCommCode(fid)}
              onHoverChange={setHoveredCommCode}
              bottomLeftNote={`${activeAssetLabel} · Lag ${selectedLag > 0 ? `+${selectedLag}Q` : `${selectedLag}Q`}`}
              bottomRightNote="Detrended Community Pairs (2022 Q1–2026 Q3)"
              ariaLabel="Interactive Calgary Community District cross-correlation map"
              renderTooltip={(fid) => {
                const c = commByCode.get(fid);
                if (!c) return null;
                if (!c.isEstablished) {
                  return (
                    <div>
                      <div className="font-semibold text-[#F8FAFC]">{c.name}</div>
                      <div className="text-[10px] text-[#94A3B8] font-muted">
                        Greenfield (Excluded from Established N = {bundle.meta.establishedCount} CCF)
                      </div>
                    </div>
                  );
                }
                const rVal = c.commLagR[selectedAsset]?.[lagIdx] ?? 0;
                return (
                  <div>
                    <div className="font-semibold text-[#F8FAFC]">{c.name}</div>
                    <div className="text-[10px] text-[#94A3B8] font-muted">{c.sector}</div>
                    <div className="mt-1 font-mono text-[10px] text-[#84CC6C] tabular-nums">
                      r = {rVal >= 0 ? `+${rVal.toFixed(3)}` : rVal.toFixed(3)} at Lag{' '}
                      {selectedLag > 0 ? `+${selectedLag}Q` : `${selectedLag}Q`}
                    </div>
                  </div>
                );
              }}
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#233B57] pt-2.5 text-xs text-[#E2E8F0]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 bg-[#EF4444]" />
                <span>r ≥ +0.46 (p &lt; 0.05)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 bg-[#F87171]" />
                <span>+0.25 to +0.45</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 bg-[#475569]" />
                <span>−0.24 to +0.24</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 bg-[#38BDF8]" />
                <span>−0.45 to −0.25</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 bg-[#0284C7]" />
                <span>r ≤ −0.46 (p &lt; 0.05)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 border border-[#64748B]/40 bg-[#1E293B]" />
                <span>Greenfield (Excluded)</span>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#94A3B8] font-muted">
              Single-district 19-quarter correlations (|r| ≥ 0.46 for p &lt; 0.05) swing wider due to local quarter-to-quarter variance than the 176-community average curve (+0.074 at Lag 0Q).
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-start gap-4 lg:col-span-6">
          <div className="border border-[#233B57] bg-[#0D1A29] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                Completion-Infrastructure Lag Profile (−4Q to +4Q)
              </h4>
              <span className="font-mono text-[11px] text-[#94A3B8]">
                Established N = {bundle.meta.establishedCount} · Active 95% CI Ribbon
              </span>
            </div>

            <svg
              viewBox="0 0 470 220"
              className="mt-2 h-auto w-full"
              role="img"
              aria-label="Completion-infrastructure quarterly cross-correlation from lag -4Q to +4Q"
            >
              <rect x={plotL} y={plotT} width={mapX(0) - plotL} height={plotB - plotT} fill="#0B1522" />
              <rect x={mapX(0)} y={plotT} width={plotR - mapX(0)} height={plotB - plotT} fill="#101E30" />

              <text x={(plotL + mapX(0)) / 2} y={34} textAnchor="middle" className="fill-[#94A3B8] font-mono text-[8.5px]">
                Pre-Completion (Construction)
              </text>
              <text x={(mapX(0) + plotR) / 2} y={34} textAnchor="middle" className="fill-[#84CC6C] font-mono text-[8.5px]">
                Move-In &amp; Occupancy (Lag ≥ 0Q)
              </text>

              {[-0.1, 0.0, 0.1, 0.2].map((v) => (
                <g key={v}>
                  <line
                    x1={plotL}
                    y1={mapY(v)}
                    x2={plotR}
                    y2={mapY(v)}
                    stroke={v === 0 ? '#64748B' : '#1E334D'}
                    strokeWidth={v === 0 ? 1.1 : 0.8}
                    strokeDasharray={v === 0 ? '3 3' : undefined}
                  />
                  <text x={plotL - 6} y={mapY(v) + 3} textAnchor="end" className="fill-[#94A3B8] font-mono text-[9px]">
                    {v.toFixed(1)}
                  </text>
                </g>
              ))}

              <polygon points={activeRibbon} fill={activeSeriesMeta.color} fillOpacity={0.18} />

              <line x1={mapX(0)} y1={plotT} x2={mapX(0)} y2={plotB} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="2 2" />
              <line x1={mapX(selectedLag)} y1={plotT} x2={mapX(selectedLag)} y2={plotB} stroke="#84CC6C" strokeWidth={1.3} />

              {CCF_SERIES.map((s) => {
                const pts = bundle.ccfSeries[s.key];
                const dStr = pts.map((pt) => `${mapX(pt.lag).toFixed(1)},${mapY(pt.r).toFixed(1)}`).join(' ');
                const active = s.key === selectedAsset;
                return (
                  <g key={s.key}>
                    <polyline
                      fill="none"
                      stroke={s.color}
                      strokeOpacity={active ? 1 : 0.55}
                      strokeWidth={active ? 2.6 : 1.5}
                      strokeDasharray={s.dashed ? '4 2' : undefined}
                      points={dStr}
                    />
                    {pts.map((pt) => (
                      <circle
                        key={pt.lag}
                        cx={mapX(pt.lag)}
                        cy={mapY(pt.r)}
                        r={pt.lag === selectedLag && active ? 4.2 : 2.4}
                        fill={s.color}
                        stroke="#0D1A29"
                        strokeWidth={0.8}
                        className="cursor-pointer"
                        onClick={() => setSelectedLag(pt.lag)}
                      />
                    ))}
                  </g>
                );
              })}

              {LAGS.map((lag) => (
                <text
                  key={lag}
                  x={mapX(lag)}
                  y={plotB + 15}
                  textAnchor="middle"
                  className={`cursor-pointer font-mono text-[9px] ${
                    lag === selectedLag ? 'fill-[#84CC6C] font-semibold' : 'fill-[#94A3B8]'
                  }`}
                  onClick={() => setSelectedLag(lag)}
                >
                  {lag > 0 ? `+${lag}Q` : `${lag}Q`}
                </text>
              ))}
              <text x={(plotL + plotR) / 2} y={214} textAnchor="middle" className="fill-[#94A3B8] text-[9.5px]">
                Quarter Offset Relative to Building Completion (0Q = Completion Quarter)
              </text>
            </svg>

            <div className="mt-2 flex items-center gap-2 text-[11px] text-[#94A3B8] font-muted">
              <span
                className="inline-block h-2.5 w-5 border border-white/20"
                style={{ backgroundColor: activeSeriesMeta.color, opacity: 0.35 }}
              />
              <span>Shaded ribbon: 95% confidence interval for {activeSeriesMeta.short}</span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#233B57] pt-3 text-xs sm:grid-cols-3">
              {CCF_SERIES.map((s) => {
                const pt = bundle.ccfSeries[s.key].find((x) => x.lag === selectedLag);
                if (!pt) return null;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSelectedAsset(s.key)}
                    className={`flex items-center justify-between border px-2 py-1 text-left cursor-pointer ${
                      selectedAsset === s.key
                        ? 'border-[#3B6B9B] bg-[#142840]'
                        : 'border-[#20354F] bg-[#0B1522]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                      <span className="h-2 w-2 shrink-0" style={{ backgroundColor: s.color }} />
                      <span>{s.short}</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        pt.p < 0.05 ? 'font-semibold text-[#84CC6C]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {pt.r >= 0 ? `+${pt.r.toFixed(3)}` : pt.r.toFixed(3)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeComm && (
            <div className="border border-[#233B57] bg-[#0D1A29] p-3.5 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-sm font-semibold text-[#F8FAFC]">
                  {activeComm.name} ({activeComm.sector})
                </span>
                <span className="font-mono text-[11px] text-[#84CC6C] tabular-nums">
                  {activeComm.commCode} · Density {activeComm.pwMmPer1k.toFixed(1)}/1k
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#CBD5E1] tabular-nums">
                {activeComm.isEstablished
                  ? `${activeAssetLabel} lag ${selectedLag > 0 ? `+${selectedLag}Q` : `${selectedLag}Q`}: r = ${
                      ((activeComm.commLagR[selectedAsset]?.[lagIdx] ?? 0) >= 0 ? '+' : '') +
                      (activeComm.commLagR[selectedAsset]?.[lagIdx] ?? 0).toFixed(3)
                    }`
                  : `Greenfield subdivision (excluded from Established N = ${bundle.meta.establishedCount} CCF)`}
              </p>
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {showSpearman && (
      <div className={panel === 'both' ? 'border border-[#233B57] bg-[#0D1A29] p-4' : 'bg-[#0D1A29] p-1'}>
        {panel === 'both' && (
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
              Partial Spearman Rank Correlation by Housing Typology &amp; 311 Category (Established N = {bundle.meta.establishedCount})
            </h4>
            <span className="font-mono text-[11px] text-[#94A3B8]">
              Controls: Median Age, Gross Density, Pre-Policy 311 Rate
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#254E7A] bg-[#142840] text-[#CBD5E1]">
                <th className="px-3 py-2 text-left font-medium">Completed Housing Typology (per 1k)</th>
                {SPEARMAN_COLS.map((c) => (
                  <th
                    key={c.key}
                    className={`px-2 py-2 text-center font-medium ${
                      c.key === 'wrs_new_carts' ? 'bg-[#3A2B14] text-[#FDE68A]' : ''
                    }`}
                  >
                    {c.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#20354F]">
              {bundle.partialSpearman.map((row) => {
                const displayRowLabel = SPEARMAN_ROW_LABELS[row.key] ?? row.label;
                return (
                <tr key={row.key} className="bg-[#0B1522]">
                  <td className="px-3 py-2 font-medium text-[#F1F5F9]">{displayRowLabel}</td>
                  {SPEARMAN_COLS.map((c) => {
                    const cell = row.cells[c.key];
                    const isPos = cell.rho > 0;
                    const isCarts = c.key === 'wrs_new_carts';
                    let cellBg = 'bg-[#0B1522] text-[#94A3B8]';
                    if (cell.p < 0.001) {
                      cellBg = isPos
                        ? isCarts
                          ? 'bg-[#92400E]/60 font-semibold text-[#FDE68A]'
                          : 'bg-[#991B1B]/60 font-semibold text-[#FECACA]'
                        : 'bg-[#075985]/65 font-semibold text-[#BAE6FD]';
                    } else if (cell.p < 0.01) {
                      cellBg = isPos
                        ? isCarts
                          ? 'bg-[#92400E]/42 font-semibold text-[#FCD34D]'
                          : 'bg-[#991B1B]/40 font-semibold text-[#FCA5A5]'
                        : 'bg-[#075985]/45 font-semibold text-[#7DD3FC]';
                    } else if (cell.p < 0.05) {
                      cellBg = isPos
                        ? isCarts
                          ? 'bg-[#92400E]/25 font-semibold text-[#FBBF24]'
                          : 'bg-[#991B1B]/25 font-semibold text-[#FCA5A5]'
                        : 'bg-[#075985]/28 font-semibold text-[#7DD3FC]';
                    }
                    return (
                      <td
                        key={c.key}
                        onMouseEnter={() =>
                          setHoveredCell({
                            rowLabel: displayRowLabel,
                            colLabel: c.label,
                            rho: cell.rho,
                            p: cell.p,
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className={`border border-[#1E334D] px-2 py-2 text-center font-mono tabular-nums transition-colors ${
                          isCarts ? 'border-x-[#F59E0B]/40' : ''
                        } ${cellBg}`}
                      >
                        {cell.rho >= 0 ? `+${cell.rho.toFixed(3)}` : cell.rho.toFixed(3)}
                        {sigStars(cell.p)}
                      </td>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8] font-muted">
          <span>
            {hoveredCell
              ? `${hoveredCell.rowLabel} × ${hoveredCell.colLabel}: ρs = ${
                  hoveredCell.rho >= 0 ? '+' : ''
                }${hoveredCell.rho.toFixed(3)} (${hoveredCell.p < 0.001 ? 'p < 0.001' : `p = ${hoveredCell.p.toFixed(3)}`})`
              : 'Hover any cell for exact rank correlation and two-sided p-value.'}
          </span>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#075985]/65 border border-[#1E334D]" />
              <span>−***</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#075985]/28 border border-[#1E334D]" />
              <span>−*</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#0B1522] border border-[#1E334D]" />
              <span>NS</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#991B1B]/25 border border-[#1E334D]" />
              <span>+*</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#991B1B]/60 border border-[#1E334D]" />
              <span>+*** (Fixed)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 bg-[#92400E]/60 border border-[#F59E0B]/40" />
              <span>+*** (New Carts*)</span>
            </span>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
