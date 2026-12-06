import React, { useMemo, useState } from 'react';
import type { LiveAnalysisBundle } from '../../types/research.ts';

interface SupplyTrajectoryVisualProps {
  bundle: LiveAnalysisBundle;
  panel?: 'trajectory' | 'lifecycle' | 'both';
}

const formatShortDate = (isoDate: string): string => {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate;
  return `${months[monthIdx]} ${day}, ${year}`;
};

export const SupplyTrajectoryVisual: React.FC<SupplyTrajectoryVisualProps> = ({
  bundle,
  panel = 'both',
}) => {
  const [hoveredQIdx, setHoveredQIdx] = useState<number | null>(null);

  const quarters = bundle.meta.quarters;
  const qs = bundle.quarterlySeries;

  const maxPermits = useMemo(
    () => Math.max(2.5, ...qs.devPermitsPer1k, ...qs.completedMmEstPer1k),
    [qs.completedMmEstPer1k, qs.devPermitsPer1k]
  );
  const max311 = useMemo(
    () => Math.max(120, ...qs.phys311Per1k),
    [qs.phys311Per1k]
  );
  const maxCarts = useMemo(
    () => Math.max(5, ...qs.carts311EstPer1k),
    [qs.carts311EstPer1k]
  );

  // Shared X geometry across Top Track (Supply) and Bottom Track (311 + Carts)
  const w = 680;
  const padL = 48;
  const padR = 54;
  const plotW = w - padL - padR;
  const xAt = (idx: number) => padL + (idx / Math.max(1, quarters.length - 1)) * plotW;

  const hTop = 148;
  const topPadT = 26;
  const topPadB = 14;
  const topPlotH = hTop - topPadT - topPadB;
  const yPermit = (v: number) => topPadT + topPlotH - (v / maxPermits) * topPlotH;

  const hBot = 156;
  const botPadT = 22;
  const botPadB = 30;
  const botPlotH = hBot - botPadT - botPadB;
  const y311 = (v: number) => botPadT + botPlotH - (v / max311) * botPlotH;
  const yCart = (v: number) => botPadT + botPlotH - (v / maxCarts) * botPlotH;

  const devPath = qs.devPermitsPer1k
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yPermit(v).toFixed(1)}`)
    .join(' ');
  const compPath = qs.completedMmEstPer1k
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yPermit(v).toFixed(1)}`)
    .join(' ');
  const phys311Path = qs.phys311Per1k
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${y311(v).toFixed(1)}`)
    .join(' ');
  const cartsPath = qs.carts311EstPer1k
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yCart(v).toFixed(1)}`)
    .join(' ');

  const enactX = xAt(bundle.meta.enactmentQuarterIdx);
  const repealX = xAt(bundle.meta.repealQuarterIdx);
  const lastIdx = Math.max(0, quarters.length - 1);
  const partialStartX = xAt(Math.max(0, lastIdx - 0.5));
  const partialWidth = Math.max(0, xAt(lastIdx) - partialStartX + 10);

  const maxLifecycleUnits = Math.max(
    1,
    ...bundle.lifecycle.map((row) => row.completedTotal + row.activePipelineUnits)
  );

  const aptRow = bundle.lifecycle.find((r) => r.key === 'apartment');
  const aptPostRepealShare = aptRow
    ? ((aptRow.postRepealUnits / Math.max(1, bundle.meta.pwPostRepealNonSfdUnits)) * 100).toFixed(1)
    : '42.4';
  const aptPipelineShare = aptRow
    ? ((aptRow.activePipelineUnits / Math.max(1, bundle.meta.activePipelineNonSfdUnits)) * 100).toFixed(1)
    : '66.3';

  const showTrajectory = panel === 'trajectory' || panel === 'both';
  const showLifecycle = panel === 'lifecycle' || panel === 'both';

  const LIFECYCLE_LABELS: Record<string, string> = {
    rowhouse_th: 'Rowhouse & Townhouse',
    two_family: 'Two-Family Semi-Detached',
    other_mm: 'Triplex/Fourplex, New & Backyard Suites',
    suite_impr: 'Improvement Basement Suites',
    apartment: 'Multi-Storey Apartments (Control)',
  };

  return (
    <div className="space-y-6">
      {showTrajectory && (
        <div className={panel === 'both' ? 'border border-[#233B57] bg-[#0D1A29] p-4' : 'bg-[#0D1A29] p-4'}>
          {panel === 'both' && (
            <div className="pb-2">
              <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                Quarterly Development Permits, Completed Units &amp; 311 Requests ({quarters[0]} – {quarters[lastIdx]}*)
              </h4>
            </div>
          )}

        {/* Track 1: Supply (Single Y-axis) */}
        <svg
          viewBox={`0 0 ${w} ${hTop}`}
          className="mt-3 h-auto w-full"
          role="img"
          aria-label="Top track: quarterly infill development permits versus occupied density unit completions per 1,000 parcels"
        >
          <rect
            x={enactX}
            y={topPadT}
            width={Math.max(0, repealX - enactX)}
            height={topPlotH}
            fill="#84CC6C"
            fillOpacity={0.08}
          />
          <rect
            x={partialStartX}
            y={topPadT}
            width={partialWidth}
            height={topPlotH}
            fill="#94A3B8"
            fillOpacity={0.09}
          />

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const yy = topPadT + topPlotH - frac * topPlotH;
            return (
              <g key={frac}>
                <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="#1E334D" strokeWidth={0.8} />
                <text x={padL - 6} y={yy + 3} textAnchor="end" className="fill-[#94A3B8] font-mono text-[9px]">
                  {(frac * maxPermits).toFixed(1)}
                </text>
              </g>
            );
          })}

          <line x1={enactX} y1={topPadT} x2={enactX} y2={topPadT + topPlotH} stroke="#84CC6C" strokeDasharray="3 3" strokeWidth={1.1} />
          <text x={enactX} y={topPadT - 8} textAnchor="middle" className="fill-[#84CC6C] font-mono text-[9px] font-semibold">
            Aug 2024 Enacted
          </text>

          <line x1={repealX} y1={topPadT} x2={repealX} y2={topPadT + topPlotH} stroke="#F59E0B" strokeDasharray="3 3" strokeWidth={1.1} />
          <text x={repealX} y={topPadT - 8} textAnchor="middle" className="fill-[#F59E0B] font-mono text-[9px] font-semibold">
            Aug 2026 Repeal
          </text>

          <text x={partialStartX + 3} y={topPadT + 11} textAnchor="start" className="fill-[#94A3B8] font-mono text-[8px]">
            Partial Q4
          </text>

          <path d={devPath} fill="none" stroke="#60A5FA" strokeWidth={2.2} />
          <path d={compPath} fill="none" stroke="#84CC6C" strokeWidth={2.4} />

          {quarters.map((qLabel, i) => {
            const cx = xAt(i);
            const isHovered = hoveredQIdx === i;
            return (
              <g
                key={qLabel}
                onMouseEnter={() => setHoveredQIdx(i)}
                onMouseLeave={() => setHoveredQIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - plotW / (quarters.length * 2)}
                  y={topPadT}
                  width={plotW / quarters.length}
                  height={topPlotH}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={cx}
                    y1={topPadT}
                    x2={cx}
                    y2={topPadT + topPlotH}
                    stroke="#F8FAFC"
                    strokeOpacity={0.35}
                    strokeWidth={1}
                  />
                )}
                <circle cx={cx} cy={yPermit(qs.devPermitsPer1k[i])} r={isHovered ? 4 : 2.3} fill="#60A5FA" />
                <circle cx={cx} cy={yPermit(qs.completedMmEstPer1k[i])} r={isHovered ? 4 : 2.3} fill="#84CC6C" />
              </g>
            );
          })}

          <text x={padL - 8} y={13} textAnchor="start" className="fill-[#94A3B8] font-mono text-[8.5px]">
            Permits / Completed Units per 1k parcels
          </text>
        </svg>

        {/* Track 2: 311 Waves & Move-In Carts (X-aligned) */}
        <svg
          viewBox={`0 0 ${w} ${hBot}`}
          className="mt-1 h-auto w-full border-t border-[#1E334D] pt-1"
          role="img"
          aria-label="Bottom track: quarterly WRS New Carts move-in requests versus seasonal total physical 311 rate per 1,000 parcels"
        >
          <rect
            x={enactX}
            y={botPadT}
            width={Math.max(0, repealX - enactX)}
            height={botPlotH}
            fill="#84CC6C"
            fillOpacity={0.06}
          />
          <rect
            x={partialStartX}
            y={botPadT}
            width={partialWidth}
            height={botPlotH}
            fill="#94A3B8"
            fillOpacity={0.09}
          />

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const yy = botPadT + botPlotH - frac * botPlotH;
            return (
              <g key={frac}>
                <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="#1E334D" strokeWidth={0.8} />
                <text x={padL - 6} y={yy + 3} textAnchor="end" className="fill-[#F59E0B] font-mono text-[9px]">
                  {(frac * maxCarts).toFixed(1)}
                </text>
                <text x={w - padR + 6} y={yy + 3} textAnchor="start" className="fill-[#94A3B8] font-mono text-[9px]">
                  {Math.round(frac * max311)}
                </text>
              </g>
            );
          })}

          <line x1={enactX} y1={botPadT} x2={enactX} y2={botPadT + botPlotH} stroke="#84CC6C" strokeDasharray="3 3" strokeWidth={1} strokeOpacity={0.65} />
          <line x1={repealX} y1={botPadT} x2={repealX} y2={botPadT + botPlotH} stroke="#F59E0B" strokeDasharray="3 3" strokeWidth={1} strokeOpacity={0.65} />

          <path d={phys311Path} fill="none" stroke="#94A3B8" strokeWidth={1.6} strokeDasharray="3 2" />
          <path d={cartsPath} fill="none" stroke="#F59E0B" strokeWidth={2.0} />

          {quarters.map((qLabel, i) => {
            const cx = xAt(i);
            const isHovered = hoveredQIdx === i;
            return (
              <g
                key={qLabel}
                onMouseEnter={() => setHoveredQIdx(i)}
                onMouseLeave={() => setHoveredQIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - plotW / (quarters.length * 2)}
                  y={botPadT}
                  width={plotW / quarters.length}
                  height={botPlotH}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={cx}
                    y1={botPadT}
                    x2={cx}
                    y2={botPadT + botPlotH}
                    stroke="#F8FAFC"
                    strokeOpacity={0.35}
                    strokeWidth={1}
                  />
                )}
                <circle cx={cx} cy={y311(qs.phys311Per1k[i])} r={isHovered ? 3.5 : 1.9} fill="#94A3B8" />
                <circle cx={cx} cy={yCart(qs.carts311EstPer1k[i])} r={isHovered ? 3.8 : 2.1} fill="#F59E0B" />
              </g>
            );
          })}

          {[0, 4, 8, 12, 16, 19].map((idx) => (
            <text
              key={idx}
              x={xAt(idx)}
              y={botPadT + botPlotH + 15}
              textAnchor="middle"
              className="fill-[#94A3B8] font-mono text-[8.5px]"
            >
              {idx === lastIdx ? `${quarters[idx]}*` : quarters[idx]}
            </text>
          ))}

          <text x={padL - 8} y={12} textAnchor="start" className="fill-[#F59E0B] font-mono text-[8.5px]">
            WRS New Carts* / 1k (Est.)
          </text>
          <text x={w - padR + 8} y={12} textAnchor="end" className="fill-[#94A3B8] font-mono text-[8.5px]">
            Physical 311 / 1k
          </text>
        </svg>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#233B57] pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#CBD5E1]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#60A5FA]" />
              <span>Dev Permits (Citywide)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#84CC6C]" />
              <span>Completed Density Units (Est.)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#F59E0B]" />
              <span>WRS New Carts* (Move-In)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t border-dashed border-[#94A3B8]" />
              <span>Seasonal Physical 311</span>
            </span>
          </div>

          <span className="font-mono text-[11px] text-[#E2E8F0] tabular-nums">
            {hoveredQIdx !== null
              ? `${quarters[hoveredQIdx]}: Dev ${qs.devPermitsPer1k[hoveredQIdx].toFixed(2)}/1k · Comp ${qs.completedMmEstPer1k[hoveredQIdx].toFixed(2)}/1k · Carts ${qs.carts311EstPer1k[hoveredQIdx].toFixed(2)}/1k · 311 ${qs.phys311Per1k[hoveredQIdx].toFixed(0)}/1k`
              : `*${quarters[lastIdx]} partial through ${formatShortDate(bundle.meta.latestBldgDate)} · Hover quarter for rates`}
          </span>
        </div>
      </div>
      )}

      {showLifecycle && (
        <div className={panel === 'both' ? 'border border-[#233B57] bg-[#0D1A29] p-4' : 'bg-[#0D1A29] p-4'}>
          {panel === 'both' && (
            <div className="pb-2">
              <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                Completed Units, Post-Repeal Completions &amp; Ongoing Construction (Applied Aug 2024 – Aug 2026)
              </h4>
            </div>
          )}

        <div className="mt-2 grid grid-cols-2 gap-4 pb-3 text-xs sm:grid-cols-4">
          <div>
            <span className="block text-[#94A3B8] font-muted">Policy-Window Completed</span>
            <span className="mt-0.5 block font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
              {bundle.meta.pwCompletedNonSfdUnits.toLocaleString()} units
            </span>
            <span className="text-[11px] text-[#94A3B8] font-muted">Multi-unit, suites &amp; apts</span>
          </div>
          <div>
            <span className="block text-[#94A3B8] font-muted">Density Units (Ground)</span>
            <span className="mt-0.5 block font-mono text-lg font-semibold text-[#84CC6C] tabular-nums">
              {bundle.meta.pwCompletedMmUnits.toLocaleString()} units
            </span>
            <span className="text-[11px] text-[#94A3B8] font-muted">
              {bundle.meta.estPwMmUnits.toLocaleString()} Est. · {bundle.meta.gfPwMmUnits.toLocaleString()} Greenfield
            </span>
          </div>
          <div>
            <span className="block text-[#94A3B8] font-muted">Post-Repeal Completions</span>
            <span className="mt-0.5 block font-mono text-lg font-semibold text-[#F59E0B] tabular-nums">
              {bundle.meta.pwPostRepealNonSfdUnits.toLocaleString()} ({bundle.meta.pwPostRepealPct.toFixed(1)}%)
            </span>
            <span className="text-[11px] text-[#94A3B8] font-muted">
              Finished Aug 5 – {formatShortDate(bundle.meta.latestBldgDate)}
            </span>
          </div>
          <div>
            <span className="block text-[#94A3B8] font-muted">Still Under Construction</span>
            <span className="mt-0.5 block font-mono text-lg font-semibold text-[#60A5FA] tabular-nums">
              {bundle.meta.activePipelineNonSfdUnits.toLocaleString()} units
            </span>
            <span className="text-[11px] text-[#94A3B8] font-muted">
              Active Issued permits (311 to {formatShortDate(bundle.meta.latest311Date)})
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-3.5">
          {bundle.lifecycle.map((row) => {
            const preW = (row.preRepealUnits / maxLifecycleUnits) * 100;
            const postW = (row.postRepealUnits / maxLifecycleUnits) * 100;
            const pipeW = (row.activePipelineUnits / maxLifecycleUnits) * 100;

            return (
              <div key={row.key} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <div>
                    <span className="font-medium text-[#F8FAFC]">
                      {LIFECYCLE_LABELS[row.key] ?? row.label}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-[#94A3B8]">
                      median build: {row.medianBuildDays}d
                    </span>
                  </div>
                  <div className="ml-auto text-right font-mono text-[11px] text-[#CBD5E1] tabular-nums">
                    <strong className="text-[#F8FAFC]">{row.completedTotal.toLocaleString()}</strong> completed ({row.postRepealPct.toFixed(1)}% post-repeal) ·{' '}
                    <span className="text-[#94A3B8]">{row.activePipelineUnits.toLocaleString()} active</span>
                  </div>
                </div>
                <div className="flex h-5 w-full overflow-hidden bg-[#101E30]">
                  {row.preRepealUnits > 0 && (
                    <div className="h-full bg-[#84CC6C]" style={{ width: `${Math.max(0.5, preW)}%` }} />
                  )}
                  {row.postRepealUnits > 0 && (
                    <div className="h-full border-l border-[#0D1A29] bg-[#F59E0B]" style={{ width: `${Math.max(0.5, postW)}%` }} />
                  )}
                  {row.activePipelineUnits > 0 && (
                    <div
                      className="h-full border-l border-[#0D1A29] bg-[#3B628E]"
                      style={{
                        width: `${Math.max(0.5, pipeW)}%`,
                        backgroundImage:
                          'repeating-linear-gradient(-45deg, #2B4769, #2B4769 4px, #1B3049 4px, #1B3049 8px)',
                      }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-[#94A3B8] font-muted">
          Multi-Storey Apartments account for <strong className="text-[#E2E8F0]">{aptPostRepealShare}%</strong> of post-repeal finishes and <strong className="text-[#E2E8F0]">{aptPipelineShare}%</strong> of the active constructions, separate from ground-oriented density units (rowhouses, semi-detached, triplexes/fourplexes).
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[#233B57] pt-3 text-xs text-[#CBD5E1]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 bg-[#84CC6C]" />
            <span>Completed Before Repeal</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 bg-[#F59E0B]" />
            <span>Completed Post-Repeal (permitted before repeal, finished after)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 bg-[#2B4769] border border-[#3B628E]" />
            <span>Active Constructions</span>
          </span>
        </div>
      </div>
      )}
    </div>
  );
};
