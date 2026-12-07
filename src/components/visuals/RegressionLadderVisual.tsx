import React, { useCallback, useMemo, useState } from 'react';
import type {
  CommunityRecord,
  LiveAnalysisBundle,
  OutcomeCategoryKey,
} from '../../types/research.ts';
import {
  CalgaryInteractiveMap,
  type CalgaryFeatureCollection,
  type CalgaryMapFeature,
  type CalgaryMultiPolygonGeometry,
  type CalgaryPolygonGeometry,
} from './CalgaryInteractiveMap.tsx';

export type Visual4Stratum =
  | 'established176'
  | 'establishedRcg146'
  | 'allClean212'
  | 'greenfield36';
type GwrMapLayer = 'localBeta' | 'localR2' | 'olsResid' | 'gwrResid';

const OUTCOME_OPTIONS: Array<{ key: OutcomeCategoryKey; short: string; label: string; isControl?: boolean }> = [
  { key: 'total', short: 'Total 311', label: 'Total Physical 311' },
  { key: 'wrs_new_carts', short: 'WRS New Carts*', label: 'WRS New Carts (Move-In*)', isControl: true },
  { key: 'wats_core', short: 'WATS Core', label: 'WATS Core (Pipes/Sewer)' },
  { key: 'roads', short: 'Roads', label: 'Roads & Sidewalks' },
  { key: 'wrs_ex_new_carts', short: 'WRS ex-Carts', label: 'WRS Operational Waste' },
  { key: 'trees', short: 'Trees', label: 'Parks & Trees' },
];

const formatSigned = (val: number, decimals = 3): string =>
  `${val >= 0 ? '+' : '-'}${Math.abs(val).toFixed(decimals)}`;

