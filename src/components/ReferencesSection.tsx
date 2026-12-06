import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { CITATIONS } from '../data/calgaryResearchData';
import { CitationItem } from '../types/research';

type CitationCategory = 'All' | CitationItem['category'];

export const ReferencesSection: React.FC = () => {
  const [category, setCategory] = useState<CitationCategory>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (category === 'All') return CITATIONS;
    return CITATIONS.filter((c) => c.category === category);
  }, [category]);

  const handleCopy = (item: CitationItem) => {
    const apa = `${item.authors} (${item.year}). ${item.title}. ${item.publication}.${
      item.url ? ` ${item.url}` : ''
    }`;
    navigator.clipboard?.writeText(apa).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <section
      id="references"
      className="scroll-mt-24 bg-[#0B1522] pt-10 pb-16 lg:pt-12 lg:pb-20"
    >
      <div className="mx-auto max-w-[1160px] px-6">
        <div className="border-b-2 border-[#254E7A] pb-4">
          <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">07. Sources</span>
          <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC] lg:text-4xl">
            Academic Bibliography &amp; Open Data Provenance
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#94A3B8] font-muted">
            All spatial layers are sourced from the City of Calgary Open Data Portal and anchored in urban housing economics, spatiotemporal pattern mining, and critical data ethics literature.
          </p>
        </div>

        <div
          className="mt-6 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter references by discipline"
        >
          {(
            ['All', 'Urban Policy', 'Spatial Methods', 'Data Ethics', 'Municipal Data'] as CitationCategory[]
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
              className={`border px-3 py-1.5 font-display text-sm font-bold uppercase tracking-[0.05em] whitespace-nowrap cursor-pointer transition-colors ${
                category === cat
                  ? 'border-[#3B6B9B] bg-[#1B426E] text-[#F8FAFC]'
                  : 'border-[#2B4769] bg-[#0D1A29] text-[#94A3B8] hover:border-[#3B628E] hover:text-[#F8FAFC]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-4 divide-y divide-[#20354F] border border-[#233B57] bg-[#101E30]">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col gap-3 px-6 py-5 lg:flex-row lg:items-start lg:justify-between"
            >
              <div className="max-w-3xl space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8] font-muted">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-[#94A3B8]">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{item.year}</span>
                </div>
                <p className="text-sm leading-relaxed text-[#F1F5F9]">
                  <span className="font-semibold">{item.authors}</span> ({item.year}).{' '}
                  <em>{item.title}</em>. {item.publication}.
                </p>
                <p className="text-xs text-[#94A3B8] font-muted">
                  <span className="font-medium text-[#CBD5E1]">Analytical Role:</span>{' '}
                  {item.roleInStudy}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border border-[#2B4769] bg-[#0D1A29] px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.06em] text-[#E2E8F0] hover:border-[#64748B] hover:text-[#F8FAFC] whitespace-nowrap transition-colors"
                  >
                    <span>{item.id === 'calgary-open-data' ? 'Portal' : 'Source'}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className="inline-flex items-center gap-1.5 border border-[#2B4769] bg-[#142840] px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.06em] text-[#E2E8F0] hover:border-[#64748B] hover:text-[#F8FAFC] whitespace-nowrap cursor-pointer transition-colors"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#E2E8F0]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy APA</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
