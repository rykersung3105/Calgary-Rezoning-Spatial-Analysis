import React from 'react';

interface EmbeddableFigureProps {
  figureNumber: string;
  stageLabel?: string;
  title?: string;
  subtitle: string;
  defaultCaption: string;
  showProjection?: boolean;
  children: React.ReactNode;
}

export const EmbeddableFigure: React.FC<EmbeddableFigureProps> = ({
  figureNumber,
  stageLabel,
  title,
  subtitle,
  defaultCaption,
  showProjection = true,
  children,
}) => {
  return (
    <figure className="my-10 border border-[#233B57] bg-[#101E30]">
      {/* Figure Header Strip */}
      <div className="bg-[#142840] px-6 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
            <span className="font-semibold text-[#94A3B8]">{figureNumber}</span>
            {stageLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{stageLabel}</span>
              </>
            )}
            {showProjection && (
              <>
                <span aria-hidden="true">·</span>
                <span>UTM Zone 11N · EPSG:32611</span>
              </>
            )}
          </div>
          {title && (
            <h4 className="mt-1 font-serif text-xl font-semibold text-[#F8FAFC]">{title}</h4>
          )}
          <p className={title ? 'mt-0.5 text-sm text-[#CBD5E1]' : 'mt-1 text-sm text-[#CBD5E1]'}>
            {subtitle}
          </p>
        </div>
      </div>

      {/* Figure Body */}
      <div className="p-6">{children}</div>

      {/* Caption Bar */}
      <figcaption className="border-t border-[#233B57] bg-[#0D1A29] px-6 py-3 text-xs leading-relaxed text-[#94A3B8] font-muted">
        <span className="font-serif italic text-[#CBD5E1]">{defaultCaption}</span>
      </figcaption>
    </figure>
  );
};
