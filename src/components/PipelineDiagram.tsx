import React from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';

interface PipelineStep {
  number: string;
  stage: string;
  title: string;
  detail: string;
}

const PIPELINE_STEPS: PipelineStep[] = [
  {
    number: '01',
    stage: 'Wrangling',
    title: 'Dual-Role Data & Residential Masking',
    detail:
      'Isolate 218 residential Community Districts (removing 90 non-residential/park polygons) and split parcel denominators across pre-policy vs. post-enactment years.',
  },
  {
    number: '02',
    stage: 'Stage A (H₁)',
    title: 'Parcel HDBSCAN & Bivariate LISA',
    detail:
      'Cluster exact completed density home addresses using HDBSCAN micro-clusters and map neighborhood-level Bivariate Local Moran’s I anomalies.',
  },
  {
    number: '03',
    stage: 'Stage A (H₂)',
    title: 'Completion CCF & Partial Spearman',
    detail:
      'Pair quarterly unit completions with neighborhood 311 calls across -4 to +4 quarters and check 5 housing types against 6 asset groups, using new waste carts as a positive control.',
  },
  {
    number: '04',
    stage: 'Stage B (H₃)',
    title: 'Disaggregated ANCOVA (OLS -> SEM -> GWR)',
    detail:
      'Test Established (N = 176), Strict R-CG (N = 146), All (N = 212), and Greenfield (N = 36) strata across Total and asset-specific 311 rates, holding pre-policy demand, age, and density constant.',
  },
];

export const PipelineDiagram: React.FC = () => {
  return (
    <div className="my-10">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#233B57] pb-2.5">
        <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
          Methodological Workflow
        </span>
        <span className="text-xs text-[#94A3B8] font-muted">
          Two-Stage Spatial &amp; Temporal Architecture · EPSG:32611 (UTM 11N)
        </span>
      </div>

      <div className="flex flex-col items-stretch gap-2 md:flex-row md:gap-0">
        {PIPELINE_STEPS.map((step, idx) => (
          <React.Fragment key={step.number}>
            <div className="flex flex-1 flex-col border border-[#233B57] bg-[#101E30] p-4">
              <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                {step.number} · {step.stage}
              </span>
              <h4 className="mt-2 font-serif text-sm font-semibold text-[#F8FAFC]">
                {step.title}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                {step.detail}
              </p>
            </div>
            {idx < PIPELINE_STEPS.length - 1 && (
              <div className="flex items-center justify-center py-0.5 md:px-2 md:py-0" aria-hidden="true">
                <ArrowRight className="hidden h-4 w-4 text-[#84CC6C] md:block" />
                <ArrowDown className="h-4 w-4 text-[#84CC6C] md:hidden" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
