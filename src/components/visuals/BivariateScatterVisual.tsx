import React, { useEffect, useMemo, useState } from 'react';
import type { LiveAnalysisBundle, OutcomeCategoryKey } from '../../types/research.ts';

interface BivariateScatterVisualProps {
  bundle: LiveAnalysisBundle;
  stratum?: 'established176' | 'allClean212';
  outcome?: OutcomeCategoryKey;
  figureLabel?: string;
}

export const BivariateScatterVisual: React.FC<BivariateScatterVisualProps> = ({
  bundle,
  stratum: initialStratum = 'established176',
  outcome: initialOutcome = 'total',
  figureLabel,
}) => {
  const [outcome, setOutcome] = useState<'total' | 'wrs_new_carts'>(
    initialOutcome === 'wrs_new_carts' ? 'wrs_new_carts' : 'total'
  );
  const [stratum, setStratum] = useState<'established176' | 'allClean212'>(initialStratum);

  useEffect(() => {
    setStratum(initialStratum);
  }, [initialStratum]);

  useEffect(() => {
    if (initialOutcome === 'total' || initialOutcome === 'wrs_new_carts') {
      setOutcome(initialOutcome);
    }
  }, [initialOutcome]);

  const pts = bundle.scatterPoints[stratum][outcome] ?? [];
  const biv = bundle.regressions[stratum][outcome].bivariate;

  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    if (pts.length === 0) return { xMin: -2.2, xMax: 3.2, yMin: -2.2, yMax: 3.2 };
    return {
      xMin: Math.min(-2.1, ...pts.map((p) => p.zInfill)) - 0.3,
      xMax: Math.max(2.5, ...pts.map((p) => p.zInfill)) + 0.3,
      yMin: Math.min(-2.1, ...pts.map((p) => p.zOutcome)) - 0.3,
      yMax: Math.max(2.5, ...pts.map((p) => p.zOutcome)) + 0.3,
    };
  }, [pts]);

  const w = 540;
  const h = 330;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 42;

  const mapX = (x: number) => padL + ((x - xMin) / Math.max(0.1, xMax - xMin)) * (w - padL - padR);
  const mapY = (y: number) => h - padB - ((y - yMin) / Math.max(0.1, yMax - yMin)) * (h - padT - padB);

  const clippedLine = useMemo(() => {
    const beta = biv.betaMm;
    let t0 = 0;
    let t1 = 1;
    const dx = xMax - xMin;
    const dy = beta * dx;
    const yStart = beta * xMin;
    const checks: Array<[number, number]> = [
      [-dx, 0],
      [dx, dx],
      [-dy, yStart - yMin],
      [dy, yMax - yStart],
    ];
    for (const [p, q] of checks) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    const cx1 = xMin + t0 * dx;
    const cx2 = xMin + t1 * dx;
    return {
      cx1,
      cy1: beta * cx1,
      cx2,
      cy2: beta * cx2,
    };
  }, [biv.betaMm, xMax, xMin, yMax, yMin]);

  const axisTicks = [-2, -1, 0, 1, 2];

  return (
    <div className="border border-[#233B57] bg-[#0D1A29] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          {figureLabel && (
            <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#84CC6C]">
              {figureLabel}
            </span>
          )}
          <h4 className="font-serif text-sm font-semibold text-[#F8FAFC]">
            Raw Bivariate Association (N = {pts.length} Communities)
          </h4>
          <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
            Uncontrolled Bivariate Slope = {biv.betaMm >= 0 ? '+' : ''}
            {biv.betaMm.toFixed(3)} · p = {biv.pMm < 0.001 ? '< 0.001' : biv.pMm.toFixed(3)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOutcome('total')}
            className={`border px-2 py-1 text-[11px] cursor-pointer ${
              outcome === 'total'
                ? 'border-[#3B6B9B] bg-[#1B426E] text-white'
                : 'border-[#2B4769] bg-[#0B1522] text-[#94A3B8]'
            }`}
          >
            Total 311
          </button>
          <button
            type="button"
            onClick={() => setOutcome('wrs_new_carts')}
            className={`border px-2 py-1 text-[11px] cursor-pointer ${
              outcome === 'wrs_new_carts'
                ? 'border-[#F59E0B] bg-[#3A2B14] text-[#FDE68A]'
                : 'border-[#2B4769] bg-[#0B1522] text-[#94A3B8]'
            }`}
          >
            New Carts*
          </button>
          <button
            type="button"
            onClick={() =>
              setStratum((s) => (s === 'established176' ? 'allClean212' : 'established176'))
            }
            className="border border-[#2B4769] bg-[#0B1522] px-2 py-1 font-mono text-[11px] text-[#CBD5E1] cursor-pointer hover:text-white"
          >
            {stratum === 'established176' ? 'Est. 176' : 'All 212'}
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="mt-2 h-auto w-full"
        role="img"
        aria-label="Scatterplot of standardized completed density housing against 311 service rates"
      >
        {/* Numeric gridlines and axis ticks */}
        {axisTicks.map((tick) => {
          const tickLabel = tick > 0 ? `+${tick}` : `${tick}`;
          const inX = tick >= xMin && tick <= xMax;
          const inY = tick >= yMin && tick <= yMax;
          return (
            <g key={tick}>
              {inY && (
                <>
                  <line
                    x1={padL}
                    y1={mapY(tick)}
                    x2={w - padR}
                    y2={mapY(tick)}
                    stroke={tick === 0 ? '#334E6E' : '#1A2D45'}
                    strokeDasharray={tick === 0 ? '3 3' : undefined}
                    strokeWidth={tick === 0 ? 1 : 0.7}
                  />
                  <text
                    x={padL - 6}
                    y={mapY(tick) + 3}
                    textAnchor="end"
                    className="fill-[#94A3B8] font-mono text-[8.5px]"
                  >
                    {tickLabel}
                  </text>
                </>
              )}
              {inX && (
                <>
                  <line
                    x1={mapX(tick)}
                    y1={padT}
                    x2={mapX(tick)}
                    y2={h - padB}
                    stroke={tick === 0 ? '#334E6E' : '#1A2D45'}
                    strokeDasharray={tick === 0 ? '3 3' : undefined}
                    strokeWidth={tick === 0 ? 1 : 0.7}
                  />
                  <text
                    x={mapX(tick)}
                    y={h - padB + 12}
                    textAnchor="middle"
                    className="fill-[#94A3B8] font-mono text-[8.5px]"
                  >
                    {tickLabel}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Points */}
        {pts.map((p) => (
          <circle
            key={p.commCode}
            cx={mapX(p.zInfill)}
            cy={mapY(p.zOutcome)}
            r={3.8}
            fill={p.isEstablished ? '#60A5FA' : '#F59E0B'}
            fillOpacity={0.78}
            stroke="#0B1522"
            strokeWidth={0.6}
          >
            <title>
              {p.name}: z(Infill)={p.zInfill.toFixed(2)}, z(311)={p.zOutcome.toFixed(2)}
            </title>
          </circle>
        ))}

        {/* Clipped OLS line */}
        {clippedLine && (
          <line
            x1={mapX(clippedLine.cx1)}
            y1={mapY(clippedLine.cy1)}
            x2={mapX(clippedLine.cx2)}
            y2={mapY(clippedLine.cy2)}
            stroke={outcome === 'wrs_new_carts' ? '#F59E0B' : '#84CC6C'}
            strokeWidth={2}
          />
        )}

        <text x={(padL + w - padR) / 2} y={h - 7} textAnchor="middle" className="fill-[#94A3B8] font-mono text-[9px]">
          Standardized Completed Density Units / 1k Parcels (log z-score)
        </text>
        <text
          x={13}
          y={(padT + h - padB) / 2}
          textAnchor="middle"
          transform={`rotate(-90 13 ${(padT + h - padB) / 2})`}
          className="fill-[#94A3B8] font-mono text-[9px]"
        >
          {outcome === 'wrs_new_carts' ? 'New Carts* 311 (z)' : 'Total Physical 311 (z)'}
        </text>
      </svg>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8] font-muted">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
            <span>Established Communities</span>
          </span>
          {stratum === 'allClean212' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
              <span>Greenfield R-G</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