const formatPEq = (p: number): string => (p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`);

interface RegressionLadderVisualProps {
  bundle: LiveAnalysisBundle;
  stratum?: Visual4Stratum;
  onStratumChange?: (s: Visual4Stratum) => void;
  outcome?: OutcomeCategoryKey;
  onOutcomeChange?: (o: OutcomeCategoryKey) => void;
}

export const RegressionLadderVisual: React.FC<RegressionLadderVisualProps> = ({
  bundle,
  stratum: controlledStratum,
  onStratumChange,
  outcome: controlledOutcome,
  onOutcomeChange,
}) => {
  const [internalStratum, setInternalStratum] = useState<Visual4Stratum>('established176');
  const [internalOutcome, setInternalOutcome] = useState<OutcomeCategoryKey>('total');
  const [mapLayer, setMapLayer] = useState<GwrMapLayer>('localBeta');
  const [hoveredCommCode, setHoveredCommCode] = useState<string | null>(null);
  const [selectedCommCode, setSelectedCommCode] = useState<string>('CAP');

  const stratum = controlledStratum ?? internalStratum;
  const setStratum = (s: Visual4Stratum) => {
    setInternalStratum(s);
    onStratumChange?.(s);
  };
  const outcome = controlledOutcome ?? internalOutcome;
  const setOutcome = (o: OutcomeCategoryKey) => {
    setInternalOutcome(o);
    onOutcomeChange?.(o);
  };

  const regEntry = bundle.regressions[stratum][outcome];
  const gwrSummary = regEntry.gwr;
  const activeOutcomeMeta = OUTCOME_OPTIONS.find((o) => o.key === outcome)!;

  const commByCode = useMemo(() => {
    const map = new Map<string, CommunityRecord>();
    for (const c of bundle.communities) {
      map.set(c.commCode, c);
    }
    return map;
  }, [bundle.communities]);

  const inStratum = useCallback(
    (c: CommunityRecord): boolean => {
      if (stratum === 'established176') return c.isEstablished;
      if (stratum === 'establishedRcg146') return c.isRcgBlanket;
      if (stratum === 'allClean212') return c.isClean;
      return !c.isEstablished && c.isClean;
    },
    [stratum]
  );

  const getGwrRecord = useCallback(
    (c: CommunityRecord) => {
      if (stratum === 'established176') return c.gwrEst[outcome];
      if (stratum === 'establishedRcg146') return c.gwrRcg?.[outcome];
      if (stratum === 'allClean212') return c.gwrAll[outcome];
      return undefined;
    },
    [outcome, stratum]
  );

  const handleSelectComm = useCallback((fid: string) => setSelectedCommCode(fid), []);

  const renderTooltip = useCallback(
    (fid: string) => {
      const c = commByCode.get(fid);
      if (!c) return null;
      const g = getGwrRecord(c);
      return (
        <div>
          <div className="font-semibold text-[#F8FAFC]">{c.name}</div>
          <div className="text-[10px] text-[#94A3B8] font-muted">
            {c.isEstablished ? 'Established' : 'Greenfield R-G'} · {c.pwMmPer1k.toFixed(1)} Density/1k
          </div>
          {g && (
            <div className="mt-1 font-mono text-[10px] text-[#84CC6C] tabular-nums">
              Local β₁: {formatSigned(g.localBetaMm, 3)} · R²: {(g.localR2 * 100).toFixed(1)}%
            </div>
          )}
        </div>
      );
    },
    [commByCode, getGwrRecord]
  );

  const mapData: CalgaryFeatureCollection = useMemo(() => {
    const features: CalgaryMapFeature<CalgaryPolygonGeometry | CalgaryMultiPolygonGeometry>[] =
      bundle.communities.map((c) => {
        if (!inStratum(c)) {
          return {
            type: 'Feature',
            geometry: c.geometry,
            properties: {
              featureId: c.commCode,
              fillColor: '#1E293B',
              fillOpacity: 0.25,
              strokeColor: 'rgba(100, 116, 139, 0.35)',
              strokeWidth: 0.5,
            },
          };
        }

        const g = getGwrRecord(c);
        let fillColor = '#475569';
        let fillOpacity = 0.72;

        if (!g) {
          // Greenfield R-G contrast stratum fallback: shade by Density completion intensity
          if (c.pwMmPer1k >= 60) {
            fillColor = '#EF4444';
            fillOpacity = 0.84;
          } else if (c.pwMmPer1k >= 20) {
            fillColor = '#F87171';
            fillOpacity = 0.76;
          } else {
            fillColor = '#38BDF8';
            fillOpacity = 0.68;
          }
        } else if (mapLayer === 'localBeta') {
          if (g.localBetaMm >= 0.20) {
            fillColor = '#EF4444';
            fillOpacity = 0.86;
          } else if (g.localBetaMm >= 0.08) {
            fillColor = '#F87171';
            fillOpacity = 0.78;
          } else if (g.localBetaMm >= -0.07) {
            fillColor = '#475569';
            fillOpacity = 0.65;
          } else {
            fillColor = '#38BDF8';
            fillOpacity = 0.74;
          }
        } else if (mapLayer === 'localR2') {
          if (g.localR2 >= 0.90) {
            fillColor = '#F87171';
            fillOpacity = 0.82;
          } else if (g.localR2 >= 0.75) {
            fillColor = '#475569';
            fillOpacity = 0.72;
          } else {
            fillColor = '#38BDF8';
            fillOpacity = 0.70;
          }
        } else {
          const resid = mapLayer === 'olsResid' ? g.olsStdResid : g.gwrStdResid;
          if (resid >= 1.5) fillColor = '#EF4444';
          else if (resid >= 0.5) fillColor = '#F87171';
          else if (resid <= -1.5) fillColor = '#0284C7';
          else if (resid <= -0.5) fillColor = '#38BDF8';
          else fillColor = '#475569';
          fillOpacity = Math.abs(resid) >= 0.5 ? 0.82 : 0.52;
        }

        return {
          type: 'Feature',
          geometry: c.geometry,
          properties: {
            featureId: c.commCode,
            fillColor,
            fillOpacity,
            strokeColor: 'rgba(15, 23, 42, 0.72)',
            strokeWidth: 0.75,
          },
        };
      });

    return { type: 'FeatureCollection', features };
  }, [bundle.communities, getGwrRecord, inStratum, mapLayer]);

  const activeComm = commByCode.get(hoveredCommCode || selectedCommCode);
  const activeGwr = activeComm ? getGwrRecord(activeComm) : undefined;
  const activeLagPct = Math.round(((regEntry.bivariate.betaMm - regEntry.sem.betaMm) / Math.max(0.01, Math.abs(regEntry.bivariate.betaMm))) * 100);

  return (
    <div className="space-y-6">
      {/* Stratum & 311 Outcome Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div
          className="inline-flex flex-wrap border border-[#2B4769] bg-[#0B1522] p-0.5"
          role="group"
          aria-label="Community stratum toggle"
        >
          <button
            type="button"
            aria-pressed={stratum === 'established176'}
            onClick={() => setStratum('established176')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              stratum === 'established176'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Established (N = {bundle.meta.establishedCount})
          </button>
          <button
            type="button"
            aria-pressed={stratum === 'establishedRcg146'}
            onClick={() => setStratum('establishedRcg146')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              stratum === 'establishedRcg146'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Strict R-CG (N = {bundle.meta.establishedRcgCount})
          </button>
          <button
            type="button"
            aria-pressed={stratum === 'allClean212'}
            onClick={() => setStratum('allClean212')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              stratum === 'allClean212'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            All (N = {bundle.meta.allCleanCount})
          </button>
          <button
            type="button"
            aria-pressed={stratum === 'greenfield36'}
            onClick={() => setStratum('greenfield36')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              stratum === 'greenfield36'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Greenfield R-G (N = {bundle.meta.greenfieldCleanCount})
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
          <span className="font-medium text-[#94A3B8] font-muted">311 Outcome:</span>
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as OutcomeCategoryKey)}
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

      {/* Map + Stepwise Slope Comparison */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="border border-[#233B57] bg-[#0D1A29] p-3">
            {stratum !== 'greenfield36' && (
              <div
                className="mb-2.5 flex flex-wrap border border-[#2B4769] bg-[#0B1522] p-0.5"
                role="group"
                aria-label="Map layer selector"
              >
                {[
                  { key: 'localBeta', label: 'Local Infill Slope (β₁)' },
                  { key: 'localR2', label: 'Local Fit (R²)' },
                  { key: 'olsResid', label: 'OLS Residuals' },
                  { key: 'gwrResid', label: 'GWR Residuals' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={mapLayer === opt.key}
                    onClick={() => setMapLayer(opt.key as GwrMapLayer)}
                    className={`flex-1 px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      mapLayer === opt.key
                        ? 'bg-[#1B426E] text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <CalgaryInteractiveMap
              data={mapData}
              bounds={bundle.meta.bounds}
              selectedId={selectedCommCode}
              onSelect={handleSelectComm}
              onHoverChange={setHoveredCommCode}
              bottomLeftNote={`${activeOutcomeMeta.label} · N = ${regEntry.n}`}
              bottomRightNote={
                gwrSummary
                  ? `GWR Bandwidth: ${gwrSummary.bandwidth} neighbors`
                  : 'kNN-6 · GWR omitted (N < 40)'
              }
              ariaLabel="Interactive Calgary Community District ANCOVA and GWR map"
              renderTooltip={renderTooltip}
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#233B57] pt-2.5 text-xs text-[#E2E8F0]">
              {stratum === 'greenfield36' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#EF4444]" />
                    <span>≥ 60 Density/1k</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#F87171]" />
                    <span>20–59 Density/1k</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#38BDF8]" />
                    <span>&lt; 20 Density/1k</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 border border-[#64748B]/40 bg-[#1E293B]" />
                    <span>Outside Stratum</span>
                  </span>
                </>
              ) : mapLayer === 'localBeta' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#EF4444]" />
                    <span>β₁ ≥ +0.20</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#F87171]" />
                    <span>+0.08 to +0.19</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#475569]" />
                    <span>−0.07 to +0.07</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#38BDF8]" />
                    <span>Negative (&lt; −0.07)</span>
                  </span>
                </>
              ) : mapLayer === 'localR2' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#F87171]" />
                    <span>High Local Fit (R² ≥ 90%)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#475569]" />
                    <span>Moderate Fit (75–89%)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#38BDF8]" />
                    <span>Lower Fit (&lt; 75%)</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#EF4444]" />
                    <span>≥ +1.5 SD</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#F87171]" />
                    <span>+0.5 to +1.49 SD</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#475569]" />
                    <span>Within ±0.5 SD</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#38BDF8]" />
                    <span>−1.49 to −0.5 SD</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 bg-[#0284C7]" />
                    <span>≤ −1.5 SD</span>
                  </span>
                </>
              )}
            </div>
            {stratum === 'greenfield36' && (
              <p className="mt-2 text-[11px] text-[#94A3B8] font-muted">
                Local GWR mapping and the GWR table row are omitted for Greenfield R-G because N = {regEntry.n} sits below the adaptive neighbor minimum bandwidth (k = 40); shading displays Density units/1k alongside global OLS and SEM results.
              </p>
            )}
            {mapLayer === 'localBeta' &&
              stratum !== 'greenfield36' &&
              gwrSummary &&
              gwrSummary.betaMmMin >= -0.07 &&
              gwrSummary.betaMmMax <= 0.07 && (
                <p className="mt-2 text-[11px] text-[#94A3B8] font-muted">
                  All {regEntry.n} communities fall inside the neutral near-zero band ({formatSigned(gwrSummary.betaMmMin, 3)} to {formatSigned(gwrSummary.betaMmMax, 3)}), visually confirming a flat null response across the city. Switch to <strong className="text-[#CBD5E1]">WRS New Carts*</strong> or <strong className="text-[#CBD5E1]">Strict R-CG WATS Core</strong> to inspect active spatial gradients.
                </p>
              )}
          </div>
        </div>

        {/* Right Panel: Community Inspector + Stepwise Reduction + 6-Outcome Comparison */}
        <div className="flex flex-col justify-start gap-4 lg:col-span-5">
          {/* Community Inspector */}
          {activeComm && (
            <div className="border border-[#233B57] bg-[#0D1A29] p-4 text-xs">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#233B57] pb-2">
                <div>
                  <h4 className="font-serif text-sm font-semibold text-[#F8FAFC]">
                    {activeComm.name} ({activeComm.sector})
                  </h4>
                  <span className="text-[11px] text-[#94A3B8] font-muted">
                    {activeComm.isRcgBlanket ? 'Established R-CG' : activeComm.isEstablished ? 'Established Other' : 'Greenfield R-G'} ·{' '}
                    {activeComm.pwMmPer1k.toFixed(1)} Density/1k · {activeComm.grossDensityPerHa.toFixed(1)}/ha
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#84CC6C]">
                  {activeComm.commCode}
                </span>
              </div>
              {activeGwr ? (
                <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <span className="block text-[#94A3B8]">Local β₁</span>
                    <span className="font-semibold text-[#F8FAFC]">{formatSigned(activeGwr.localBetaMm, 3)}</span>
                  </div>
                  <div>
                    <span className="block text-[#94A3B8]">Local R²</span>
                    <span className="font-semibold text-[#60A5FA]">{(activeGwr.localR2 * 100).toFixed(1)}%</span>
                  </div>
                  <div>
                    <span className="block text-[#94A3B8]">GWR Resid</span>
                    <span className="text-[#CBD5E1]">{formatSigned(activeGwr.gwrStdResid, 2)} SD</span>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[#94A3B8] font-muted">
                  Pre → Post {activeOutcomeMeta.short}: {activeComm.preRates[outcome].toFixed(1)} →{' '}
                  {activeComm.postRates[outcome].toFixed(1)} / 1k / yr
                </p>
              )}
            </div>
          )}

          {/* Stepwise Infill Slope Comparison */}
          <div className="border border-[#233B57] bg-[#0D1A29] p-4">
            <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#84CC6C]">
              Stepwise ANCOVA Comparison ({activeOutcomeMeta.short})
            </span>
            <p className="mt-1 text-xs text-[#94A3B8] font-muted">
              {outcome === 'wrs_new_carts'
                ? 'Positive control: household move-ins drive an unmistakable jump in new-cart delivery requests even after all baseline and spatial controls.'
                : stratum === 'establishedRcg146' && outcome === 'wats_core'
                ? 'Strict R-CG blanket stratum (N = 146): WATS Core shows a modest positive signal (SEM β₁ = +0.103, p = 0.006), while Total 311, Roads, Operational Waste, and Trees remain non-significant.'
                : stratum === 'allClean212' && (outcome === 'wats_core' || outcome === 'roads')
                ? 'All residential pool (N = 212): pooling developing suburban Greenfield subdivisions with Established communities yields modest suburban signals on WATS Core (+0.075, p = 0.010) and Roads (+0.075, p = 0.016).'
                : stratum === 'greenfield36'
                ? 'Small-N Greenfield stratum (N = 36 < GWR bandwidth minimum k = 40, Max VIF = 4.91): controlled SEM slopes remain noisy and statistically non-significant across outcomes.'
                : `Effect of completed Density units on ${activeOutcomeMeta.label} before vs. after controlling for baseline demand and urban form.`}
            </p>

            <div className="mt-3 space-y-2 border-t border-[#233B57] pt-3 font-mono text-xs tabular-nums">
              {[
                { label: '1. Raw Bivariate (No Controls)', beta: regEntry.bivariate.betaMm, p: regEntry.bivariate.pMm, r2: regEntry.bivariate.adjR2 },
                { label: '2. + Age, Density, Suites, Apts', beta: regEntry.controlsOnly.betaMm, p: regEntry.controlsOnly.pMm, r2: regEntry.controlsOnly.adjR2 },
                { label: '3. + Pre-Policy 311 (ANCOVA OLS)', beta: regEntry.ols.betaMm, p: regEntry.ols.pMm, r2: regEntry.ols.adjR2 },
                { label: '4. Spatial Error ANCOVA (SEM)', beta: regEntry.sem.betaMm, p: regEntry.sem.pMm, r2: regEntry.sem.adjR2 },
              ].map((step) => {
                const sig = step.p < 0.05;
                return (
                  <div key={step.label} className="flex items-center justify-between gap-2">
                    <span className="text-[#CBD5E1]">{step.label}</span>
                    <span
                      className={`shrink-0 whitespace-nowrap text-right ${
                        sig ? 'font-semibold text-[#F59E0B]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {formatSigned(step.beta, 3)} ({formatPEq(step.p)})
                    </span>
                  </div>
                );
              })}
            </div>
            {regEntry.bivariate.betaMm > 0.1 && outcome !== 'wrs_new_carts' && activeLagPct > 0 && (
              <p className="mt-2.5 text-[11px] text-[#94A3B8] font-muted">
                {activeLagPct >= 100 ? (
                  'Holding pre-policy demand and neighborhood traits constant reduces the raw slope to statistical noise (>99% attenuation).'
                ) : (
                  <>
                    Holding pre-policy demand and neighborhood traits constant reduces the raw slope by{' '}
                    <strong className="text-[#F8FAFC]">{activeLagPct}%</strong>.
                  </>
                )}
              </p>
            )}
          </div>

          {/* Disaggregated 6-Outcome SEM Comparison */}
          <div className="border border-[#233B57] bg-[#0D1A29] p-4">
            <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#84CC6C]">
              All 6 Outcomes Under Spatial Error (SEM)
            </span>
            <div className="mt-2.5 space-y-2 border-t border-[#233B57] pt-2.5">
              {OUTCOME_OPTIONS.map((opt) => {
                const sem = bundle.regressions[stratum][opt.key].sem;
                const barW = Math.min(100, Math.abs(sem.betaMm) * 260);
                const sig = sem.pMm < 0.05;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setOutcome(opt.key)}
                    className={`block w-full text-left px-2 py-1 border transition-colors cursor-pointer ${
                      outcome === opt.key
                        ? 'border-[#3B6B9B] bg-[#142840]'
                        : 'border-transparent hover:bg-[#101E30]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={opt.isControl ? 'font-semibold text-[#FDE68A]' : 'text-[#E2E8F0]'}>
                        {opt.short}
                      </span>
                      <span
                        className={`shrink-0 whitespace-nowrap text-right font-mono text-[11px] tabular-nums ${
                          sig ? 'font-semibold text-[#F59E0B]' : 'text-[#94A3B8]'
                        }`}
                      >
                        β₁ = {formatSigned(sem.betaMm, 3)} ({formatPEq(sem.pMm)})
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full bg-[#101E30]">
                      <div
                        className={`h-full ${sig ? 'bg-[#F59E0B]' : 'bg-[#5B7796]'}`}
                        style={{ width: `${Math.max(3, barW)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Model Fit Table (OLS -> SEM -> GWR) */}
      <div className="overflow-x-auto border border-[#233B57] bg-[#0D1A29]">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#254E7A] bg-[#142840] text-[#CBD5E1]">
              <th className="px-3 py-2.5 font-medium">Model Stage ({activeOutcomeMeta.short})</th>
              <th className="px-3 py-2.5 font-medium text-right">Density Units (β₁)</th>
              <th className="px-3 py-2.5 font-medium text-right">Pre-311 (β₄)</th>
              <th className="px-3 py-2.5 font-medium text-right">Age / Density</th>
              <th className="px-3 py-2.5 font-medium text-right">Spatial Param</th>
              <th className="px-3 py-2.5 font-medium text-right">Adj. R²</th>
              <th className="px-3 py-2.5 font-medium text-right">AIC / AICc</th>
              <th className="px-3 py-2.5 font-medium text-right">Resid. Moran’s I</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20354F] font-mono tabular-nums text-[#CBD5E1]">
            <tr className="bg-[#0B1522]">
              <td className="px-3 py-2.5 font-sans font-medium text-[#F8FAFC]">Global ANCOVA (OLS)</td>
              <td className="px-3 py-2.5 text-right">
                <div>{formatSigned(regEntry.ols.betaMm, 3)} ({formatPEq(regEntry.ols.pMm)})</div>
                {regEntry.ols.pMmHc3 !== undefined && (
                  <div className="text-[10px] text-[#94A3B8]">HC3 {formatPEq(regEntry.ols.pMmHc3)}</div>
                )}
              </td>
              <td className="px-3 py-2.5 text-right text-[#60A5FA]">
                {formatSigned(regEntry.ols.betaPre311, 3)}
              </td>
              <td className="px-3 py-2.5 text-right">
                {formatSigned(regEntry.ols.betaAge, 3)} / {formatSigned(regEntry.ols.betaDensity, 3)}
              </td>
              <td className="px-3 py-2.5 text-right text-[#94A3B8]">
                <div>VIF {regEntry.ols.maxVif}</div>
                <div className="text-[10px]">BP {formatPEq(regEntry.ols.koenkerBpP)}</div>
              </td>
              <td className="px-3 py-2.5 text-right">{regEntry.ols.adjR2.toFixed(3)}</td>
              <td className="px-3 py-2.5 text-right">{regEntry.ols.aic.toFixed(1)}</td>
              <td className="px-3 py-2.5 text-right">
                {formatSigned(regEntry.ols.residMoranI, 3)} ({formatPEq(regEntry.ols.residMoranP)})
              </td>
            </tr>
            <tr className="bg-[#0F1D2F]">
              <td className="px-3 py-2.5 font-sans font-medium text-[#84CC6C]">Spatial Error ANCOVA (SEM)</td>
              <td className="px-3 py-2.5 text-right font-semibold text-[#F8FAFC]">
                {formatSigned(regEntry.sem.betaMm, 3)} ({formatPEq(regEntry.sem.pMm)})
              </td>
              <td className="px-3 py-2.5 text-right text-[#60A5FA]">
                {formatSigned(regEntry.sem.betaPre311, 3)}
              </td>
              <td className="px-3 py-2.5 text-right">
                {formatSigned(regEntry.sem.betaAge, 3)} / {formatSigned(regEntry.sem.betaDensity, 3)}
              </td>
              <td className="px-3 py-2.5 text-right text-[#84CC6C]">
                λ={regEntry.sem.lambda.toFixed(3)} ({formatPEq(regEntry.sem.lrP)})
              </td>
              <td className="px-3 py-2.5 text-right">{regEntry.sem.adjR2.toFixed(3)}</td>
              <td className="px-3 py-2.5 text-right">{regEntry.sem.aic.toFixed(1)}</td>
              <td className="px-3 py-2.5 text-right text-[#84CC6C]">
                {formatSigned(regEntry.sem.residMoranI, 3)} ({formatPEq(regEntry.sem.residMoranP)})
              </td>
            </tr>
            {gwrSummary && (
              <tr className="bg-[#0B1522]">
                <td className="px-3 py-2.5 font-sans font-medium text-[#F8FAFC]">GWR (Adaptive Bisquare)</td>
                <td className="px-3 py-2.5 text-right">
                  {formatSigned(gwrSummary.betaMmMean, 3)} [{formatSigned(gwrSummary.betaMmMin, 2)}..{formatSigned(gwrSummary.betaMmMax, 2)}]
                </td>
                <td className="px-3 py-2.5 text-right text-[#60A5FA]">
                  {formatSigned(gwrSummary.betaPre311Mean, 3)}
                </td>
                <td className="px-3 py-2.5 text-right">Local · {formatSigned(gwrSummary.betaDensityMean, 3)}</td>
                <td className="px-3 py-2.5 text-right">k = {gwrSummary.bandwidth}</td>
                <td className="px-3 py-2.5 text-right">{gwrSummary.adjR2.toFixed(3)}</td>
                <td className="px-3 py-2.5 text-right">{gwrSummary.aicc.toFixed(1)}</td>
                <td className="px-3 py-2.5 text-right text-[#84CC6C]">
                  {formatSigned(gwrSummary.residMoranI, 3)} ({formatPEq(gwrSummary.residMoranP)})
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
