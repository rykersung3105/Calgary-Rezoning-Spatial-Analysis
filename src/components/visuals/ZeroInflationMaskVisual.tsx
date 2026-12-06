import React, { useMemo, useState } from 'react';
import type { LiveAnalysisBundle } from '../../types/research.ts';
import {
  CalgaryInteractiveMap,
  type CalgaryFeatureCollection,
  type CalgaryMapFeature,
  type CalgaryMultiPolygonGeometry,
  type CalgaryPolygonGeometry,
} from './CalgaryInteractiveMap.tsx';

type MaskViewMode = 'unmasked' | 'masked' | 'strata';

interface ZeroInflationMaskVisualProps {
  bundle: LiveAnalysisBundle;
}

export const ZeroInflationMaskVisual: React.FC<ZeroInflationMaskVisualProps> = ({ bundle }) => {
  const [viewMode, setViewMode] = useState<MaskViewMode>('masked');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const commMap = useMemo(
    () => new Map(bundle.communities.map((c) => [c.commCode, c])),
    [bundle.communities]
  );
  const nonResMap = useMemo(
    () => new Map(bundle.nonResidentialPolygons.map((p) => [p.commCode, p])),
    [bundle.nonResidentialPolygons]
  );

  const stats = useMemo(() => {
    const cleanComms = bundle.communities.filter((c) => c.isClean);
    const estComms = bundle.communities.filter((c) => c.isEstablished);
    const estMean =
      estComms.reduce((s, c) => s + c.pwMmPer1k, 0) / Math.max(1, estComms.length);
    const rcgCount = bundle.communities.filter((c) => c.isRcgBlanket).length;
    const gfCount = bundle.communities.filter((c) => !c.isEstablished).length;
    return {
      cleanCount: cleanComms.length,
      estMean: estMean.toFixed(2),
      rcgCount,
      gfCount,
      nonResCount: bundle.nonResidentialPolygons.length,
    };
  }, [bundle]);

  const mapData: CalgaryFeatureCollection = useMemo(() => {
    const threshold =
      viewMode === 'unmasked' ? bundle.meta.unmaskedMeanMmPer1k : bundle.meta.maskedMeanMmPer1k;
    const features: CalgaryMapFeature<CalgaryPolygonGeometry | CalgaryMultiPolygonGeometry>[] = [];

    for (const c of bundle.communities) {
      let fillColor = '#5B7796';
      let fillOpacity = 0.56;

      if (viewMode === 'strata') {
        if (c.isRcgBlanket) {
          fillColor = '#60A5FA';
          fillOpacity = 0.72;
        } else if (c.isEstablished) {
          fillColor = '#3B628E';
          fillOpacity = 0.62;
        } else {
          fillColor = '#F59E0B';
          fillOpacity = 0.72;
        }
      } else if (!c.isClean) {
        fillColor = '#94A3B8';
        fillOpacity = 0.48;
      } else if (c.pwMmPer1k > threshold * 1.45) {
        fillColor = '#EF4444';
        fillOpacity = 0.82;
      } else if (c.pwMmPer1k > threshold * 0.95) {
        fillColor = '#F59E0B';
        fillOpacity = 0.72;
      }

      features.push({
        type: 'Feature',
        geometry: c.geometry,
        properties: {
          featureId: c.commCode,
          fillColor,
          fillOpacity,
          strokeColor: 'rgba(15, 23, 42, 0.68)',
          strokeWidth: 0.7,
        },
      });
    }

    if (viewMode === 'unmasked') {
      for (const nr of bundle.nonResidentialPolygons) {
        features.push({
          type: 'Feature',
          geometry: nr.geometry,
          properties: {
            featureId: nr.commCode,
            fillColor: '#4F8F45',
            fillOpacity: 0.42,
            strokeColor: 'rgba(15, 23, 42, 0.5)',
            strokeWidth: 0.5,
          },
        });
      }
    }

    return { type: 'FeatureCollection', features };
  }, [bundle, viewMode]);

  const hoveredComm = hoveredId ? commMap.get(hoveredId) : undefined;
  const hoveredNonRes = hoveredId ? nonResMap.get(hoveredId) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div
          className="inline-flex flex-wrap border border-[#2B4769] bg-[#0B1522] p-0.5"
          role="group"
          aria-label="Residential boundary masking toggle"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'unmasked'}
            onClick={() => setViewMode('unmasked')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'unmasked'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Unmasked Extent ({bundle.meta.totalMunicipalAreas} Areas)
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'masked'}
            onClick={() => setViewMode('masked')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'masked'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Residential Masked ({bundle.meta.residentialCommunitiesCount})
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'strata'}
            onClick={() => setViewMode('strata')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'strata'
                ? 'bg-[#1B426E] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Zoning Strata (R-CG vs. R-G)
          </button>
        </div>

              <span className="font-mono text-xs text-[#CBD5E1] tabular-nums">
                {bundle.meta.residentialCommunitiesCount} Residential ({bundle.meta.allCleanCount} Clean) · {stats.nonResCount} Masked Non-Residential
              </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="border border-[#233B57] bg-[#0D1A29] p-3">
            <CalgaryInteractiveMap
              data={mapData}
              bounds={bundle.meta.bounds}
              onHoverChange={setHoveredId}
              bottomLeftNote={
                viewMode === 'unmasked'
                  ? `Unmasked: ${bundle.meta.totalMunicipalAreas} Areas`
                  : viewMode === 'masked'
                  ? `Masked: ${bundle.meta.residentialCommunitiesCount} Residential Communities`
                  : 'Established R-CG vs. Developing Greenfield R-G'
              }
              bottomRightNote="EPSG:32611 Analysis · City Boundaries"
              ariaLabel="Interactive Calgary map illustrating residential boundary masking and zoning strata"
              renderTooltip={(fid) => {
                const c = commMap.get(fid);
                if (c) {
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
                      <div className="mt-1 font-mono text-[10px] text-[#E2E8F0] tabular-nums">
                        Completed Density: {c.pwMmUnits} units ({c.pwMmPer1k.toFixed(1)}/1k)
                      </div>
                    </div>
                  );
                }
                const nr = nonResMap.get(fid);
                if (nr) {
                  return (
                    <div>
                      <div className="font-semibold text-[#F8FAFC]">{nr.name}</div>
                      <div className="mt-1 font-mono text-[10px] text-[#84CC6C]">
                        Masked: {nr.maskReason}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            <div className="mt-2 flex min-h-[34px] flex-wrap items-center justify-between gap-2 border-t border-[#233B57] pt-2 text-xs text-[#CBD5E1]">
              {hoveredComm ? (
                <>
                  <span className="font-medium text-[#F8FAFC]">
                    {hoveredComm.name} ({hoveredComm.sector})
                  </span>
                  <span className="font-mono tabular-nums text-[#E2E8F0]">
                    {hoveredComm.pwMmPer1k.toFixed(1)} Density units/1k · {hoveredComm.policyParcels.toLocaleString()} policy parcels
                    {!hoveredComm.isClean ? ' · Nascent (< 4 pre-policy lots, excluded)' : ''}
                  </span>
                </>
              ) : hoveredNonRes ? (
                <>
                  <span className="font-medium text-[#F8FAFC]">{hoveredNonRes.name}</span>
                  <span className="font-mono text-[#84CC6C]">
                    Excluded: {hoveredNonRes.maskReason}
                  </span>
                </>
              ) : (
                <span>
                  Hover any Calgary community to inspect residential masking status, zoning stratum, and completed units.
                </span>
              )}
            </div>

            <div className="mt-2 border-t border-[#233B57] pt-2.5">
              <p className="mb-1.5 text-[11px] font-medium text-[#94A3B8] font-muted">
                {viewMode === 'strata'
                  ? 'Zoning Strata (2025 Parcel Classification)'
                  : 'Occupied Density Units / 1k Parcels vs. View Mean'}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#E2E8F0]">
                {viewMode === 'strata' ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#60A5FA]" />
                      <span>Established R-CG ({stats.rcgCount})</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#3B628E]" />
                      <span>Established Other ({bundle.meta.establishedCount - stats.rcgCount})</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#F59E0B]" />
                      <span>Greenfield R-G ({stats.gfCount})</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#EF4444]" />
                      <span>&gt;1.45× Mean</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#F59E0B]" />
                      <span>0.95–1.45× Mean</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#5B7796]" />
                      <span>Below Mean</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 bg-[#94A3B8]" />
                      <span>&lt; 4 pre-policy lots / nascent, excluded from regressions</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`h-3 w-3 ${
                          viewMode === 'masked' ? 'border border-[#64748B] bg-[#18191B]' : 'bg-[#4F8F45]'
                        }`}
                      />
                      <span>
                        {viewMode === 'masked'
                          ? 'Masked Non-Residential (Basemap Visible)'
                          : 'Non-Residential / Zero Area'}
                      </span>
                    </span>
                  </>
                )}
              </div>
              {viewMode === 'strata' && (
                <p className="mt-1.5 text-[11px] text-[#94A3B8] font-muted">
                  Established Other comprises mature neighborhoods zoned predominantly for existing multi-family, commercial, or Direct Control districts rather than blanket R-CG.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-start gap-4 lg:col-span-5">
          <div className="border border-[#233B57] bg-[#0D1A29] p-4">
            <p className="text-xs font-medium text-[#CBD5E1]">
              Citywide Community Mean (Occupied Density Units / 1,000 Policy Parcels)
            </p>
            <p className="mt-0.5 text-[11px] text-[#94A3B8] font-muted">
              Normalized by 2025 community policyParcels ({bundle.meta.totalResidentialParcels.toLocaleString()} residential lots).
            </p>
            <div className="mt-3 grid grid-cols-2 gap-4 border-t border-[#233B57] pt-3">
              <div>
                <span className="block text-xs text-[#94A3B8] font-muted">Unmasked Mean</span>
                <span className="mt-0.5 block font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                  {bundle.meta.unmaskedMeanMmPer1k.toFixed(2)}
                </span>
                <span className="block text-[11px] text-[#94A3B8] font-muted">
                  Across {bundle.meta.allCleanCount + stats.nonResCount} active areas ({bundle.meta.totalMunicipalAreas} total incl. {bundle.meta.residentialCommunitiesCount - bundle.meta.allCleanCount} nascent)
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#94A3B8] font-muted">Masked Residential</span>
                <span className="mt-0.5 block font-mono text-2xl font-semibold text-[#84CC6C] tabular-nums">
                  {bundle.meta.maskedMeanMmPer1k.toFixed(2)}
                </span>
                <span className="block text-[11px] text-[#94A3B8] font-muted">
                  Across {stats.cleanCount} clean communities
                </span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">
              Removing {stats.nonResCount} non-residential areas (industrial zones, YYC Airport, Nose Hill, Fish Creek, and residual corridors) prevents artificial zero-count areas from pulling down Calgary’s baseline average by{' '}
              <span className="font-semibold text-[#F8FAFC] tabular-nums">
                {(
                  ((bundle.meta.maskedMeanMmPer1k - bundle.meta.unmaskedMeanMmPer1k) /
                    Math.max(0.01, bundle.meta.maskedMeanMmPer1k)) *
                  100
                ).toFixed(1)}
                %
              </span>
              .
            </p>
          </div>

          <div className="border border-[#233B57] bg-[#0D1A29] p-4">
            <p className="font-serif text-base font-semibold text-[#F8FAFC]">
              Residential Sample &amp; Zoning Strata
            </p>
            <p className="mt-1 text-xs text-[#94A3B8] font-muted">
              Separating established R-CG neighborhoods from newly built developing suburban R-G subdivisions keeps greenfield expansion distinct from infill.
            </p>

            <div className="mt-3 border-t border-[#233B57] pt-3 font-mono text-xs text-[#F1F5F9] tabular-nums space-y-1">
              <div className="flex items-baseline justify-between gap-3 py-0.5">
                <span className="text-[#94A3B8]">Established Communities (Primary):</span>
                <span className="shrink-0 whitespace-nowrap text-right font-semibold text-[#F8FAFC]">
                  {bundle.meta.establishedCount} ({stats.estMean} Density/1k)
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-0.5">
                <span className="text-[#94A3B8]">Strict Core R-CG Blanket Zone:</span>
                <span className="shrink-0 whitespace-nowrap text-right">
                  {bundle.meta.establishedRcgCount} communities
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-0.5">
                <span className="text-[#94A3B8]">Greenfield R-G (Clean Regression):</span>
                <span className="shrink-0 whitespace-nowrap text-right">
                  {bundle.meta.greenfieldCleanCount} (+6 nascent)
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-0.5">
                <span className="text-[#94A3B8]">Clean Citywide ANCOVA Sample:</span>
                <span className="shrink-0 whitespace-nowrap text-right font-semibold text-[#84CC6C]">
                  N = {bundle.meta.allCleanCount}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
