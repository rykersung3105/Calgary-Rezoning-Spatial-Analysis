/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Code2, Copy, ExternalLink, Menu, RefreshCw, X } from 'lucide-react';
import {
  CORE_DATASETS,
  DEFAULT_PROJECT_META,
} from './data/calgaryResearchData';
import type {
  LiveAnalysisBundle,
  OutcomeCategoryKey,
  SyncStatusResponse,
} from './types/research';
import { EmbeddableFigure } from './components/EmbeddableFigure';
import { PipelineDiagram } from './components/PipelineDiagram';
import { ZeroInflationMaskVisual } from './components/visuals/ZeroInflationMaskVisual';
import { HdbscanClusterVisual } from './components/visuals/HdbscanClusterVisual';
import { SupplyTrajectoryVisual } from './components/visuals/SupplyTrajectoryVisual';
import { CrossCorrelationVisual } from './components/visuals/CrossCorrelationVisual';
import {
  RegressionLadderVisual,
  type Visual4Stratum,
} from './components/visuals/RegressionLadderVisual';
import { BivariateScatterVisual } from './components/visuals/BivariateScatterVisual';
import { GlossarySection } from './components/GlossarySection';
import { ReferencesSection } from './components/ReferencesSection';

const NAV_SECTIONS = [
  { id: 'introduction', href: '#introduction', label: 'Introduction', numbered: '01. Introduction' },
  { id: 'literature', href: '#literature', label: 'Literature Review', numbered: '02. Literature Review' },
  { id: 'methods', href: '#methods', label: 'Data & Methods', numbered: '03. Data & Methods' },
  { id: 'analysis', href: '#analysis', label: 'Analysis', numbered: '04. Analysis' },
  { id: 'conclusion', href: '#conclusion', label: 'Conclusion', numbered: '05. Conclusion' },
  { id: 'glossary', href: '#glossary', label: 'Glossary', numbered: '06. Glossary' },
  { id: 'references', href: '#references', label: 'Sources', numbered: '07. Sources' },
] as const;

const FigureLoadingPlate: React.FC<{
  syncStatus: SyncStatusResponse;
  onRetry: () => void;
}> = ({ syncStatus, onRetry }) => (
  <div className="flex flex-col items-center justify-center border border-dashed border-[#2B4769] bg-[#0D1A29] px-6 py-16 text-center">
    {syncStatus.state === 'error' ? (
      <>
        <p className="font-serif text-lg font-semibold text-[#F8FAFC]">
          Calgary Open Data SODA Sync Interrupted
        </p>
        <p className="mt-1.5 max-w-md font-muted text-xs text-[#94A3B8]">
          {syncStatus.errorMessage || 'Unable to complete live data ingestion from data.calgary.ca.'}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 bg-[#1B426E] border border-[#3B6B9B] px-4 py-2 text-xs font-medium text-white hover:bg-[#254E7A] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry Live Ingestion</span>
        </button>
      </>
    ) : (
      <>
        <RefreshCw className="h-5 w-5 animate-spin text-[#94A3B8]" aria-hidden="true" />
        <p className="mt-3 font-serif text-lg font-semibold text-[#F8FAFC]">
          Ingesting &amp; Computing Live Calgary Open Data
        </p>
        <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
          {syncStatus.step} · {syncStatus.progressPct}%
        </p>
      </>
    )}
  </div>
);

const TIMELINE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatTimelineDate(isoDate?: string): { monthYear: string; monthDay: string } {
  if (!isoDate) return { monthYear: 'Latest', monthDay: 'Portal' };
  const parts = isoDate.split('-');
  if (parts.length !== 3) return { monthYear: isoDate, monthDay: 'Portal' };
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const month = TIMELINE_MONTHS[monthIdx];
  if (!month || !Number.isFinite(day)) return { monthYear: isoDate, monthDay: 'Portal' };
  return { monthYear: `${month} ${year}`, monthDay: `${month} ${day}` };
}

function fmtP(p?: number): string {
  if (p === undefined || !Number.isFinite(p)) return '= 0.000';
  return p < 0.001 ? '< 0.001' : `= ${p.toFixed(3)}`;
}

function fmtSigned(val?: number, fallback = '+0.000'): string {
  if (val === undefined || !Number.isFinite(val)) return fallback;
  return `${val >= 0 ? '+' : '-'}${Math.abs(val).toFixed(3)}`;
}

export default function App() {
  const projectMeta = DEFAULT_PROJECT_META;

  const [bundle, setBundle] = useState<LiveAnalysisBundle | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse>({
    state: 'syncing',
    step: 'Connecting to live Calgary Open Data server cache',
    progressPct: 10,
  });

  const [visual4Stratum, setVisual4Stratum] = useState<Visual4Stratum>('established176');
  const [visual4Outcome, setVisual4Outcome] = useState<OutcomeCategoryKey>('total');

  const scrollBarRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState<string>('');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [embedOpen, setEmbedOpen] = useState<boolean>(false);
  const [embedCopied, setEmbedCopied] = useState<boolean>(false);

  const isEmbedMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('embed') === '1';
  }, []);

  const portfolioEmbedSnippet =
    '<iframe src="https://rykersung3105.github.io/Calgary-Rezoning-Spatial-Analysis/?embed=1" title="Calgary Rezoning Spatial Analysis" width="100%" height="860" style="border: 1px solid #233B57; border-radius: 6px;" loading="lazy" allowfullscreen></iframe>';

  const handleCopyEmbedSnippet = () => {
    navigator.clipboard?.writeText(portfolioEmbedSnippet).catch(() => {});
    setEmbedCopied(true);
    window.setTimeout(() => setEmbedCopied(false), 1800);
  };

  const loadStaticSnapshot = useCallback(async (): Promise<LiveAnalysisBundle> => {
    const baseUrl = import.meta.env.BASE_URL || './';
    const snapshotUrl = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}data/calgary-snapshot.json.gz`;
    const res = await fetch(snapshotUrl);
    if (!res.ok) {
      throw new Error(`Static snapshot HTTP ${res.status}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return (await res.json()) as LiveAnalysisBundle;
    }

    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('Browser lacks DecompressionStream support for gzip snapshot');
      }
      const ds = new DecompressionStream('gzip');
      const decompressedStream = new Blob([bytes]).stream().pipeThrough(ds);
      const text = await new Response(decompressedStream).text();
      return JSON.parse(text) as LiveAnalysisBundle;
    }

    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as LiveAnalysisBundle;
  }, []);

  const fetchAnalysis = useCallback(async (): Promise<'ready' | 'syncing' | 'error'> => {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (isLocalHost) {
      try {
        const res = await fetch('/api/analysis');
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 200 && contentType.includes('application/json')) {
          const json = await res.json();
          if (json.status === 'ready' && json.data) {
            setBundle(json.data as LiveAnalysisBundle);
            setSyncStatus({
              state: 'ready',
              step: 'Analysis bundle synced from data.calgary.ca',
              progressPct: 100,
              lastSyncedAt: json.data.meta.syncedAt,
            });
            return 'ready';
          }
        }
        if (res.status === 202 && contentType.includes('application/json')) {
          const json = await res.json();
          if (json.progress) {
            setSyncStatus(json.progress as SyncStatusResponse);
          }
          return 'syncing';
        }
      } catch {
        // Fall through to static pre-computed snapshot
      }
    }

    try {
      const data = await loadStaticSnapshot();
      setBundle(data);
      setSyncStatus({
        state: 'ready',
        step: 'Pre-computed Calgary Open Data snapshot loaded',
        progressPct: 100,
        lastSyncedAt: data.meta.syncedAt,
      });
      return 'ready';
    } catch (err) {
      setSyncStatus({
        state: 'error',
        step: 'Failed to load analysis data',
        progressPct: 0,
        errorMessage: err instanceof Error ? err.message : 'Network error',
      });
      return 'error';
    }
  }, [loadStaticSnapshot]);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | undefined;

    const pollStatus = async () => {
      try {
        const res = await fetch('/api/status');
        if (!res.ok) return;
        const st = (await res.json()) as SyncStatusResponse;
        if (cancelled) return;
        setSyncStatus(st);
        if (st.state === 'ready') {
          await fetchAnalysis();
          return;
        }
        if (st.state === 'error') {
          return;
        }
      } catch {
        // Retry on next tick
      }
      if (!cancelled) {
        pollTimer = window.setTimeout(pollStatus, 1500);
      }
    };

    (async () => {
      const outcome = await fetchAnalysis();
      if (outcome === 'syncing' && !cancelled) {
        pollTimer = window.setTimeout(pollStatus, 1500);
      }
    })();

    return () => {
      cancelled = true;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
    };
  }, [fetchAnalysis]);

  const handleTriggerSync = useCallback(
    async (appToken?: string) => {
      const isLocalHost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      if (!isLocalHost) {
        await fetchAnalysis();
        return;
      }

      try {
        setSyncStatus({
          state: 'syncing',
          step: 'Starting live SODA ingestion',
          progressPct: 5,
        });
        await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appToken }),
        });

        const poll = async () => {
          const res = await fetch('/api/status');
          if (!res.ok) return;
          const st = (await res.json()) as SyncStatusResponse;
          setSyncStatus(st);
          if (st.state === 'ready') {
            await fetchAnalysis();
            return;
          }
          if (st.state === 'error') return;
          window.setTimeout(poll, 1500);
        };
        window.setTimeout(poll, 1200);
      } catch (err) {
        setSyncStatus({
          state: 'error',
          step: 'Sync trigger failed',
          progressPct: 0,
          errorMessage: err instanceof Error ? err.message : 'Network error',
        });
      }
    },
    [fetchAnalysis]
  );

  useEffect(() => {
    if (isEmbedMode) return;
    let rafId = 0;
    const updateBar = () => {
      rafId = 0;
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      if (scrollBarRef.current) {
        scrollBarRef.current.style.width = `${pct}%`;
      }
    };
    const handleScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updateBar);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    updateBar();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [isEmbedMode]);

  useEffect(() => {
    if (isEmbedMode || typeof IntersectionObserver === 'undefined') return;
    const elements = NAV_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (elements.length === 0) return;

    const visibleIds = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id);
          } else {
            visibleIds.delete(entry.target.id);
          }
        }
        if (window.scrollY < 220) {
          setActiveSection('');
          return;
        }
        const firstActive = NAV_SECTIONS.find((s) => visibleIds.has(s.id));
        if (firstActive) {
          setActiveSection(firstActive.id);
        }
      },
      { rootMargin: '-18% 0px -68% 0px', threshold: 0 }
    );

    for (const el of elements) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [isEmbedMode]);

  const estTotal = bundle?.regressions.established176.total;
  const estCarts = bundle?.regressions.established176.wrs_new_carts;
  const estWats = bundle?.regressions.established176.wats_core;
  const estRoads = bundle?.regressions.established176.roads;
  const estWrsEx = bundle?.regressions.established176.wrs_ex_new_carts;
  const estTrees = bundle?.regressions.established176.trees;
  const rcgTotal = bundle?.regressions.establishedRcg146.total;
  const rcgWats = bundle?.regressions.establishedRcg146.wats_core;
  const rcgCarts = bundle?.regressions.establishedRcg146.wrs_new_carts;
  const rcgRoads = bundle?.regressions.establishedRcg146.roads;
  const allTotal = bundle?.regressions.allClean212.total;
  const allWats = bundle?.regressions.allClean212.wats_core;
  const allRoads = bundle?.regressions.allClean212.roads;
  const allCarts = bundle?.regressions.allClean212.wrs_new_carts;
  const gfTotal = bundle?.regressions.greenfield36.total;

  const ccfLagMinus1 = bundle?.ccfSeries.wrs_new_carts.find((p) => p.lag === -1);
  const ccfLag0 = bundle?.ccfSeries.wrs_new_carts.find((p) => p.lag === 0);
  const ccfLag1 = bundle?.ccfSeries.wrs_new_carts.find((p) => p.lag === 1);
  const partialMmRow = bundle?.partialSpearman.find((r) => r.key === 'mm_ground');

  return (
    <div className="min-h-screen bg-[#0B1522] text-[#F1F5F9]">
      {/* Top Navigation */}
      {!isEmbedMode && (
      <header className="sticky top-0 z-40 border-b border-[#254E7A] bg-[#16385B]/95 backdrop-blur-sm">
        <div
          ref={scrollBarRef}
          className="h-[2px] bg-[#94A3B8] transition-[width] duration-150"
          style={{ width: '0%' }}
          aria-hidden="true"
        />

        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-6 px-6 py-3.5">
          <a
            href="#top"
            className="font-display text-xl font-bold uppercase tracking-[0.04em] text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            Calgary Rezoning Spatial Analysis
          </a>

          <nav
            className="hidden md:flex items-center gap-4 font-display text-[15px] font-semibold uppercase tracking-[0.05em] text-[#CBD5E1] xl:gap-5 xl:text-base"
            aria-label="Primary sections"
          >
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? 'true' : undefined}
                  className={`transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#84CC6C] underline decoration-[#84CC6C] decoration-2 underline-offset-8'
                      : 'text-[#CBD5E1] hover:text-white hover:underline decoration-[#94A3B8] underline-offset-8'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 items-center justify-center border border-[#2B4769] bg-[#0B1522] text-[#E2E8F0] transition-colors hover:border-[#3B628E] hover:text-white md:hidden cursor-pointer"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile sections"
            className="border-t border-[#233B57] bg-[#0D1A29] px-6 py-3 md:hidden"
          >
            <div className="grid grid-cols-2 gap-2 font-display text-base font-semibold uppercase tracking-[0.04em] text-[#CBD5E1]">
              {NAV_SECTIONS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => setMobileNavOpen(false)}
                    className={`border px-3 py-2 transition-colors ${
                      isActive
                        ? 'border-[#84CC6C]/60 bg-[#142840] text-[#84CC6C]'
                        : 'border-[#233B57] bg-[#0B1522] hover:border-[#3B628E] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </div>
          </nav>
        )}
      </header>
      )}

      <main id="top">
        {/* HERO & EXECUTIVE HOOK */}
        <section className="border-b border-[#233B57] bg-[#0D1A29] py-14 lg:py-20">
          <div className="mx-auto max-w-[1160px] px-6">
            <div className="flex flex-wrap items-center gap-2 font-muted text-xs text-[#94A3B8]">
              <span className="font-sans font-medium text-[#F8FAFC]">{projectMeta.authors}</span>
              <span aria-hidden="true">·</span>
              <span>{projectMeta.courseTerm}</span>
              <span aria-hidden="true">·</span>
              <span>{projectMeta.institution}</span>
            </div>

            <div className="mt-6">
              <h1 className="max-w-3xl font-display text-[clamp(2.6rem,4.6vw,4.1rem)] font-extrabold leading-[1.04] tracking-[-0.01em] text-[#F8FAFC]">
                Infill Permitting &amp; Infrastructure Strain Under Calgary’s Blanket Rezoning
              </h1>
              <p className="mt-6 text-base leading-relaxed text-[#CBD5E1]">
                Neighborhood maps often show new density homes and physical infrastructure 311 calls clustering in the exact same older districts, sparking debate over whether Calgary’s 2024–2026 blanket rezoning overloaded local pipes and streets despite City Administration reporting that fewer than{' '}
                <strong className="font-semibold text-[#F8FAFC]">1% of approved infill homes</strong> required public infrastructure upgrades (Choi, 2025). Across {bundle ? bundle.meta.quarters.length : 20} quarters of Calgary Open Data, we separate early <strong className="font-semibold text-[#F8FAFC]">Development Permits</strong> (builders applying for approval) from <strong className="font-semibold text-[#F8FAFC]">completed homes</strong> (finalized Building Permits where residents actually move in), pairing parcel-level HDBSCAN clustering and Community District Bivariate LISA with a built-in move-in check: <strong className="font-semibold text-[#F8FAFC]">Waste &amp; Recycling Services (WRS) New Carts*</strong> (where <strong className="font-semibold text-[#F8FAFC]">*</strong> marks our positive control, an expected cart-delivery surge confirming our models detect real household arrivals). Finally, our spatial ANCOVA regression ladder (OLS, SEM, and GWR) holds pre-policy 311 demand, building age, dwelling density, suites, and apartments steady to pinpoint where real service pressure occurs.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-[#233B57] pt-5">
                <a
                  href="#analysis"
                  className="inline-flex items-center gap-2 bg-[#1B426E] border border-[#3B6B9B] px-5 py-2.5 font-display text-sm font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#254E7A] whitespace-nowrap"
                >
                  <span>Explore Spatial Visualizations</span>
                </a>
                <a
                  href="https://www.calgary.ca/planning/projects/rezoning.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 border border-[#2B4769] bg-[#101E30] px-5 py-2.5 font-display text-sm font-bold uppercase tracking-[0.06em] text-[#E2E8F0] transition-colors hover:border-[#3B628E] hover:text-white whitespace-nowrap"
                >
                  <span>Background Context</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                </a>
              </div>
            </div>

            {syncStatus.state !== 'ready' && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#233B57] bg-[#101E30] px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5 text-[#F1F5F9]">
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-[#94A3B8] ${
                      syncStatus.state === 'syncing' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{syncStatus.step}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[#94A3B8] tabular-nums">
                  <span>{syncStatus.progressPct}%</span>
                  {syncStatus.state === 'error' && (
                    <button
                      type="button"
                      onClick={() => handleTriggerSync()}
                      className="text-[#F8FAFC] underline cursor-pointer"
                    >
                      Retry Sync
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Full-Width 4-Column Study Parameters Strip */}
            <div className="mt-10 grid grid-cols-2 border border-[#233B57] bg-[#101E30] lg:grid-cols-4">
              <div className="border-b border-r border-[#233B57] p-5 lg:border-b-0">
                <span className="block font-muted text-xs text-[#94A3B8]">Study Area</span>
                <span className="mt-1 block font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
                  {bundle
                    ? `${bundle.meta.allCleanCount} of ${bundle.meta.residentialCommunitiesCount}`
                    : '212 of 218'}
                </span>
                <span className="mt-0.5 block font-muted text-xs text-[#94A3B8]">
                  {bundle
                    ? `Residential districts (6 nascent <4-lot edges excluded)`
                    : 'Residential districts (6 nascent <4-lot edges excluded)'}
                </span>
              </div>
              <div className="border-b border-[#233B57] p-5 lg:border-b-0 lg:border-r">
                <span className="block font-muted text-xs text-[#94A3B8]">Quarterly Window</span>
                <span className="mt-1 block font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
                  {bundle ? `${bundle.meta.quarters.length} Quarters` : '20 Quarters'}
                </span>
                <span className="mt-0.5 block font-muted text-xs text-[#94A3B8]">
                  {bundle
                    ? `${bundle.meta.quarters[0]} – ${bundle.meta.quarters[bundle.meta.quarters.length - 1]} (Pre, Active & Post-Repeal)`
                    : '2022 Q1 – 2026 Q4 (Pre, Active & Post-Repeal)'}
                </span>
              </div>
              <div className="border-r border-[#233B57] p-5">
                <span className="block font-muted text-xs text-[#94A3B8]">Service Requests</span>
                <span className="mt-1 block font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
                  {bundle
                    ? `${bundle.meta.total311Requests.toLocaleString()} Physical 311`
                    : '981,493 Physical 311'}
                </span>
                <span className="mt-0.5 block font-muted text-xs text-[#94A3B8]">
                  {bundle
                    ? `Paired with ${bundle.meta.totalDevPermits.toLocaleString()} Dev & ${bundle.meta.completedPermitsTotal.toLocaleString()} Completed Permits`
                    : 'Paired with 9,751 Dev & 46,430 Completed Permits'}
                </span>
              </div>
              <div className="p-5">
                <span className="block font-muted text-xs text-[#94A3B8]">Two-Stage Pipeline</span>
                <span className="mt-1 block font-mono text-[15px] xl:text-base font-semibold text-[#F8FAFC]">
                  Clusters · Lags · Regression
                </span>
                <span className="mt-0.5 block font-muted text-xs text-[#94A3B8]">
                  {bundle
                    ? `${bundle.meta.hdbscanEstClusters} Infill Clusters · Est. N = ${bundle.meta.establishedCount} (R-CG N = ${bundle.meta.establishedRcgCount})`
                    : '197 Infill Clusters · Est. N = 176 (R-CG N = 146)'}
                </span>
              </div>
            </div>

            <nav
              aria-label="Report chapters"
              className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#233B57] pt-4 font-display text-sm font-semibold uppercase tracking-[0.05em] text-[#94A3B8]"
            >
              <span className="font-semibold text-[#F8FAFC]">Sections:</span>
              {NAV_SECTIONS.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  className="hover:text-[#F8FAFC] whitespace-nowrap transition-colors"
                >
                  {item.numbered}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* SECTION 01: INTRODUCTION & RESEARCH DESIGN */}
        <section id="introduction" className="scroll-mt-20 bg-[#0B1522] pt-14 pb-10 lg:pt-16 lg:pb-12">
          <div className="mx-auto max-w-[1160px] px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="lg:sticky lg:top-24">
                  <div className="border-b-2 border-[#254E7A] pb-4">
                    <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">01. Introduction</span>
                    <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC]">
                      Research Design &amp; Hypotheses
                    </h2>
                  </div>
                </div>
              </div>

              <div className="space-y-8 lg:col-span-8">
                {/* Narrative Opening */}
                <div className="space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                  <p className="editorial-dropcap">
                    Calgary’s experiment with citywide blanket rezoning (August 6, 2024 to August 4, 2026) became one of North America’s most closely watched municipal zoning reforms. Growing out of <em>Home is Here: The City of Calgary’s Housing Strategy (2024–2030)</em> (City of Calgary, 2024b) and enacted through <strong className="font-medium text-[#F8FAFC]">Bylaw 21P2024</strong> amending <strong className="font-medium text-[#F8FAFC]">Land Use Bylaw 1P2007</strong> (City of Calgary, 2024a, 2026a), City Council replaced Calgary’s default single- and semi-detached districts (R-C1, R-C2, R-1, and R-2) with <strong className="font-medium text-[#F8FAFC]">R-CG (Residential: Grade-Oriented Infill)</strong>. That shift allowed builders to construct rowhouses, townhouses, duplexes, and backyard suites across established neighborhoods without parcel-by-parcel rezoning hearings at a time when the Calgary CMA faced{' '}
                    <strong className="font-semibold text-[#F8FAFC]">15% core housing need</strong> in 2024 even while leading Canada in housing starts (School of Cities, University of Toronto, 2025).
                  </p>
                  <p>
                    Public debate soon centered on whether concentrated density homes were straining aging water mains, neighborhood streets, waste pickup, and urban trees. Following sustained pushback, Council repealed citywide base rezoning effective <strong className="font-medium text-[#F8FAFC]">August 4, 2026</strong>, returning roughly 99% of affected properties to prior zoning unless a permit was already approved or under review (City of Calgary, 2026b). Yet City Manager Maggie Choi’s infrastructure briefing reported that fewer than{' '}
                    <strong className="font-semibold text-[#F8FAFC]">1% of approved infill homes</strong> triggered new public infrastructure upgrades (Choi, 2025).
                  </p>
                  <p>
                    Testing that discrepancy fairly requires separating <strong className="font-medium text-[#F8FAFC]">Development Permits</strong> (early developer filings signaling policy intent) from <strong className="font-medium text-[#F8FAFC]">completed homes</strong> (finalized Building Permits where residents actually occupy units, per Somerville, 2001), while removing subjective <strong className="font-medium text-[#F8FAFC]">Community &amp; Bylaw Services (CBS)</strong> neighbor complaints so our 311 metrics track physical public assets: <strong className="font-medium text-[#F8FAFC]">Water Services (WATS)</strong> pipes and drainage, neighborhood <strong className="font-medium text-[#F8FAFC]">Roads</strong>, routine <strong className="font-medium text-[#F8FAFC]">Waste &amp; Recycling Services (WRS)</strong> operations, street <strong className="font-medium text-[#F8FAFC]">Trees</strong>, and <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> (where <strong className="font-medium text-[#F8FAFC]">*</strong> marks our <em>positive control</em>: an expected move-in cart spike confirming our spatial models detect genuine household arrivals).
                  </p>
                  <p>
                    To walk through this test step by step, Section 02 reviews the urban housing pipeline and spatial-econometric literature, and Section 03 details our open-data residential masking, dual housing cohorts, and six-variable model design. Section 04 then presents three progressive empirical stages covering parcel clustering, quarterly completion lags, and controlled spatial regressions across four neighborhood strata, before Section 05 synthesizes targeted infrastructure recommendations and civic data-ethics safeguards.
                  </p>
                </div>

                {/* Policy & Zoning Terminology Primer */}
                <div className="border border-[#233B57] bg-[#101E30] p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#233B57] pb-2.5">
                    <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                      Key Land Use Districts Under Bylaw 1P2007
                    </span>
                    <span className="font-muted text-xs text-[#94A3B8]">
                      Source: City of Calgary (2024a, 2026a)
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#F8FAFC]">R-CG</span>
                      <h3 className="mt-1 font-serif text-sm font-semibold text-[#F8FAFC]">
                        Residential: Grade-Oriented Infill
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                        Primary base district of the 2024 blanket rezoning for established neighborhoods. Permits single-detached, semi-detached, duplex, and rowhouse buildings, plus secondary or backyard suites, with direct ground-level entries.
                      </p>
                    </div>
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#F8FAFC]">R-G</span>
                      <h3 className="mt-1 font-serif text-sm font-semibold text-[#F8FAFC]">
                        Residential: Low Density Mixed Housing
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                        Low-density mixed-housing district applied mainly in developing, master-planned greenfield suburbs. Enables cottages, duplexes, rowhouses, and suites within a single flexible residential zone.
                      </p>
                    </div>
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#F8FAFC]">H-GO</span>
                      <h3 className="mt-1 font-serif text-sm font-semibold text-[#F8FAFC]">
                        Housing: Grade Oriented
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                        Higher-intensity grade-oriented townhouse and stacked-townhouse district applied selectively near Main Streets, transit nodes, and Local Area Plan corridors, regulated primarily by Floor Area Ratio.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Central Research Question */}
                <div className="pt-2">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Central Research Question
                  </span>
                  <p className="mt-2 font-serif text-xl italic leading-relaxed text-[#F8FAFC]">
                    “Across Calgary’s 2024–2026 blanket rezoning window and post-repeal build completions, did concentrated density unit clusters lead to localized spikes in physical infrastructure 311 requests, and how much of that link remains beyond expected resident move-in cart deliveries once pre-policy demand, building age, and neighborhood density are held constant?”
                  </p>
                </div>

                {/* Hypotheses Stack */}
                <div className="space-y-6">
                  <div className="border-b border-[#233B57] pb-5">
                    <h3 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                      <span className="mr-2 font-display text-sm font-bold uppercase tracking-[0.06em] text-[#84CC6C]">H₁</span>
                      Parcel Clusters &amp; Staggered Completions
                    </h3>
                    <p className="mt-2 text-sm leading-[1.75] text-[#CBD5E1]">
                      Development Permit filings surged around the August 2024 enactment and cooled rapidly after the August 2026 repeal, whereas finalized density unit completions concentrate inside dense parcel-level HDBSCAN street corridors across Established Calgary and keep finishing past repeal due to multi-quarter construction timelines.
                    </p>
                    <p className="mt-2 font-muted text-[11px] text-[#94A3B8]">
                      Test: Stage A Parcel HDBSCAN (min = 5) &amp; Bivariate Local Moran’s I (LISA)
                    </p>
                  </div>

                  <div className="border-b border-[#233B57] pb-5">
                    <h3 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                      <span className="mr-2 font-display text-sm font-bold uppercase tracking-[0.06em] text-[#84CC6C]">H₂</span>
                      Move-In Cart Deliveries vs. Fixed Pipes and Streets
                    </h3>
                    <p className="mt-2 text-sm leading-[1.75] text-[#CBD5E1]">
                      Once quarterly series are detrended for routine summer-winter cycles and aligned to construction completion, newly finished density homes trigger an immediate peak in <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> around move-in, whereas shared fixed utilities (<strong className="font-medium text-[#F8FAFC]">WATS Core</strong> water/sewer mains, <strong className="font-medium text-[#F8FAFC]">Roads</strong>, operational waste, and <strong className="font-medium text-[#F8FAFC]">Trees</strong>) remain flat near zero.
                    </p>
                    <p className="mt-2 font-muted text-[11px] text-[#94A3B8]">
                      Test: Seasonal + Linear Detrended CCF (-4Q..+4Q) &amp; Partial Spearman Rank Matrix
                    </p>
                  </div>

                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                      <span className="mr-2 font-display text-sm font-bold uppercase tracking-[0.06em] text-[#84CC6C]">H₃</span>
                      Baseline Persistence, Strict R-CG Pipe Sensitivity &amp; Developing Suburban Growth
                    </h3>
                    <p className="mt-2 text-sm leading-[1.75] text-[#CBD5E1]">
                      Holding pre-policy 311 demand, building age, dwelling density, interior suites, and apartments steady eliminates the raw density unit slope on Total Physical 311, Roads, operational waste, and Trees across Established Calgary while preserving strong <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> move-in demand, and disaggregating strict R-CG blanket districts (N = 146) versus citywide residential districts (N = 212) pinpoints where localized water/sewer and developing suburban servicing pressures emerge.
                    </p>
                    <p className="mt-2 font-muted text-[11px] text-[#94A3B8]">
                      Test: ANCOVA OLS -&gt; SEM -&gt; GWR across Established (176), Strict R-CG (146), All (212) &amp; Greenfield (36)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 02: LITERATURE REVIEW */}
        <section
          id="literature"
          className="scroll-mt-20 bg-[#0B1522] py-10 lg:py-12"
        >
          <div className="mx-auto max-w-[1160px] px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="lg:sticky lg:top-24">
                  <div className="border-b-2 border-[#254E7A] pb-4">
                    <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">02. Literature Review</span>
                    <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC]">
                      Theoretical Pillars
                    </h2>
                  </div>

                  {/* Margin Note */}
                  <div className="mt-6 text-xs leading-relaxed text-[#CBD5E1]">
                    <span className="block font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                      Margin Note · Build Pipelines
                    </span>
                    <p className="mt-1.5">
                      Büchler &amp; Lutz (2024) and Somerville (2001) remind us that zoning changes unfold in stages: permits capture <strong className="text-[#F8FAFC]">policy intent</strong> immediately, while actual homes finish construction and add residents months or years later.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-8 lg:col-span-8">
                {/* Pillar 1 */}
                <article className="border-b border-[#233B57] pb-7">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Pillar 01 · Housing Supply &amp; Construction Pipelines
                  </span>
                  <h3 className="mt-1.5 font-serif text-2xl font-bold text-[#F8FAFC]">
                    Policy Intent vs. Completed Units &amp; Political Backlash
                  </h3>
                  <p className="mt-3 text-base leading-[1.75] text-[#CBD5E1]">
                    Empirical studies of broad upzoning consistently show that redevelopment never spreads out like a smooth blanket. Büchler and Lutz (2024) show that density housing clusters where older zoning rules previously held land back and market rents make rebuilding worthwhile, while Greenaway-McGrevy and Phillips (2023) demonstrate in Auckland that multi-unit construction arrives in sequential cohorts over multiple years. Critically, Somerville (2001) shows why housing analysts separate <strong className="font-medium text-[#F8FAFC]">early permit filings</strong> from <strong className="font-medium text-[#F8FAFC]">completed buildings</strong>: builders file Development Permits quickly when policy options open, whereas crews take many months to finish construction, pass inspections, and welcome new residents. Pairing those supply lags with Been, Ellen, and O’Regan (2025) and School of Cities (2025) explains Calgary’s sharp political clash: even with 15% CMA-wide core housing need, visible construction sites sparked enough concern over neighborhood crowding to push Council toward the August 4, 2026 repeal while thousands of permitted units were still being built.
                  </p>
                </article>

                {/* Pillar 2 */}
                <article className="border-b border-[#233B57] pb-7">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Pillar 02 · Confounding Traits &amp; Positive Controls
                  </span>
                  <h3 className="mt-1.5 font-serif text-2xl font-bold text-[#F8FAFC]">
                    Separating Legacy Neighborhood Wear from New Household Arrivals
                  </h3>
                  <p className="mt-3 text-base leading-[1.75] text-[#CBD5E1]">
                    Opponents of citywide rezoning often pointed to busy 311 maps as proof that duplexes and rowhouses were breaking neighborhood pipes and roads, colliding with City Manager Maggie Choi’s (2025) finding that fewer than 1% of approved infill homes triggered new public infrastructure spending. Making sense of that gap takes two smart data filters. First, older central neighborhoods naturally carry decades-old water mains, maturing street trees, and frost-heaved pavement that already generate far more daily 311 calls long before rezoning began. Second, bundling every 311 service call into one bucket blurs two very different things: expected household arrivals (like ordering brand-new garbage, recycling, and compost carts when residents move in) versus structural damage to shared water mains or streets. Breaking 311 tickets into separate physical channels and treating <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> as a built-in positive control ensures we can verify real residential occupancy while testing pipe and street strain fairly alongside secondary suites, apartments, building age, and dwelling density.
                  </p>
                </article>

                {/* Pillar 3 */}
                <article>
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Pillar 03 · Quantitative Spatial Methods
                  </span>
                  <h3 className="mt-1.5 font-serif text-2xl font-bold text-[#F8FAFC]">
                    Parcel Density Clustering, Change of Support &amp; Spatial Regressions
                  </h3>
                  <p className="mt-3 text-base leading-[1.75] text-[#CBD5E1]">
                    Our spatial pipeline solves a classic challenge known in geography as the <strong className="font-medium text-[#F8FAFC]">Change of Support Problem</strong> (Gotway &amp; Young, 2002): Building Permits record exact street addresses, whereas Calgary snaps public 311 tickets to Community District center points for privacy. Rather than forcing address points and neighborhood totals onto mismatched shapes, we keep each dataset at the scale that matches how it was recorded. First, we group completed density home coordinates directly using <strong className="font-medium text-[#F8FAFC]">HDBSCAN</strong> (Ester et al., 1996; Campello, Moulavi, &amp; Sander, 2013), an adaptive density-clustering tool that automatically finds genuine street-corridor build pockets across both compact urban blocks and larger suburban lots while filtering isolated one-off projects as background noise. Next, we pair neighborhood rates using <strong className="font-medium text-[#F8FAFC]">Bivariate Local Moran’s I</strong> (Anselin, 1995), lag correlations, and Partial Spearman ranks. Finally, Stage B adapts the sequential regression ladder of Greene, Robinson, and Millward (2018) inside a lagged-baseline ANCOVA model: running Ordinary Least Squares (OLS), upgrading to a Queen-contiguity <strong className="font-medium text-[#F8FAFC]">Spatial Error Model (SEM)</strong> to clear leftover neighbor error clustering, and fitting <strong className="font-medium text-[#F8FAFC]">Geographically Weighted Regression (GWR)</strong> (Brunsdon, Fotheringham, &amp; Charlton, 1996) to see where local responses differ across Calgary.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 03: DATA & METHODS */}
        <section id="methods" className="scroll-mt-20 bg-[#0B1522] py-10 lg:py-12">
          <div className="mx-auto max-w-[1160px] px-6">
            <div>
              <div className="border-b-2 border-[#254E7A] pb-4">
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">03. Data &amp; Methods</span>
                <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC] lg:text-4xl">
                  Open Data Cleaning, Aggregation &amp; Spatial Regression
                </h2>
              </div>
              <div className="mt-4 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  Instead of relying on static 2021 Census counts, all five datasets stream from the City of Calgary SODA Open Data portal (<span className="font-medium text-[#F8FAFC]">data.calgary.ca</span>) and share one flat metric coordinate frame (<span className="font-medium text-[#F8FAFC]">UTM Zone 11N / EPSG:32611</span>). From January 1, 2022 through{' '}
                  <span className="font-medium text-[#F8FAFC]">
                    {bundle ? bundle.meta.latest311Date : '2026-12-03'}
                  </span>
                  , the pipeline processes{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.totalDevPermits.toLocaleString() : '9,751'}
                  </strong>{' '}
                  infill Development Permits,{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.completedPermitsTotal.toLocaleString() : '46,430'}
                  </strong>{' '}
                  completed residential Building Permits ({bundle ? bundle.meta.completedUnitsTotal.toLocaleString() : '94,489'} total housing units),{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.total311Requests.toLocaleString() : '981,493'}
                  </strong>{' '}
                  physical-infrastructure 311 requests, and{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.totalResidentialParcels.toLocaleString() : '579,455'}
                  </strong>{' '}
                  condo-normalized Property Assessment land parcels (compared against{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.prePolicyParcelTotal.toLocaleString() : '559,311'}
                  </strong>{' '}
                  pre-policy residential lots).
                </p>
                <p>
                  To keep every spatial test consistent, we track two distinct housing cohorts with transparent roles. First, our <strong className="font-medium text-[#F8FAFC]">post-enactment occupied completions cohort</strong> anchors Map 1, Stage A HDBSCAN and lag correlations, Bivariate LISA, Partial Spearman ranks, and Stage B ANCOVA models (all normalized by <span className="font-medium text-[#E2E8F0]">policy_parcels_2025</span>), counting every unit physically completed and ready for occupancy after August 6, 2024 regardless of application date. That occupied pool totals{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle?.meta.post24CompletedMmUnits?.toLocaleString() ?? '14,611'}
                  </strong>{' '}
                  density ground units citywide (<strong className="font-semibold text-[#F8FAFC]">{bundle?.meta.estPost24MmUnits?.toLocaleString() ?? '5,067'}</strong> in Established districts and <strong className="font-semibold text-[#F8FAFC]">{bundle?.meta.gfPost24MmUnits?.toLocaleString() ?? '9,544'}</strong> in Greenfield suburbs), alongside{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle?.meta.post24CompletedImprSuiteUnits?.toLocaleString() ?? '6,376'}
                  </strong>{' '}
                  interior improvement suites and{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle?.meta.post24CompletedAptUnits?.toLocaleString() ?? '21,229'}
                  </strong>{' '}
                  apartment units. Second, Figure 2 tracks the <strong className="font-medium text-[#F8FAFC]">policy-window-applied lifecycle cohort</strong> (permits filed during the August 6, 2024 to August 4, 2026 active rezoning window), capturing{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.pwCompletedNonSfdUnits.toLocaleString() : '16,484'}
                  </strong>{' '}
                  completed non-single-detached units (<strong className="font-semibold text-[#F8FAFC]">{bundle ? bundle.meta.pwCompletedMmUnits.toLocaleString() : '7,891'}</strong> density units), where{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? `${bundle.meta.pwPostRepealPct.toFixed(1)}%` : '28.6%'} ({bundle ? bundle.meta.pwPostRepealNonSfdUnits.toLocaleString() : '4,718'} units)
                  </strong>{' '}
                  finished after repeal and{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.activePipelineNonSfdUnits.toLocaleString() : '23,402'}
                  </strong>{' '}
                  pipeline units remain under construction.
                </p>
              </div>
            </div>

            <PipelineDiagram />

            <p className="mt-4 text-base leading-[1.75] text-[#CBD5E1]">
              Because our pre-policy baseline spans <strong className="font-semibold text-[#F8FAFC]">2.59 years</strong> (Jan 1, 2022 to Aug 5, 2024) while the post-enactment window spans <strong className="font-semibold text-[#F8FAFC]">2.33 years</strong> (Aug 6, 2024 through {bundle ? bundle.meta.latest311Date : 'Dec 3, 2026'}), every 311 rate is annualized using exact elapsed days, and partial <strong className="font-medium text-[#F8FAFC]">2026 Q4</strong> is prorated accordingly so late-2026 counts are never understated. Programmatic text classification parses all {bundle ? bundle.meta.completedPermitsTotal.toLocaleString() : '46,430'} permit descriptions to separate ground-oriented density units (rowhouses, townhouses, semi-detached homes, triplexes/fourplexes, and backyard suites) from interior basement suite retrofits and multi-storey apartments, while rule-based matching on {bundle ? bundle.meta.total311Requests.toLocaleString() : '981,493'} <span className="font-medium text-[#E2E8F0]">service_name</span> prefixes isolates shared pipes, roads, operational waste, trees, and <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> from subjective CBS and Bylaw disputes.
            </p>

            {/* Policy Evaluation Timeline Graphic */}
            <div className="mt-7">
              <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                Policy Evaluation Timeline
              </span>

              {(() => {
                const latestFmt = formatTimelineDate(bundle?.meta.latest311Date);
                const nodes = [
                  {
                    cx: 160,
                    num: '01',
                    monthYear: 'Jan 2022',
                    monthDay: 'Jan 1',
                    label: 'Baseline Start',
                    ring: '#3B628E',
                    labelColor: '#CBD5E1',
                  },
                  {
                    cx: 430,
                    num: '02',
                    monthYear: 'Aug 2024',
                    monthDay: 'Aug 6',
                    label: 'Rezoning Enacted',
                    ring: '#84CC6C',
                    labelColor: '#84CC6C',
                  },
                  {
                    cx: 700,
                    num: '03',
                    monthYear: 'Aug 2026',
                    monthDay: 'Aug 4',
                    label: 'Rezoning Repealed',
                    ring: '#84CC6C',
                    labelColor: '#84CC6C',
                  },
                  {
                    cx: 970,
                    num: '04',
                    monthYear: latestFmt.monthYear,
                    monthDay: latestFmt.monthDay,
                    label: 'Latest Open Data',
                    ring: '#3B628E',
                    labelColor: '#CBD5E1',
                  },
                ];

                return (
                  <svg
                    viewBox="0 0 1112 194"
                    className="mt-2 h-auto w-full"
                    role="img"
                    aria-label={`Policy evaluation timeline from January 1, 2022 baseline start, to August 6, 2024 blanket rezoning enacted, August 4, 2026 rezoning repealed, through ${latestFmt.monthYear} latest open data.`}
                  >
                    <text
                      x="295"
                      y="20"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="14"
                      fontWeight="600"
                      letterSpacing="0.04em"
                      fontFamily="var(--font-display)"
                    >
                      Pre-Policy Baseline
                    </text>
                    <text
                      x="565"
                      y="20"
                      textAnchor="middle"
                      fill="#84CC6C"
                      fontSize="14"
                      fontWeight="600"
                      letterSpacing="0.04em"
                      fontFamily="var(--font-display)"
                    >
                      Active Blanket Window (24 mos)
                    </text>
                    <text
                      x="835"
                      y="20"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="14"
                      fontWeight="600"
                      letterSpacing="0.04em"
                      fontFamily="var(--font-display)"
                    >
                      Post-Repeal Finishes
                    </text>

                    <rect x="6" y="79" width="424" height="14" fill="#254E7A" />
                    <rect x="430" y="79" width="270" height="14" fill="#84CC6C" fillOpacity="0.82" />
                    <rect x="700" y="79" width="382" height="14" fill="#254E7A" />
                    <polygon points="1080,68 1106,86 1080,104" fill="#254E7A" />

                    {nodes.map((node) => (
                      <g key={node.num}>
                        <circle
                          cx={node.cx}
                          cy="86"
                          r="52"
                          fill="#0B1522"
                          stroke={node.ring}
                          strokeWidth="5.5"
                        />
                        <circle
                          cx={node.cx}
                          cy="86"
                          r="44"
                          fill="none"
                          stroke="#1E334D"
                          strokeWidth="1"
                        />
                        <text
                          x={node.cx}
                          y="82"
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize="17"
                          fontWeight="700"
                          fontFamily="var(--font-display)"
                        >
                          {node.monthYear}
                        </text>
                        <text
                          x={node.cx}
                          y="101"
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="13"
                          fontFamily="var(--font-display)"
                        >
                          {node.monthDay}
                        </text>

                        <circle
                          cx={node.cx}
                          cy="138"
                          r="15"
                          fill="#0B1522"
                          stroke={node.ring}
                          strokeWidth="2"
                        />
                        <text
                          x={node.cx}
                          y="142.5"
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize="13"
                          fontWeight="600"
                          fontFamily="var(--font-display)"
                        >
                          {node.num}
                        </text>

                        <text
                          x={node.cx}
                          y="176"
                          textAnchor="middle"
                          fill={node.labelColor}
                          fontSize="12.5"
                          fontWeight="500"
                          fontFamily="var(--font-sans)"
                        >
                          {node.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                );
              })()}
            </div>

            {/* Dataset Provenance Table */}
            <div className="mt-8 overflow-x-auto border border-[#233B57] bg-[#101E30]">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[#254E7A] bg-[#142840] text-[#CBD5E1]">
                    <th className="px-4 py-3 font-medium">Dataset (data.calgary.ca)</th>
                    <th className="px-4 py-3 font-medium">Window</th>
                    <th className="px-4 py-3 font-medium">Cleaning &amp; Filtering Protocol</th>
                    <th className="px-4 py-3 font-medium">Analytical Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#20354F] text-[#CBD5E1]">
                  {CORE_DATASETS.map((row, idx) => (
                    <tr
                      key={row.dataset}
                      className={`align-top ${idx % 2 === 1 ? 'bg-[#12243A]/60' : 'bg-[#0D1A29]'}`}
                    >
                      <td className="px-4 py-3.5 font-medium text-[#F8FAFC]">{row.dataset}</td>
                      <td className="px-4 py-3.5 font-medium text-[#E2E8F0] whitespace-nowrap">
                        {row.temporalCoverage}
                      </td>
                      <td className="px-4 py-3.5 leading-relaxed">{row.filterCriteria}</td>
                      <td className="px-4 py-3.5 leading-relaxed font-muted text-[#94A3B8]">
                        {row.analyticalRole}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Data Cleaning Steps (Unboxed Text) */}
            <div className="mt-10">
              <div className="border-b-2 border-[#254E7A] pb-3">
                <h3 className="font-serif text-xl font-bold text-[#F8FAFC]">
                  Data Aggregation Steps
                </h3>
              </div>
              <div className="mt-4 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  <strong className="text-[#F8FAFC]">1. Residential Masking &amp; Zoning Strata:</strong>{' '}
                  Removing industrial parks, YYC Airport, Nose Hill, Fish Creek, and non-residential utility strips trims Calgary’s {bundle ? bundle.meta.totalMunicipalAreas : 308} official boundaries down to {bundle ? bundle.meta.residentialCommunitiesCount : 218} residential districts ({bundle ? bundle.meta.allCleanCount : 212} after screening 6 nascent subdivisions with fewer than 4 pre-policy lots), keeping empty industrial land from dragging down residential averages ({bundle ? `${bundle.meta.unmaskedMeanMmPer1k.toFixed(2)} vs. ${bundle.meta.maskedMeanMmPer1k.toFixed(2)}` : '23.17 vs. 33.01'} density units/1k).
                </p>
                <p>
                  <strong className="text-[#F8FAFC]">2. Condo Footprint &amp; Parcel Denominators:</strong>{' '}
                  Property Assessment tax records list each apartment condo unit separately, which would inflate lot counts if left ungrouped. Collapsing condo units onto unique parcel footprints yields accurate pre-policy ({bundle ? bundle.meta.prePolicyParcelTotal.toLocaleString() : '559,311'} lots built &le; 2023) and post-enactment ({bundle ? bundle.meta.totalResidentialParcels.toLocaleString() : '579,455'}) denominators, keeping growing developing suburban neighborhoods fairly scaled.
                </p>
                <p>
                  <strong className="text-[#F8FAFC]">3. Asset-Split 311 &amp; Move-In Carts Check:</strong>{' '}
                  To protect resident privacy, Calgary snaps public 311 coordinates to each community center point. We drop subjective Bylaw and neighbor disputes, aggregate physical infrastructure tickets to their true Community Districts across {bundle ? bundle.meta.establishedCount : 176} Established vs. {bundle ? bundle.meta.greenfieldCleanCount : 36} Greenfield neighborhoods, and split out <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> as our move-in positive control.
                </p>
              </div>
            </div>

            {/* Live 6-Category Physical Infrastructure 311 Breakdown */}
            {bundle && bundle.category311Breakdown.length > 0 && (
              <div className="mt-10">
                <p className="text-base leading-[1.75] text-[#CBD5E1]">
                  The summary table below presents the direct result of our data cleaning and SODA querying process, finalizing the study’s dependent variable across{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle.meta.total311Requests.toLocaleString()} physical service requests
                  </strong>{' '}
                  (January 2022 through {bundle.meta.latest311Date}). After filtering out subjective Community &amp; Bylaw Services (CBS) neighbor complaints, physical 311 tickets are cleanly separated into shared public infrastructure assets (streets, water mains and sewers, routine water operations, waste operations, and street trees) alongside <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> so expected household move-in cart deliveries are never confused with underground utility or road wear.
                </p>
                <div className="mt-4 overflow-x-auto border border-[#233B57] bg-[#101E30]">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#254E7A] bg-[#142840] text-[#CBD5E1]">
                        <th className="px-3 py-2.5 font-medium">Infrastructure Asset Channel</th>
                        <th className="px-3 py-2.5 font-medium">Service Prefix Filter</th>
                        <th className="px-3 py-2.5 font-medium text-right">Pre-Policy</th>
                        <th className="px-3 py-2.5 font-medium text-right">Post-Enactment</th>
                        <th className="px-3 py-2.5 font-medium text-right">Total Tickets</th>
                        <th className="px-3 py-2.5 font-medium text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#20354F] text-[#CBD5E1]">
                      {bundle.category311Breakdown.map((cat, idx) => (
                        <tr
                          key={cat.key}
                          className={
                            cat.isPositiveControl
                              ? 'bg-[#84CC6C]/10'
                              : idx % 2 === 1
                              ? 'bg-[#12243A]/60'
                              : 'bg-[#0D1A29]'
                          }
                        >
                          <td className="px-3 py-2.5 font-medium text-[#F8FAFC]">
                            <span>{cat.label}</span>
                            {cat.isPositiveControl && (
                              <span className="ml-2 inline-block border border-[#84CC6C]/50 bg-[#84CC6C]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#84CC6C]">
                                Positive Control
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-[#94A3B8]">
                            {cat.prefixHint}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {cat.prePolicyCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {cat.postEnactmentCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium text-[#F8FAFC] tabular-nums">
                            {cat.totalCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium text-[#E2E8F0] tabular-nums">
                            {cat.pctShare.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-[#254E7A] bg-[#142840] font-semibold text-[#F8FAFC]">
                        <td className="px-3 py-2.5" colSpan={2}>
                          Total Mapped Physical Infrastructure 311
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {bundle.category311Breakdown
                            .reduce((s, c) => s + c.prePolicyCount, 0)
                            .toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {bundle.category311Breakdown
                            .reduce((s, c) => s + c.postEnactmentCount, 0)
                            .toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                          {bundle.category311Breakdown
                            .reduce((s, c) => s + c.totalCount, 0)
                            .toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                          100.0%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* Map 1 Lead-In Explanation */}
            <p className="mt-10 text-base leading-[1.75] text-[#CBD5E1]">
              <strong className="font-medium text-[#F8FAFC]">Map 1</strong> shows how residential district masking and neighborhood zoning boundaries shape our citywide baseline. Switching between <strong className="font-medium text-[#F8FAFC]">Unmasked Extent (308 Areas)</strong> and <strong className="font-medium text-[#F8FAFC]">Residential Masked (218)</strong> strips away uninhabited industrial parks, airport land, and regional parks so empty non-residential polygons no longer pull the Calgary average down from {bundle ? bundle.meta.maskedMeanMmPer1k.toFixed(2) : '33.01'} to {bundle ? bundle.meta.unmaskedMeanMmPer1k.toFixed(2) : '23.17'} completed density units per 1,000 lots (with 6 nascent communities of fewer than 4 pre-policy parcels shaded light grey and excluded from regressions). Selecting the third tab, <strong className="font-medium text-[#F8FAFC]">Zoning Strata (R-CG vs. R-G)</strong>, shows why Established neighborhoods (primarily blanket-rezoned R-CG alongside established non-R-CG corridors) must be analyzed separately from master-planned developing suburban R-G subdivisions.
            </p>

            {/* Map 1 */}
            <EmbeddableFigure
              figureNumber="Map 1"
              title="Residential District Masking & Zoning Comparison (Established R-CG vs. Greenfield R-G)"
              subtitle="Toggle between all 308 municipal areas, the 218 masked residential districts, and the R-CG blanket rezoning vs. R-G greenfield strata."
              defaultCaption="Map 1: Residential district masking removes 90 non-residential parks, industrial corridors, and airport areas from Calgary’s 308 municipal polygons while separating 176 Established neighborhoods (146 Strict R-CG) from 42 Greenfield subdivisions (36 eligible)."
            >
              {bundle ? (
                <ZeroInflationMaskVisual bundle={bundle} />
              ) : (
                <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
              )}
            </EmbeddableFigure>

            {/* Dual Spatial Scale Justification */}
            <div className="my-10">
              <div className="border-b-2 border-[#254E7A] pb-3">
                <h3 className="font-serif text-xl font-bold text-[#F8FAFC]">
                  Stage A &amp; B Spatial Scale Design
                </h3>
              </div>
              <div className="mt-4 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  <strong className="text-[#F8FAFC]">Why Parcel-Level HDBSCAN for Housing Completions (Stage A):</strong>{' '}
                  Real estate redevelopment follows transit streets, corner lots, and older residential blocks rather than sitting tidily inside neighborhood boundaries. Because Building Permits carry exact parcel coordinates, running HDBSCAN directly on finished home locations finds real-world infill hotspots directly, adapting smoothly whether lots sit tightly together in urban neighborhoods or spread farther apart in suburban corridors while keeping standalone one-off builds separated as background noise.
                </p>
                <p>
                  <strong className="text-[#F8FAFC]">Why Community Districts for 311 &amp; Regressions (Stage B):</strong>{' '}
                  Because the City publishes 311 tickets snapped to each Community Centrepoint rather than individual street addresses, analyzing 311 rates, lagged time series, Bivariate LISA, and ANCOVA models at Calgary’s residential Community District scale respects the exact reporting grain of the 311 data (per Gotway &amp; Young’s 2002 Change of Support principle). Comparing <strong className="text-[#F8FAFC]">Established neighborhoods (N = 176)</strong>, <strong className="text-[#F8FAFC]">Strict R-CG blanket districts (N = 146)</strong>, <strong className="text-[#F8FAFC]">All Residential districts (N = 212)</strong>, and <strong className="text-[#F8FAFC]">Greenfield suburbs (N = 36)</strong> prevents brand-new developing subdivisions from blurring urban infill tests.
                </p>
              </div>
            </div>

            {/* Stage B Log-Linear ANCOVA Specification */}
            <div className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#254E7A] pb-3">
                <h3 className="font-serif text-xl font-bold text-[#F8FAFC]">
                  Stage B Disaggregated Log-Linear ANCOVA Model Specification
                </h3>
                <span className="font-muted text-xs text-[#94A3B8]">
                  Standardized z-scores · Lagged Baseline · Max VIF = 1.88–4.91 (&lt; 7.5)
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
                Instead of subtracting two noisy rates, an <strong className="text-[#F8FAFC]">ANCOVA (Analysis of Covariance)</strong> model predicts each community’s post-enactment physical 311 rate while holding its own pre-policy 311 rate steady, isolating what newly completed homes add on top of chronic neighborhood wear. All skewed housing completion, 311 ticket, and parcel density rates (<span className="font-medium text-[#E2E8F0]">Y</span>, <span className="font-medium text-[#E2E8F0]">X₁–X₄</span>, and <span className="font-medium text-[#E2E8F0]">X₆</span>) use <span className="font-medium text-[#E2E8F0]">ln(1 + x)</span> so extreme counts are compressed while zero-completion districts remain valid, whereas <span className="font-medium text-[#E2E8F0]">X₅</span> Median Building Age enters linearly before every variable is z-scored (<span className="font-medium text-[#E2E8F0]">0</span> = stratum mean, <span className="font-medium text-[#E2E8F0]">1</span> = 1 SD), keeping predictor overlap well bounded (<span className="font-medium text-[#E2E8F0]">Max VIF = 1.88–4.91</span>).
              </p>
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Dependent (Y)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Log Post-Enactment Physical 311 Rate</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Natural log, ln(1 + rate), of annualized tickets per 1,000 residential parcels (2.33-year post-Aug 2024 window) across Total 311 and five individual asset channels.
                  </p>
                </div>
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Explanatory (X₁)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Log Completed Density Units Rate</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Natural log, ln(1 + rate), of post-enactment occupied ground-oriented density units (rowhouses, townhouses, semi-detached, plexes, backyard suites: 14,611 citywide / 5,067 Established) per 1,000 policy parcels.
                  </p>
                </div>
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Sibling Supply (X₂, X₃)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Log Interior Suites &amp; Apartments</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Separate ln(1 + rate) controls for post-enactment completed interior improvement suites (6,376 units) and multi-storey apartments (21,229 units) per 1,000 policy parcels.
                  </p>
                </div>
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Lagged Baseline (X₄)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Log Pre-Policy Physical 311 Rate</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Natural log, ln(1 + rate), of each community’s matching annualized pre-policy 311 rate per 1,000 pre-2024 parcels (2.59-year window, Jan 2022 – Aug 2024).
                  </p>
                </div>
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Physical Control (X₅)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Median Building Age</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Linear median structure age in years from 2026 Property Assessments (standardized to z-scores), capturing older neighborhood pipes and mature streetscapes.
                  </p>
                </div>
                <div className="border border-[#233B57] bg-[#101E30] p-4">
                  <span className="font-mono font-medium text-[#84CC6C]">Physical Control (X₆)</span>
                  <p className="mt-1 font-medium text-[#F8FAFC]">Log Residential Parcel Density</p>
                  <p className="mt-1 font-muted text-[#94A3B8] leading-relaxed">
                    Natural log, ln(1 + parcels/ha), of unique residential parcels per hectare of community land area (standardized to z-scores), accounting for baseline street and cart intensity in compact districts.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04: ANALYSIS & FINDINGS */}
        <section
          id="analysis"
          className="scroll-mt-20 bg-[#0B1522] py-10 lg:py-12"
        >
          <div className="mx-auto max-w-[1160px] px-6">
            <div>
              <div className="border-b-2 border-[#254E7A] pb-4">
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">04. Analysis</span>
                <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC] lg:text-4xl">
                  Two Stage Cluster and Regression Analysis
                </h2>
              </div>
              <p className="mt-4 text-base leading-relaxed text-[#CBD5E1]">
                Our findings move step by step from where completed homes cluster and how construction timelines lag behind permit approvals (Part 1), to whether finished units trigger quarterly spikes in specific physical 311 assets (Part 2), to how baseline persistence and neighborhood strata separate genuine service signals from pre-existing neighborhood wear (Part 3).
              </p>
            </div>

            {/* Findings Part 1 */}
            <div className="mt-8">
              <div>
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                  Findings Part 1 · Hypothesis H₁ (Where &amp; When Did Housing Activity Cluster?)
                </span>
                <h3 className="mt-1 font-serif text-2xl font-bold text-[#F8FAFC]">
                  HDBSCAN Hotspots, Bivariate LISA &amp; Post-Repeal Construction Lag
                </h3>
                <p className="mt-4 text-base leading-[1.75] text-[#CBD5E1]">
                  At the address scale, running <strong className="font-medium text-[#F8FAFC]">HDBSCAN (min_cluster_size = 5, min_samples = 3 in UTM metres)</strong> on post-enactment occupied density unit completions shows that gentle-density construction concentrates along transit avenues and older urban corridors rather than spreading evenly across the map. Inside Established Calgary, just{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? bundle.meta.hdbscanEstClusters : 197} HDBSCAN clusters
                  </span>{' '}
                  capture{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? `${bundle.meta.hdbscanEstClusteredUnitPct.toFixed(1)}%` : '85.8%'}
                  </span>{' '}
                  of all{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle?.meta.estPost24MmUnits?.toLocaleString() ?? '5,067'}
                  </span>{' '}
                  completed density units ({bundle ? bundle.meta.hdbscanCityClusters : 560} clusters covering {bundle ? `${bundle.meta.hdbscanCityClusteredUnitPct.toFixed(1)}%` : '87.6%'} of {bundle?.meta.post24CompletedMmUnits?.toLocaleString() ?? '14,611'} units citywide), while standalone single-lot builds are separated as unclustered noise.
                </p>
                <p className="mt-4 text-base leading-[1.75] text-[#CBD5E1]">
                  Switching <strong className="font-medium text-[#F8FAFC]">Map 2</strong> to <strong className="font-medium text-[#F8FAFC]">Bivariate Local Moran’s I (LISA)</strong> across Established communities (N = {bundle ? bundle.meta.establishedCount : 176}; 999 conditional permutations over row-standardized Queen contiguity at exploratory unadjusted p &lt; 0.05, with formal confounder-controlled inference in Stage B ANCOVA) tests whether high completed infill in <em>this</em> community (first word) pairs with rising or falling 311 change in <em>surrounding neighbor</em> communities (second word): <strong className="font-medium text-[#F8FAFC]">High-High (HH)</strong> marks infill corridors surrounded by rising neighbor 311 calls, <strong className="font-medium text-[#F8FAFC]">High-Low (HL)</strong> marks high-infill districts surrounded by calm neighbor 311 trends, <strong className="font-medium text-[#F8FAFC]">Low-High (LH)</strong> marks low-infill districts beside higher-call neighbors, and <strong className="font-medium text-[#F8FAFC]">Low-Low (LL)</strong> marks districts quiet on both. Our move-in positive control (<strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong>) leads with{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? bundle.lisaSummary.wrs_new_carts.HH : 10} High-High hotspots
                  </span>{' '}
                  (including <em>Shaganappi, Rosscarrock, West Hillhurst, Richmond, Rosemont, Scarboro, Charleswood, Fairview, Parkhill,</em> and <em>Haysboro</em>), compared with only{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? bundle.lisaSummary.wats_core.HH : 3} High-High
                  </span>{' '}
                  on <strong className="font-medium text-[#F8FAFC]">WATS Core</strong> pipes (<em>Wildwood, Taradale,</em> and <em>Haysboro</em>) and{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? bundle.lisaSummary.total.HH : 5} High-High
                  </span>{' '}
                  on <strong className="font-medium text-[#F8FAFC]">Total Physical 311</strong> alongside{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    {bundle ? bundle.lisaSummary.total.HL : 16} High-Low resilient corridors
                  </span>{' '}
                  such as <em>Banff Trail, Capitol Hill,</em> and <em>Mount Pleasant</em> where heavy infill absorbed smoothly without neighbor 311 spillover.
                </p>
              </div>

              {/* Map 2 */}
              <EmbeddableFigure
                figureNumber="Map 2"
                title="HDBSCAN Completed Infill Clusters & Community Bivariate LISA"
                subtitle="Switch between exact Parcel HDBSCAN clusters (Established vs. Citywide) and Community District Bivariate Local Moran’s I across all six physical 311 asset categories."
                defaultCaption="Map 2: Parcel-level HDBSCAN density clusters (197 Established / 560 Citywide corridors) and N = 176 Established Community District Bivariate Local Moran’s I across Total 311 (5 HH, 16 HL), WRS New Carts* (10 HH), WATS Core (3 HH), Roads, Operational Waste, and Trees."
              >
                {bundle ? (
                  <HdbscanClusterVisual bundle={bundle} />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Lead-In Prose Directly Above Figure 1 */}
              <div className="mt-10 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  Tracking quarterly dynamics over time in <strong className="font-medium text-[#F8FAFC]">Figure 1</strong> explains why permit headlines and street-level occupancy moved on two completely different clocks. Citywide <strong className="font-medium text-[#F8FAFC]">Development Permits</strong> (policy intent) surged <strong className="font-semibold text-[#F8FAFC]">5.6×</strong> from <span className="font-semibold text-[#F8FAFC] tabular-nums">0.37</span> per 1,000 parcels in 2024 Q1 to <span className="font-semibold text-[#F8FAFC] tabular-nums">2.06</span> in 2024 Q3 right around enactment, then dropped sharply to <span className="font-semibold text-[#F8FAFC] tabular-nums">0.34</span> in 2026 Q3 and <span className="font-semibold text-[#F8FAFC] tabular-nums">0.19</span> in partial 2026 Q4 after repeal. By contrast, <strong className="font-medium text-[#F8FAFC]">completed density homes</strong> inside Established Calgary climbed steadily from <span className="font-semibold text-[#F8FAFC] tabular-nums">0.57</span> (2024 Q1) to <span className="font-semibold text-[#F8FAFC] tabular-nums">1.63</span> (2026 Q4) per 1,000 parcels as earlier approvals finished framing, servicing, and final inspection, lifting move-in <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> orders while total physical 311 volume continued its predictable warm-weather seasonality.
                </p>
              </div>

              {/* Figure 1 (Quarterly Trajectory) */}
              <EmbeddableFigure
                figureNumber="Figure 1"
                title={`Quarterly Development Permits, Completed Units & 311 Requests (${bundle ? bundle.meta.quarters[0] : '2022 Q1'} – ${bundle ? bundle.meta.quarters[bundle.meta.quarters.length - 1] : '2026 Q4'}*)`}
                subtitle="Compare when developers applied for rezoning permits (top track, blue) against when homes finished construction (green) and when households ordered new move-in waste carts (bottom track, amber)."
                defaultCaption="Figure 1: Quarterly trajectories comparing citywide Development Permits (policy intent) against Established Completed Density Units, annualized WRS New Carts* deliveries, and seasonal Physical 311 calls (2022 Q1–2026 Q4, partial Q4 shaded)."
                showProjection={false}
              >
                {bundle ? (
                  <SupplyTrajectoryVisual bundle={bundle} panel="trajectory" />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Dedicated Prose Between Figure 1 and Figure 2 */}
              <div className="mt-10 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  Across the {bundle ? bundle.meta.pwCompletedNonSfdUnits.toLocaleString() : '16,484'} policy-window non-single-detached units completed to date (including {bundle ? bundle.meta.pwCompletedMmUnits.toLocaleString() : '7,891'} ground density units: {bundle ? bundle.meta.estPwMmUnits.toLocaleString() : '2,547'} Established and {bundle ? bundle.meta.gfPwMmUnits.toLocaleString() : '5,344'} Greenfield),{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? `${bundle.meta.pwPostRepealPct.toFixed(1)}%` : '28.6%'} ({bundle ? bundle.meta.pwPostRepealNonSfdUnits.toLocaleString() : '4,718'} units)
                  </strong>{' '}
                  finished construction <em>after</em> the August 2026 repeal, while{' '}
                  <strong className="font-semibold text-[#F8FAFC]">
                    {bundle ? bundle.meta.activePipelineNonSfdUnits.toLocaleString() : '23,402'} units
                  </strong>{' '}
                  remain under active construction. Breaking those cohorts down by structure type in <strong className="font-medium text-[#F8FAFC]">Figure 2</strong> shows that larger <strong className="font-medium text-[#F8FAFC]">multi-storey apartments</strong> carry much longer build schedules (median 679 days vs. 447 days for rowhouses and 283 days for semi-detached duplexes), accounting for <strong className="font-semibold text-[#F8FAFC]">42.4%</strong> of all post-repeal finishes and <strong className="font-semibold text-[#F8FAFC]">66.3%</strong> of active build volume.
                </p>
              </div>

              {/* Figure 2 (Policy-Window Lifecycle) */}
              <EmbeddableFigure
                figureNumber="Figure 2"
                title="Completed Units, Post-Repeal Completions & Ongoing Construction (Applied Aug 2024 – Aug 2026)"
                subtitle="Compare pre-repeal completions, post-repeal finishes (grandfathered builds), and ongoing construction permits across five housing typologies."
                defaultCaption="Figure 2: Policy-window housing supply lifecycle (applied August 6, 2024 to August 4, 2026), separating ground density builds from multi-storey apartments across post-repeal completions and active construction volume."
                showProjection={false}
              >
                {bundle ? (
                  <SupplyTrajectoryVisual bundle={bundle} panel="lifecycle" />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Part 1 Key Takeaway */}
              <div className="mt-6 border-l-2 border-[#84CC6C] bg-[#101E30] px-5 py-3.5 text-sm leading-relaxed text-[#F8FAFC]">
                <strong>Key Takeaway:</strong> Development Permits spiked 5.6× at enactment and fell sharply after repeal, whereas completed density homes concentrated into 197 HDBSCAN corridors inside Established Calgary (85.8% of 5,067 units) and kept finishing past repeal (28.6% post-repeal, with 23,402 ongoing units led 66.3% by longer-cycle apartments). Spatially, WRS New Carts* records 10 High-High LISA hotspots against just 3 on WATS Core and 16 High-Low resilient infill corridors on Total 311.
              </div>
            </div>

            {/* Findings Part 2 */}
            <div className="mt-14 border-t border-[#233B57] pt-10">
              <div>
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                  Findings Part 2 · Hypothesis H₂ (Do Completions Trigger Specific 311 Asset Spikes?)
                </span>
                <h3 className="mt-1 font-serif text-2xl font-bold text-[#F8FAFC]">
                  Cross-Correlation &amp; Partial Spearman Matrix
                </h3>
                <p className="mt-4 text-base leading-[1.75] text-[#CBD5E1]">
                  To test whether physical 311 calls jump right when buildings finish, <strong className="font-medium text-[#F8FAFC]">Map 3</strong> aligns each Established community’s quarterly 311 series to its own density unit completions from <strong className="font-medium text-[#F8FAFC]">-4Q to -1Q</strong> (during active site construction), through <strong className="font-medium text-[#F8FAFC]">0Q</strong> (the exact completion quarter), to <strong className="font-medium text-[#F8FAFC]">+1Q to +4Q</strong> (post-move-in occupancy). Because Calgary’s street, tree, and water calls naturally swell every summer and dip each winter, each 19-quarter series (complete quarters 2022 Q1–2026 Q3) is first detrended for linear drift and quarter-of-year seasonality. Individual communities with only 19 quarterly points require wide swings (<span className="font-medium text-[#E2E8F0]">±0.46</span>) to reach standalone significance, whereas averaging across all 176 Established districts via one-sample t-tests against zero with Fisher-z 95% confidence bands reveals even subtle citywide timing shifts with tight precision.
                </p>
              </div>

              {/* Map 3 (Completion CCF) */}
              <EmbeddableFigure
                figureNumber="Map 3"
                title="Completion-Infrastructure Cross-Correlation (-4Q..+4Q)"
                subtitle="Toggle the 311 asset outcome and lag offset to compare WRS New Carts* (move-in positive control) against fixed public utilities across all 176 Established communities."
                defaultCaption="Map 3: Established Community District (N = 176) map of Lag 0Q correlation and seasonal+linear detrended -4Q to +4Q mean CCF profile with 95% confidence ribbons."
              >
                {bundle ? (
                  <CrossCorrelationVisual bundle={bundle} panel="ccf" />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Dedicated Prose Between Map 3 and Figure 3 */}
              <div className="mt-10 space-y-4 text-base leading-[1.75] text-[#CBD5E1]">
                <p>
                  Across every asset channel, <em>only</em> our move-in positive control (<strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong>) rises significantly around completion: starting at{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    Lag -1Q (r = {ccfLagMinus1 ? fmtSigned(ccfLagMinus1.r, '+0.046') : '+0.046'}, p {ccfLagMinus1 ? fmtP(ccfLagMinus1.p) : '= 0.028'})
                  </span>{' '}
                  as pre-occupancy cart orders are placed, peaking at{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    Lag 0Q (r = {ccfLag0 ? fmtSigned(ccfLag0.r, '+0.074') : '+0.074'}, p {ccfLag0 ? `= ${ccfLag0.p.toFixed(4)}` : '= 0.0009'})
                  </span>
                  , and carrying into{' '}
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    Lag +1Q (r = {ccfLag1 ? fmtSigned(ccfLag1.r, '+0.064') : '+0.064'}, p {ccfLag1 ? `= ${ccfLag1.p.toFixed(4)}` : '= 0.0011'})
                  </span>
                  , reinforced in <strong className="font-medium text-[#F8FAFC]">Figure 3</strong> by a strong Partial Spearman rank correlation against post-vs.-pre log-rate change controlling for building age, parcel density, and pre-policy 311 baseline rate (
                  <span className="font-semibold text-[#F8FAFC] tabular-nums">
                    ρs = {partialMmRow ? fmtSigned(partialMmRow.cells.wrs_new_carts.rho, '+0.344') : '+0.344'}, p {partialMmRow ? fmtP(partialMmRow.cells.wrs_new_carts.p) : '< 0.001'}
                  </span>
                  ). By contrast, <strong className="font-medium text-[#F8FAFC]">WATS Core</strong> pipes, <strong className="font-medium text-[#F8FAFC]">Roads</strong>, <strong className="font-medium text-[#F8FAFC]">WRS ex-Carts</strong>, and <strong className="font-medium text-[#F8FAFC]">Trees</strong> stay flat near zero at every lag (<span className="font-medium text-[#E2E8F0]">-0.032</span> to <span className="font-medium text-[#E2E8F0]">+0.033</span>, all <span className="font-medium text-[#E2E8F0]">p &ge; 0.066</span>) and non-significant in Partial Spearman ranks (<span className="font-medium text-[#E2E8F0]">p &ge; 0.526</span> across individual fixed utilities; <span className="font-medium text-[#E2E8F0]">Total p = 0.375</span>).
                </p>
              </div>

              {/* Figure 3 (Partial Spearman Rank Matrix) */}
              <EmbeddableFigure
                figureNumber="Figure 3"
                title="Partial Spearman Rank Correlation by Housing Typology & 311 Category"
                subtitle="Controls held constant: Median Building Age, Residential Dwelling Density, and Pre-Policy Baseline 311 Rate (Established N = 176)."
                defaultCaption="Figure 3: Established Community District (N = 176) 5 housing-type × 6 asset-category Partial Spearman rank heatmap shaded by statistical significance."
                showProjection={false}
              >
                {bundle ? (
                  <CrossCorrelationVisual bundle={bundle} panel="spearman" />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Part 2 Key Takeaway */}
              <div className="mt-6 border-l-2 border-[#84CC6C] bg-[#101E30] px-5 py-3.5 text-sm leading-relaxed text-[#F8FAFC]">
                <strong>Key Takeaway:</strong> Seasonal and linear detrending confirms that our completion clock works as intended: WRS New Carts* peaks sharply across Lag -1Q to +1Q (Lag 0Q r = +0.074, p = 0.0009; Partial Spearman ρs = +0.344, p &lt; 0.001) right as new households move in, whereas shared water/sewer mains, streets, operational waste, and trees stay flat across every construction and occupancy lag.
              </div>
            </div>

            {/* Findings Part 3 */}
            <div className="mt-14 border-t border-[#233B57] pt-10">
              <div>
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                  Findings Part 3 · Hypothesis H₃ (How Much Remains After Baseline &amp; Urban Form Controls?)
                </span>
                <h3 className="mt-1 font-serif text-2xl font-bold text-[#F8FAFC]">
                  ANCOVA Spatial Regression
                </h3>

                {/* Float Figure 4 Right so Text Flows Beside and Spills Full-Width Underneath */}
                <div className="mt-4 flow-root text-base leading-[1.75] text-[#CBD5E1]">
                  <div className="mb-5 lg:float-right lg:mb-4 lg:ml-8 lg:w-[56%]">
                    {bundle ? (
                      <BivariateScatterVisual bundle={bundle} outcome="total" figureLabel="Figure 4" />
                    ) : (
                      <div className="border border-[#233B57] bg-[#0D1A29] p-6 font-muted text-xs text-[#94A3B8]">
                        Loading Community District bivariate correlation scatterplot...
                      </div>
                    )}
                  </div>

                  <p className="mb-4">
                    Before adding controls, comparing <strong className="font-semibold text-[#F8FAFC]">Established Calgary (N = {bundle ? bundle.meta.establishedCount : 176})</strong> communities in <strong className="font-medium text-[#F8FAFC]">Figure 4</strong> on standardized z-scores (where <span className="font-medium text-[#E2E8F0]">0</span> marks the stratum average and <span className="font-medium text-[#E2E8F0]">+1</span> marks one standard deviation above average) makes completed density homes appear positively linked to Total Physical 311 volume (
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      β = {fmtSigned(estTotal?.bivariate.betaMm, '+0.218')}, p {estTotal ? fmtP(estTotal.bivariate.pMm) : '= 0.004'}
                    </span>
                    ) alongside a steep raw slope on <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> (
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      β = {fmtSigned(estCarts?.bivariate.betaMm, '+0.675')}, p &lt; 0.001
                    </span>
                    ).
                  </p>
                  <p className="mb-4">
                    However, that raw Total 311 association disappears once baseline neighborhood conditions are held constant. Accounting for urban form and competing housing types alone (Building Age, Dwelling Density, Interior Suites, Apartments, and Density Units Rate) already explains{' '}
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      {estTotal ? (estTotal.controlsOnly.adjR2 * 100).toFixed(1) : '64.2'}%
                    </span>{' '}
                    of Total 311 differences across Established neighborhoods (led by Building Age β = {fmtSigned(estTotal?.controlsOnly.betaAge, '+0.546')}, p &lt; 0.001), and adding each community’s pre-policy 311 baseline lifts explained variation to{' '}
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      {estTotal ? (estTotal.ols.adjR2 * 100).toFixed(1) : '96.2'}%
                    </span>
                    . Put simply, older neighborhoods that logged heavy maintenance demand before August 2024 kept logging heavy maintenance demand afterward. <strong className="font-medium text-[#F8FAFC]">Map 4</strong>’s diagnostic table reports full model fit, multicollinearity, heteroskedasticity, and spatial-error checks across every specification; comparing our four neighborhood strata reveals a crisp, nuanced picture:
                  </p>
                  <p className="mb-4">
                    In <strong className="text-[#F8FAFC]">Established Calgary (N = {bundle ? bundle.meta.establishedCount : 176})</strong>, density unit completions have a null effect on <strong className="text-[#F8FAFC]">Total Physical 311</strong> (SEM β₁ = {fmtSigned(estTotal?.sem.betaMm, '+0.009')}, p {estTotal ? fmtP(estTotal.sem.pMm) : '= 0.628'}), <strong className="text-[#F8FAFC]">WATS Core</strong> ({fmtSigned(estWats?.sem.betaMm, '+0.047')}, p {estWats ? fmtP(estWats.sem.pMm) : '= 0.066'}), <strong className="text-[#F8FAFC]">Roads</strong> ({fmtSigned(estRoads?.sem.betaMm, '+0.031')}, p {estRoads ? fmtP(estRoads.sem.pMm) : '= 0.190'}), <strong className="text-[#F8FAFC]">Operational Waste</strong> ({fmtSigned(estWrsEx?.sem.betaMm, '-0.008')}, p {estWrsEx ? fmtP(estWrsEx.sem.pMm) : '= 0.755'}), and <strong className="text-[#F8FAFC]">Trees</strong> ({fmtSigned(estTrees?.sem.betaMm, '-0.011')}, p {estTrees ? fmtP(estTrees.sem.pMm) : '= 0.691'}), while <strong className="text-[#F8FAFC]">WRS New Carts*</strong> stays unmistakable at{' '}
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      SEM β₁ = {fmtSigned(estCarts?.sem.betaMm, '+0.310')} (p &lt; 0.001)
                    </span>
                    . Narrowing specifically to <strong className="text-[#F8FAFC]">Strict R-CG Blanket communities (N = {bundle ? bundle.meta.establishedRcgCount : 146})</strong> (excluding older multi-family and Direct Control districts) keeps <strong className="text-[#F8FAFC]">Total 311</strong> ({fmtSigned(rcgTotal?.sem.betaMm, '+0.019')}, p {rcgTotal ? fmtP(rcgTotal.sem.pMm) : '= 0.498'}), <strong className="text-[#F8FAFC]">Roads</strong> ({fmtSigned(rcgRoads?.sem.betaMm, '+0.024')}, p {rcgRoads ? fmtP(rcgRoads.sem.pMm) : '= 0.449'}), <strong className="text-[#F8FAFC]">Operational Waste</strong>, and <strong className="text-[#F8FAFC]">Trees</strong> non-significant alongside strong <strong className="text-[#F8FAFC]">WRS New Carts*</strong> ({fmtSigned(rcgCarts?.sem.betaMm, '+0.402')}, p &lt; 0.001), but uncovers a modest, statistically significant <strong className="text-[#F8FAFC]">WATS Core</strong> water/sewer signal (
                    <span className="font-semibold text-[#F8FAFC] tabular-nums">
                      OLS {fmtSigned(rcgWats?.ols.betaMm, '+0.098')}, p {rcgWats ? fmtP(rcgWats.ols.pMm) : '= 0.011'}; SEM {fmtSigned(rcgWats?.sem.betaMm, '+0.103')}, p {rcgWats ? fmtP(rcgWats.sem.pMm) : '= 0.006'}; GWR mean {fmtSigned(rcgWats?.gwr?.betaMmMean, '+0.115')}
                    </span>
                    ) where four-to-eight-unit infill ties into older residential laterals.
                  </p>
                  <p>
                    Finally, pooling established districts with developing suburbs in <strong className="text-[#F8FAFC]">All Residential (N = {bundle ? bundle.meta.allCleanCount : 212})</strong> keeps Total 311 null ({fmtSigned(allTotal?.sem.betaMm, '+0.007')}, p {allTotal ? fmtP(allTotal.sem.pMm) : '= 0.739'}) while showing modest SEM sensitivity on <strong className="text-[#F8FAFC]">WATS Core</strong> ({fmtSigned(allWats?.sem.betaMm, '+0.075')}, p {allWats ? fmtP(allWats.sem.pMm) : '= 0.010'}) and <strong className="text-[#F8FAFC]">Roads</strong> ({fmtSigned(allRoads?.sem.betaMm, '+0.075')}, p {allRoads ? fmtP(allRoads.sem.pMm) : '= 0.016'}) alongside <strong className="text-[#F8FAFC]">WRS New Carts*</strong> ({fmtSigned(allCarts?.sem.betaMm, '+0.217')}, p &lt; 0.001), reflecting active suburban build-outs, whereas standalone <strong className="text-[#F8FAFC]">Greenfield R-G (N = {bundle ? bundle.meta.greenfieldCleanCount : 36})</strong> is a small sample (<span className="font-medium text-[#E2E8F0]">Max VIF = {gfTotal ? gfTotal.ols.maxVif.toFixed(2) : '4.91'}</span>) with noisy, non-significant SEM slopes across every channel (<span className="font-medium text-[#E2E8F0]">p &ge; 0.162</span>).
                  </p>
                </div>
              </div>

              {/* Map 4 */}
              <EmbeddableFigure
                figureNumber="Map 4"
                title="ANCOVA Ladder Regression Results (OLS -> SEM -> GWR)"
                subtitle="Toggle across Established (N = 176), Strict R-CG (N = 146), All (N = 212), and Greenfield R-G (N = 36) strata, switch among all 6 physical 311 assets, and inspect local GWR maps alongside the diagnostic table."
                defaultCaption="Map 4: ANCOVA Ladder Regression Results comparing Established (N = 176), Strict R-CG Blanket (N = 146), All Residential (N = 212), and Greenfield R-G (N = 36) across Total Physical 311, WRS New Carts* (positive control), WATS Core, Roads, Operational Waste, and Trees."
              >
                {bundle ? (
                  <RegressionLadderVisual
                    bundle={bundle}
                    stratum={visual4Stratum}
                    onStratumChange={setVisual4Stratum}
                    outcome={visual4Outcome}
                    onOutcomeChange={setVisual4Outcome}
                  />
                ) : (
                  <FigureLoadingPlate syncStatus={syncStatus} onRetry={() => handleTriggerSync()} />
                )}
              </EmbeddableFigure>

              {/* Part 3 Key Takeaway */}
              <div className="mt-6 border-l-2 border-[#84CC6C] bg-[#101E30] px-5 py-3.5 text-sm leading-relaxed text-[#F8FAFC]">
                <strong>Key Takeaway:</strong> Pre-policy neighborhood baseline demand lifts Total 311 explained variance from 64.2% to 96.2%, reducing the density unit slope on Total 311, Roads, Operational Waste, and Trees to statistical noise across Established Calgary (N = 176) while WRS New Carts* holds at +0.310 SD (p &lt; 0.001). Isolating Strict R-CG districts (N = 146) surfaces a modest +0.103 SD WATS Core pipe signal (p = 0.006), and pooling All Residential districts (N = 212) highlights developing suburban Roads (+0.075) and WATS Core (+0.075) servicing.
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 05: CONCLUSION */}
        <section id="conclusion" className="scroll-mt-20 bg-[#0B1522] py-10 lg:py-12">
          <div className="mx-auto max-w-[1160px] px-6">
            <div className="border-b-2 border-[#254E7A] pb-4">
              <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                05. Conclusion
              </span>
              <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC] lg:text-4xl">
                Key Takeaways, Ethical Considerations, and Study Limitations
              </h2>
            </div>

            {/* Core Synthesis */}
            <div className="mt-8">
              <h3 className="font-serif text-2xl font-bold text-[#F8FAFC]">
                Distinguishing Move-In Growth &amp; Legacy Neighborhood Wear from Infrastructure Breakdown
              </h3>
              <p className="mt-3 text-base leading-[1.75] text-[#CBD5E1]">
                Taken together, this study separates <strong className="text-[#F8FAFC]">spatial overlap in older neighborhoods</strong> from <strong className="text-[#F8FAFC]">causal infrastructure breakdown</strong>. Across Established Calgary (N = {bundle ? bundle.meta.establishedCount : 176}), holding pre-policy 311 demand, building age, parcel density, interior suites, and apartments steady reduces the density unit effect on <strong className="text-[#F8FAFC]">Total Physical 311</strong> (SEM β₁ = {fmtSigned(estTotal?.sem.betaMm, '+0.009')}, {estTotal ? fmtP(estTotal.sem.pMm) : 'p = 0.627'}), <strong className="text-[#F8FAFC]">Roads</strong> ({fmtSigned(estRoads?.sem.betaMm, '+0.031')}, {estRoads ? fmtP(estRoads.sem.pMm) : 'p = 0.190'}), <strong className="text-[#F8FAFC]">Operational Waste</strong> ({fmtSigned(estWrsEx?.sem.betaMm, '-0.008')}, {estWrsEx ? fmtP(estWrsEx.sem.pMm) : 'p = 0.754'}), and <strong className="text-[#F8FAFC]">Trees</strong> ({fmtSigned(estTrees?.sem.betaMm, '-0.011')}, {estTrees ? fmtP(estTrees.sem.pMm) : 'p = 0.691'}) to statistical noise, aligning with City Administration’s finding that fewer than 1% of approved infill homes required off-site capital upgrades. At the same time, our <strong className="text-[#F8FAFC]">WRS New Carts*</strong> positive control registers cleanly at every stage (10 High-High LISA hotspots, Lag 0Q CCF r = +0.074, Partial Spearman ρs = +0.344, and Established SEM β₁ = {fmtSigned(estCarts?.sem.betaMm, '+0.310')}, {estCarts ? fmtP(estCarts.sem.pMm) : 'p < 0.001'}), confirming our models have ample sensitivity to detect real household arrivals.
              </p>
              <p className="mt-4 text-base leading-[1.75] text-[#CBD5E1]">
                Equally important, disaggregating by asset and zoning stratum shows where targeted engineering attention <em>is</em> warranted without resorting to citywide bans. Within <strong className="text-[#F8FAFC]">Strict R-CG blanket neighborhoods (N = {bundle ? bundle.meta.establishedRcgCount : 146})</strong>, <strong className="text-[#F8FAFC]">WATS Core</strong> water and sewer calls show a modest positive relationship (SEM β₁ = +0.103, p = 0.006; GWR mean +0.115) alongside +0.402 on WRS New Carts*, pointing to localized water/sewer lateral tie-in pressure in older R-CG corridors, while <strong className="text-[#F8FAFC]">All Residential (N = {bundle ? bundle.meta.allCleanCount : 212})</strong> captures developing suburban <strong className="text-[#F8FAFC]">WATS Core</strong> (+0.075, p = 0.010) and <strong className="text-[#F8FAFC]">Roads</strong> (+0.075, p = 0.016) build-outs. Because {bundle ? `${bundle.meta.pwPostRepealPct.toFixed(1)}%` : '28.6%'} ({bundle ? bundle.meta.pwPostRepealNonSfdUnits.toLocaleString() : '4,718'} units) of policy-window completions arrived after the August 2026 repeal and {bundle ? bundle.meta.activePipelineNonSfdUnits.toLocaleString() : '23,402'} pipeline units are still building, precise corridor planning matters far more than broad zoning reversals.
              </p>
            </div>

            <div className="mt-10 space-y-10">
              {/* Actionable Policy Implications */}
              <div className="space-y-6">
                <div className="border-b border-[#233B57] pb-3">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Actionable Policy Implications
                  </span>
                  <h3 className="mt-1 font-serif text-2xl font-bold text-[#F8FAFC]">
                    Recommendations for Calgary’s <em>Home is Here Refresh (2026–2030)</em>
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="border border-[#233B57] bg-[#101E30] p-5">
                    <h4 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                      Focus Sewer Lateral Inspections in Strict R-CG Corridors &amp; Developing Suburban Growth
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                      Because baseline wear drives 96.2% of Total 311 volume while strict R-CG districts (N = 146) show a localized +0.103 SD signal specifically on <strong className="font-medium text-[#F8FAFC]">WATS Core</strong> pipes and N = 212 reflects developing suburban <strong className="font-medium text-[#F8FAFC]">Roads</strong> and <strong className="font-medium text-[#F8FAFC]">WATS Core</strong> growth, Calgary’s <em>Home is Here Refresh</em> and 2027 Land Use Bylaw update should pair proactive sewer/water main inspections in older R-CG infill corridors with off-site street and utility levies in expanding R-G suburbs rather than blanket prohibitions.
                    </p>
                  </div>

                  <div className="border border-[#233B57] bg-[#101E30] p-5">
                    <h4 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                      Use HDBSCAN Corridors to Pre-Stage Waste Carts &amp; Site Servicing Checks
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                      Municipal operations teams can pair our {bundle ? bundle.meta.hdbscanEstClusters : 197} Established HDBSCAN clusters with the {bundle ? bundle.meta.activePipelineNonSfdUnits.toLocaleString() : '23,402'}-unit active build pipeline (including long-cycle multi-storey apartments and rowhouse rows) to pre-stage black, blue, and green cart deliveries ahead of <strong className="font-medium text-[#F8FAFC]">WRS New Carts*</strong> move-in peaks and coordinate utility tie-in inspections along active blocks.
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <h4 className="font-serif text-lg font-semibold text-[#F8FAFC]">
                    Study Limitations &amp; Future Research
                  </h4>
                  <p className="mt-2 text-base leading-[1.75] text-[#CBD5E1]">
                    Three empirical constraints frame our conclusions and point directly to follow-up work. First, because the City of Calgary snaps public 311 coordinates to neighborhood center points to protect resident privacy, regressions cannot isolate single-block or street-segment service spikes below the Community District scale. Second, standalone developing suburban regressions rely on a relatively small sample (<span className="font-medium text-[#E2E8F0]">N = 36</span>, <span className="font-medium text-[#E2E8F0]">Max VIF = 4.91</span>), limiting statistical power for suburban-only subgroup models. Finally, construction timelines span multiple years and <strong className="font-semibold text-[#F8FAFC]">{bundle ? bundle.meta.activePipelineNonSfdUnits.toLocaleString() : '23,402'} pipeline units</strong> remain under active construction as of late 2026; longitudinal follow-up studies through 2030 should pair acoustic water-main sensors and municipal utility work orders with finalized occupancy logs as those remaining units come online.
                  </p>
                </div>
              </div>

              {/* Discussion of Ethics */}
              <div className="space-y-6">
                <div className="border-b border-[#233B57] pb-3">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                    Discussion of Ethics
                  </span>
                  <h3 className="mt-1 font-serif text-2xl font-bold text-[#F8FAFC]">
                    Privacy, Bias, and AI Considerations
                  </h3>
                </div>

                <div className="space-y-6 text-base leading-[1.75] text-[#CBD5E1]">
                  <div>
                    <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                      1. Contextual Privacy, Reidentification Safeguards &amp; Ecological Limits (Zook et al., 2017)
                    </h4>
                    <p className="mt-1.5">
                      Following Zook et al.’s (2017) <em>Rule 1</em> (acknowledge that spatial data represent real people and communities) and <em>Rule 3</em> (guard against reidentification and secondary harm), open municipal records still demand careful scale boundaries. While Calgary snaps 100% of public <strong className="font-medium text-[#F8FAFC]">311 Service Requests</strong> to <span className="font-medium text-[#E2E8F0]">Community Centrepoints</span> to protect caller anonymity, Map 2 plots non-personal municipal Building Permit footprints stripped of owner or applicant names and intentionally caps map zoom at <span className="font-medium text-[#E2E8F0]">maxZoom 13.8</span> so corridor patterns are legible without enabling lot-by-lot household surveillance. Equally important, all LISA quadrants and ANCOVA slopes describe <strong className="font-medium text-[#F8FAFC]">Community District ecological averages</strong>: they must never be misread to blame individual infill residents, stigmatize High-High neighborhoods, or target older residential blocks for speculative pressure.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                      2. Power, Tenant Blind Spots &amp; Civic Reporting Bias (D’Ignazio &amp; Klein, 2020; boyd &amp; Crawford, 2012; Kontokosta &amp; Hong, 2021)
                    </h4>
                    <blockquote className="my-2.5 border-l-2 border-[#84CC6C] pl-4 font-serif text-sm italic text-[#F8FAFC]">
                      “Metrics don’t simply measure; they define what cities are and who belongs.”
                    </blockquote>
                    <p className="mt-1.5">
                      As boyd and Crawford (2012) observe, administrative datasets are shaped by social behavior rather than neutral physical sensors. Even after excluding subjective CBS and Bylaw complaints per O’Brien, Sampson, and Winship (2015), 311 logs record <em>who feels empowered and has time to report an issue</em>. Drawing on D’Ignazio and Klein’s (2020) <em>Data Feminism</em> alongside Kontokosta and Hong (2021) and Acolin and Kim (2024), renters, newcomers, shift workers, and marginalized households often face language barriers, time constraints, or fear of landlord retaliation that suppress 311 reporting. Treating low 311 call volume in tenant-heavy communities as proof of healthy pipes or streets risks starving underserved neighborhoods of maintenance; municipal capital planning must therefore pair 311 analytics with proactive engineering inspections.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-serif text-base font-semibold text-[#F8FAFC]">
                      3. Human-Verified Generative AI Transparency Statement
                    </h4>
                    <p className="mt-1.5">
                      Generative AI tools assisted in structuring Python data-cleaning scripts, scaffolding interactive React and MapLibre visualization components, and tightening prose readability. Every cohort filter, condo-normalized parcel denominator, HDBSCAN cluster assignment, Bivariate LISA statistic, detrended cross-correlation lag, Partial Spearman rank test, and Stage B ANCOVA parameter (OLS with HC3 checks, Spatial Error Models, and adaptive GWR) was computed deterministically from Calgary Open Data records and verified directly by the author.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <GlossarySection />

        <ReferencesSection />
      </main>

      {/* Deep Academic Navy Footer Anchor Band */}
      <footer className="border-t border-[#254E7A] bg-[#16385B] py-8">
        <div className="mx-auto max-w-[1160px] px-6">
          <div className="flex flex-col gap-3 text-xs text-[#CBD5E1] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-display text-sm font-bold uppercase tracking-[0.05em] text-[#F8FAFC]">
                Calgary Rezoning Spatial Analysis
              </span>{' '}
              · {projectMeta.authors} · {projectMeta.courseTerm} · {projectMeta.institution}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-muted text-[11px] text-[#CBD5E1]">
              <span>City of Calgary Open Data · UTM Zone 11N</span>
              {!isEmbedMode && (
                <button
                  type="button"
                  onClick={() => setEmbedOpen((prev) => !prev)}
                  aria-expanded={embedOpen}
                  className="inline-flex items-center gap-1.5 border border-[#3B628E] bg-[#0B1522] px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.06em] text-[#F8FAFC] transition-colors hover:border-[#64748B] hover:text-white cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5 text-[#CBD5E1]" aria-hidden="true" />
                  <span>{embedOpen ? 'Hide Embed' : 'Embed'}</span>
                </button>
              )}
            </div>
          </div>

          {!isEmbedMode && embedOpen && (
            <div className="mt-4 border border-[#2B4769] bg-[#0B1522] p-4 text-xs text-[#CBD5E1]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-muted text-[11px] font-semibold text-[#94A3B8]">
                    Portfolio iFrame Embed Snippet
                  </span>
                  <p className="mt-0.5 font-muted text-[11px] text-[#94A3B8]">
                    Static GitHub Pages hosting is public and requires no API key; appending <code className="font-mono text-[#E2E8F0]">?embed=1</code> hides the top navigation bar for seamless portfolio embedding.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyEmbedSnippet}
                  className="inline-flex items-center gap-1.5 border border-[#3B628E] bg-[#142840] px-3 py-1.5 font-mono text-[11px] font-medium text-[#F8FAFC] transition-colors hover:border-[#64748B] hover:text-white cursor-pointer"
                >
                  {embedCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#E2E8F0]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy HTML</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto border border-[#233B57] bg-[#070E17] p-3 font-mono text-[11px] text-[#E2E8F0] select-all">
                <code>{portfolioEmbedSnippet}</code>
              </pre>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
