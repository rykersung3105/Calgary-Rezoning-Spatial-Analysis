import React, { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';

type GlossaryCategory =
  | 'All'
  | 'Policy & Geographic Concepts'
  | 'Spatial-Temporal Tools'
  | 'Regression Models & Variables'
  | 'Diagnostics & Fit Metrics';

interface UniversityResource {
  label: string;
  institution: string;
  url: string;
}

interface GlossaryEntry {
  id: string;
  term: string;
  symbol?: string;
  category: Exclude<GlossaryCategory, 'All'>;
  plainDefinition: string;
  studyContext: string;
  resources: UniversityResource[];
}

const SYMBOL_KEY: Array<{ symbol: string; meaning: string }> = [
  { symbol: 'Y', meaning: 'Post-Enactment Physical 311 Rate (ln-transformed, by asset)' },
  { symbol: 'X₁', meaning: 'Log Completed Density Units Rate (units per 1k policy parcels)' },
  { symbol: 'X₂, X₃', meaning: 'Completed Secondary Suites & Multi-Unit Apartments (controls)' },
  { symbol: 'X₄', meaning: 'Pre-Policy Physical 311 Baseline Rate (Jan 2022–Aug 2024)' },
  { symbol: 'X₅', meaning: 'Median Community Building Age (years)' },
  { symbol: 'X₆', meaning: 'Log Residential Parcel Density, ln(1 + parcels / ha)' },
  { symbol: 'HDBSCAN', meaning: 'Hierarchical Density-Based Spatial Clustering of exact addresses' },
  { symbol: 'LISA', meaning: 'Bivariate Local Moran’s I quadrants (HH, HL, LH, LL)' },
  { symbol: 'r / ρs / Lag', meaning: 'Quarterly cross-correlation r (-4Q..+4Q) & Partial Spearman ρs' },
  { symbol: 'β / λ / k', meaning: 'Standardized slope, SEM neighbor error λ & GWR neighbor count k' },
  { symbol: 'Adj. R²', meaning: 'Share of neighborhood variation explained (complexity-adjusted)' },
  { symbol: 'p / VIF / AIC', meaning: 'Significance, overlap check (1.88–4.91), and model fit score' },
];

const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  // 1. Policy & Geographic Concepts
  {
    id: 'blanket-rezoning',
    term: 'Blanket Rezoning (R-CG, R-G, H-GO) & Density Units',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'A citywide zoning change that lets property owners build small multi-unit housing like rowhouses, townhouses, fourplexes, and backyard suites ("density units" or "gentle density" homes) on lots previously restricted to single-detached houses, without special parcel-by-parcel rezoning hearings.',
    studyContext:
      'Evaluates Calgary’s blanket rezoning period (Aug 6, 2024 to Aug 4, 2026) and traces both early Development Permit filings and finalized Building Permit unit completions.',
    resources: [
      {
        label: 'Gentle Density in Canadian Cities',
        institution: 'U of T School of Cities',
        url: 'https://schoolofcities.github.io/gentle-density/',
      },
      {
        label: 'Housing Policy & Urban Research',
        institution: 'U of T School of Cities',
        url: 'https://schoolofcities.utoronto.ca/themes/housing/',
      },
    ],
  },
  {
    id: 'dual-role-permits',
    term: 'Development Permits vs. Completed Building Permits (Construction Lag)',
    symbol: 'Intent vs. Built',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'A Development Permit shows a builder asking permission to construct a project ("policy intent"), while a Completed Building Permit means crews finished building the homes and people can actually move in and use water, roads, and waste carts.',
    studyContext:
      'Shows that Developer applications spiked 5.6x right after August 2024 and dropped after repeal, while 28.6% of policy-window homes finished construction after repeal and 23,402 units remain in the active build pipeline.',
    resources: [
      {
        label: 'Permits, Starts, and Completions',
        institution: 'Real Estate Economics (Somerville, 2001)',
        url: 'https://doi.org/10.1111/1080-8620.00006',
      },
    ],
  },
  {
    id: 'residential-masking',
    term: 'Residential District Masking & Established vs. Greenfield Strata',
    symbol: '218 Res · 176 Est',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'Filtering out industrial parks, airports, rivers, and large natural reserves before running neighborhood statistics so empty non-residential land does not drag down city averages, while separating older built-out neighborhoods from brand-new greenfield suburbs.',
    studyContext:
      'Narrowing 308 municipal boundaries down to 218 residential communities (212 after excluding 6 brand-new subdivisions with fewer than 4 pre-policy lots) lets us compare Established (N = 176, mostly R-CG) against Greenfield (N = 36, R-G) separately.',
    resources: [
      {
        label: 'GIS & Spatial Analysis Tutorials',
        institution: 'U of T Map & Data Library',
        url: 'https://mdl.library.utoronto.ca/technology/tutorials',
      },
      {
        label: 'GIS Research Guide',
        institution: 'University of Toronto Libraries',
        url: 'https://guides.library.utoronto.ca/gis',
      },
    ],
  },
  {
    id: 'cosp-centrepoints',
    term: 'Change of Support & Community Centrepoint Snapping',
    symbol: 'COSP · per 1k parcels',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'To protect resident privacy, Calgary moves public 311 tickets to the center point of each neighborhood rather than showing exact home addresses. Matching building points and 311 rates at the same neighborhood boundary keeps measurements accurate across datasets.',
    studyContext:
      'We inspect exact completed home addresses at the parcel scale using HDBSCAN, then evaluate 311 service rates and spatial regressions at Calgary’s Community District reporting scale using parcel counts from each matching year (and collapsing condo units onto unique parcel footprints).',
    resources: [
      {
        label: 'Combining Incompatible Spatial Data',
        institution: 'Journal of the American Statistical Association',
        url: 'https://doi.org/10.1198/016214502760047140',
      },
      {
        label: 'Urban Maps & Data Visualization',
        institution: 'U of T School of Cities',
        url: 'https://schoolofcities.github.io/',
      },
    ],
  },
  {
    id: 'positive-control',
    term: 'Positive Control Variable (WRS New Carts*)',
    symbol: 'WRS New Carts*',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'A built-in reality check in an observational study: choosing an outcome where we already know a genuine link must exist, so we can confirm our statistical model detects real physical change when it happens.',
    studyContext:
      'Whenever new density homes finish construction and residents move in, households request new black, blue, and green Waste & Recycling Services carts (WRS New Carts*). Seeing strong, significant links on carts (Lag 0Q r = +0.074, Partial Spearman ρs = +0.344, Established SEM β₁ = +0.310, Strict R-CG SEM β₁ = +0.402) proves our null results on shared physical assets are genuine.',
    resources: [
      {
        label: 'Causality & Observational Checks',
        institution: 'University of Toronto (Telling Stories with Data)',
        url: 'https://tellingstorieswithdata.com/14-causality_from_obs.html',
      },
    ],
  },

  {
    id: 'municipal-311-departments',
    term: 'Municipal 311 Service Departments (WRS, WATS & CBS)',
    symbol: 'WRS · WATS · CBS',
    category: 'Policy & Geographic Concepts',
    plainDefinition:
      'Calgary routes citizen 311 service requests to specialized operating departments: Waste & Recycling Services (WRS) manages garbage, recycling, and compost carts; Water Services (WATS) manages water mains, sewer backups, and surface drainage; and Roads plus Parks handle street maintenance and boulevard trees, separate from Community & Bylaw Services (CBS) non-physical complaints.',
    studyContext:
      'Isolating 981,493 physical infrastructure and move-in requests across WRS New Carts* (3.7%), WRS Operational Waste (31.8%), WATS Core pipes (12.5%), WATS Other (5.3%), Roads (39.2%), and Parks & Trees (7.5%) prevents routine CBS bylaw noise from obscuring physical infrastructure capacity.',
    resources: [
      {
        label: 'Calgary 311 Service Requests Open Data',
        institution: 'City of Calgary Open Data Portal',
        url: 'https://data.calgary.ca/Services-and-Amenities/311-Service-Requests/iahh-g8bj',
      },
    ],
  },

  // 2. Spatial-Temporal Tools
  {
    id: 'hdbscan-clustering',
    term: 'HDBSCAN (Hierarchical Density-Based Spatial Clustering)',
    symbol: 'HDBSCAN (min=5)',
    category: 'Spatial-Temporal Tools',
    plainDefinition:
      'A pattern-finding method that locates real-world pockets where addresses naturally pack closely together, without forcing points into pre-drawn grid boxes. Isolated projects stay labeled as background noise so clusters trace true street-level corridors.',
    studyContext:
      'Identifies 197 density unit completion clusters inside Established Calgary (covering 85.8% of completed units, or 560 clusters citywide), adapting naturally to both compact urban blocks and larger suburban lots.',
    resources: [
      {
        label: 'HDBSCAN Hierarchical Density Estimates',
        institution: 'Campello, Moulavi & Sander (2013)',
        url: 'https://doi.org/10.1007/978-3-642-37456-2_14',
      },
      {
        label: 'Spatial Analysis Workshop',
        institution: 'U of T Map & Data Library',
        url: 'https://mdl.library.utoronto.ca/technology/tutorials/workshop-recording-arcgis-pro-spatial-analysis-nov-1-2024',
      },
    ],
  },
  {
    id: 'bivariate-lisa',
    term: 'Bivariate Local Moran’s I (LISA Clusters & Outliers)',
    symbol: 'LISA (HH / HL / LH / LL)',
    category: 'Spatial-Temporal Tools',
    plainDefinition:
      'Measures whether a neighborhood with lots of completed infill tends to sit right next to neighbors experiencing rising 311 service calls (High-High hot spots) or whether the two move independently across borders.',
    studyContext:
      'Evaluated across N = 176 Established communities for all six 311 categories: WRS New Carts* stands out with 10 High-High clusters (Shaganappi, Rosscarrock, West Hillhurst, Richmond, Rosemont...) and 4 High-Low outliers, while WATS Core pipes record 3 High-High clusters (Wildwood, Taradale, Haysboro) and Total Physical 311 records 5 High-High clusters alongside 16 High-Low resilient corridors (Banff Trail, Capitol Hill, Mount Pleasant...).',
    resources: [
      {
        label: 'Local Indicators of Spatial Association (LISA)',
        institution: 'UChicago GeoDa Center',
        url: 'https://geodacenter.github.io/workbook/6a_local_auto/lab6a.html',
      },
      {
        label: 'Global Spatial Autocorrelation (Moran’s I)',
        institution: 'UChicago GeoDa Center',
        url: 'https://geodacenter.github.io/workbook/5a_global_auto/lab5a.html',
      },
    ],
  },
  {
    id: 'queen-contiguity',
    term: 'Queen Contiguity Spatial Weights',
    symbol: 'W',
    category: 'Spatial-Temporal Tools',
    plainDefinition:
      'A rule defining which districts count as immediate neighbors in a spatial model. Like a queen on a chessboard, two communities count as neighbors if they share any edge or corner vertex.',
    studyContext:
      'Connects Calgary’s residential Community Districts for Bivariate LISA testing, Moran’s I checks, and Spatial Error (SEM) regression.',
    resources: [
      {
        label: 'Contiguity-Based Spatial Weights',
        institution: 'UChicago GeoDa Center',
        url: 'https://geodacenter.github.io/workbook/4a_contig_weights/lab4a.html',
      },
    ],
  },
  {
    id: 'completion-ccf',
    term: 'Completion-Infrastructure Cross-Correlation (CCF) & Partial Spearman',
    symbol: 'r (-4Q..+4Q) · ρs',
    category: 'Spatial-Temporal Tools',
    plainDefinition:
      'Cross-correlation checks whether a quarterly bump in finished homes is followed by 311 service calls before, during, or up to a year after move-in, after removing seasonal weather cycles. Partial Spearman tests whether housing volume and 311 call changes move up together across ranks even when holding baseline age and density constant.',
    studyContext:
      'Only WRS New Carts* spikes cleanly around completion (Lag -1Q r = +0.046, p = 0.028; Lag 0Q r = +0.074, p = 0.0009; Lag +1Q r = +0.064, p = 0.0011; Partial Spearman ρs = +0.344, p < 0.001), whereas water mains, roads, operational waste, and trees remain flat near zero (p >= 0.066 in CCF; p >= 0.526 in Partial Spearman). Note that Lag denotes quarterly timing (-4Q to +4Q), distinct from GWR nearest-neighbor bandwidth k.',
    resources: [
      {
        label: 'Measures of Correlation (SOGA-R)',
        institution: 'Freie Universität Berlin',
        url: 'https://www.geo.fu-berlin.de/en/v/soga-r/Basics-of-statistics/Descriptive-Statistics/Measures-of-Relation-Between-Variables/Correlation/index.html',
      },
    ],
  },

  // 3. Regression Models & Variables
  {
    id: 'ancova-reduction',
    term: 'ANCOVA (Analysis of Covariance) & Confounder Control',
    symbol: 'ANCOVA',
    category: 'Regression Models & Variables',
    plainDefinition:
      'A regression setup that estimates the effect of new housing completions while holding each neighborhood’s pre-policy 311 baseline and urban form constant. Watching how a raw slope drops once these background controls are included reveals how much of the apparent link was actually pre-existing neighborhood wear.',
    studyContext:
      'Controlling for pre-policy 311 baseline demand, building age, dwelling density, suites, and apartments shrinks the Total 311 density unit slope in Established Calgary (N = 176) from +0.218 (raw bivariate, p = 0.004) to non-significant +0.009 (SEM, p = 0.628), while WRS New Carts* stays large and significant (+0.310, p < 0.001). In the Strict R-CG blanket stratum (N = 146), WATS Core retains a modest +0.103 signal (p = 0.006).',
    resources: [
      {
        label: 'Getting Started with ANCOVA',
        institution: 'University of Virginia Library',
        url: 'https://library.virginia.edu/data/articles/getting-started-with-analysis-of-covariance',
      },
      {
        label: 'Causality & Confounding in Observational Data',
        institution: 'University of Toronto (Telling Stories with Data)',
        url: 'https://tellingstorieswithdata.com/14-causality_from_obs.html',
      },
    ],
  },
  {
    id: 'log-linear-betas',
    term: 'Log-Linear Transformation & Standardized Beta Coefficients',
    symbol: 'ln(1 + x), β',
    category: 'Regression Models & Variables',
    plainDefinition:
      'Taking ln(1 + x) gently compresses extreme values in skewed city permit and 311 rates while keeping zero-completion communities valid. Converting every predictor into z-scores puts all slopes (betas) on the same standard-deviation yardstick.',
    studyContext:
      'In our Established SEM model for WRS New Carts*, beta = +0.310 means a 1 SD jump in completed density unit volume produces roughly a +0.31 SD jump in cart delivery calls even after holding prior demand constant.',
    resources: [
      {
        label: 'Interpreting Log Transformations in Linear Models',
        institution: 'University of Virginia Library',
        url: 'https://library.virginia.edu/data/articles/interpreting-log-transformations-in-a-linear-model',
      },
    ],
  },
  {
    id: 'ols-sem-gwr',
    term: 'OLS, Spatial Error Model (SEM) & GWR Regression Ladder',
    symbol: 'OLS -> SEM -> GWR',
    category: 'Regression Models & Variables',
    plainDefinition:
      'We move step by step from a single citywide straight-line regression (OLS), to a Spatial Error Model (SEM, parameter lambda) that accounts for shared neighboring weather, soil, or service zones, to Geographically Weighted Regression (GWR), which lets each neighborhood have its own local slope using its nearest neighbors.',
    studyContext:
      'SEM removes leftover geographic error clustering completely (Moran’s I drops from +0.268 to -0.016 on Total 311, N = 176), while GWR uses adaptive neighbor count k (k = 44 to 130 communities, distinct from quarterly CCF Lag) to map local sensitivity across Established (N = 176), Strict R-CG (N = 146), and All Residential (N = 212) strata.',
    resources: [
      {
        label: 'Spatial Regression (OLS & SEM)',
        institution: 'Geographic Data Science',
        url: 'https://geographicdata.science/book/notebooks/11_regression.html',
      },
      {
        label: 'Geographically Weighted Modelling & GWR',
        institution: 'Maynooth University NCG',
        url: 'https://gwr.maynoothuniversity.ie/',
      },
    ],
  },

  // 4. Diagnostics & Fit Metrics
  {
    id: 'adjusted-r2',
    term: 'Adjusted R² (Coefficient of Determination)',
    symbol: 'Adj. R²',
    category: 'Diagnostics & Fit Metrics',
    plainDefinition:
      'Shows how much of the neighborhood-to-neighborhood difference in 311 rates the model successfully explains (from 0 to 1), adjusting for the number of variables included.',
    studyContext:
      'Reaches Adjusted R² = 0.961 on Total 311 (SEM, driven heavily by persistent baseline service rates) and 0.749 on WRS New Carts* in Established Calgary (0.867 across all 212 residential communities).',
    resources: [
      {
        label: 'Linear Models & Goodness of Fit',
        institution: 'University of Toronto (Telling Stories with Data)',
        url: 'https://tellingstorieswithdata.com/12-ijalm.html',
      },
    ],
  },
  {
    id: 'p-value-vif-aic',
    term: 'p-Value, Max VIF & AIC / AICc',
    symbol: 'p < 0.05 · VIF · AIC',
    category: 'Diagnostics & Fit Metrics',
    plainDefinition:
      'The p-value checks whether a pattern could happen by luck alone (< 0.05 flags a real statistical signal). Max VIF confirms predictor variables are not hopelessly tangled together (values under 7.5 are clean). Lower or more negative AIC/AICc scores identify the best-fitting model.',
    studyContext:
      'All models stay well below collinearity limits (Max VIF = 1.88 to 4.91 across all strata and outcomes), and moving from OLS to SEM cuts AIC by up to 22 points on Total 311 (-66.2 to -88.4) and 31 points on All Roads (123.8 to 92.4).',
    resources: [
      {
        label: 'Critical Value & p-Value Approach (SOGA-R)',
        institution: 'Freie Universität Berlin',
        url: 'https://www.geo.fu-berlin.de/en/v/soga-r/Basics-of-statistics/Hypothesis-Tests/Introduction-to-Hypothesis-Testing/Critical-Value-and-the-p-Value-Approach/index.html',
      },
      {
        label: 'Regression Diagnostics & Multicollinearity (VIF)',
        institution: 'UCLA OARC Stats',
        url: 'https://stats.oarc.ucla.edu/stata/webbooks/reg/chapter2/stata-webbooksregressionwith-statachapter-2-regression-diagnostics/',
      },
    ],
  },
  {
    id: 'residuals-moran-koenker',
    term: 'Residual Moran’s I & Koenker-BP Non-Stationarity Check',
    symbol: 'Resid. I · BP p',
    category: 'Diagnostics & Fit Metrics',
    plainDefinition:
      'Residuals are the gaps between what a model predicts and actual neighborhood 311 rates. Testing residuals with Moran’s I checks whether leftover mistakes still clump together on the map; the Koenker-BP test checks whether relationships vary unevenly across the city.',
    studyContext:
      'OLS leaves residual clustering on Total 311 (Moran’s I = +0.268, p < 0.001), which SEM fixes completely (-0.016, p = 0.834). Significant Koenker-BP on WRS New Carts* (p = 0.0005 in Established N = 176; p = 0.0063 in Strict R-CG N = 146) confirms local GWR mapping adds real insight.',
    resources: [
      {
        label: 'Understanding Linear Regression Residuals',
        institution: 'University of Virginia Library',
        url: 'https://library.virginia.edu/data/articles/diagnostic-plots',
      },
      {
        label: 'Spatial Autocorrelation Diagnostics',
        institution: 'UChicago GeoDa Center',
        url: 'https://geodacenter.github.io/workbook/5a_global_auto/lab5a.html',
      },
    ],
  },
];

const CATEGORIES: GlossaryCategory[] = [
  'All',
  'Policy & Geographic Concepts',
  'Spatial-Temporal Tools',
  'Regression Models & Variables',
  'Diagnostics & Fit Metrics',
];

export const GlossarySection: React.FC = () => {
  const [category, setCategory] = useState<GlossaryCategory>('All');

  const filtered = useMemo(() => {
    if (category === 'All') return GLOSSARY_ENTRIES;
    return GLOSSARY_ENTRIES.filter((entry) => entry.category === category);
  }, [category]);

  return (
    <section
      id="glossary"
      className="scroll-mt-20 border-t border-[#233B57] bg-[#0D1A29] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1160px] px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Sticky Header & Quick Symbol Key */}
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-24">
              <div className="border-b-2 border-[#254E7A] pb-4">
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                  06. Glossary
                </span>
                <h2 className="mt-2 font-serif text-3xl font-bold text-[#F8FAFC]">
                  Glossary &amp; Methodological Guide
                </h2>
              </div>

              {/* Quick Symbol Key */}
              <div className="mt-6 border border-[#233B57] bg-[#101E30] p-4">
                <span className="block border-b border-[#233B57] pb-2 font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                  Quick Symbol Key
                </span>
                <dl className="mt-3 space-y-2 text-xs">
                  {SYMBOL_KEY.map((item) => (
                    <div key={item.symbol} className="flex items-baseline gap-2.5">
                      <dt className="w-20 shrink-0 font-mono font-semibold text-[#F8FAFC]">
                        {item.symbol}
                      </dt>
                      <dd className="text-[#CBD5E1]">{item.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>

          {/* Right Category Filter & Cards */}
          <div className="lg:col-span-8">
            {/* Editorial Filter Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-[#233B57] pb-4">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`border px-3 py-1.5 font-display text-sm font-semibold uppercase tracking-[0.04em] transition-colors cursor-pointer ${
                      active
                        ? 'border-[#3B6B9B] bg-[#1B426E] text-white'
                        : 'border-[#233B57] bg-[#101E30] text-[#CBD5E1] hover:border-[#3B628E] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Glossary Cards */}
            <div className="mt-6 space-y-4">
              {filtered.map((entry) => (
                <article
                  key={entry.id}
                  id={entry.id}
                  className="scroll-mt-24 border border-[#233B57] bg-[#101E30] p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#84CC6C]">
                      {entry.category}
                    </span>
                    {entry.symbol && (
                      <span className="border border-[#2B4769] bg-[#0B1522] px-2 py-0.5 font-mono text-[11px] font-medium text-[#E2E8F0]">
                        {entry.symbol}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-1.5 font-serif text-lg font-bold text-[#F8FAFC]">
                    {entry.term}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                    {entry.plainDefinition}
                  </p>

                  <div className="mt-3 border-l-2 border-[#3B6B9B] bg-[#0B1522] px-3.5 py-2.5 text-xs leading-relaxed text-[#E2E8F0]">
                    <span className="font-semibold text-[#84CC6C]">In This Study: </span>
                    {entry.studyContext}
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#94A3B8] font-muted">
                      Further Reading:
                    </span>
                    {entry.resources.map((res) => (
                      <a
                        key={res.url}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#F8FAFC] underline decoration-white/80 underline-offset-4 transition-colors hover:text-[#84CC6C] hover:decoration-[#84CC6C]"
                      >
                        <span>
                          {res.institution}: {res.label}
                        </span>
                        <ExternalLink className="h-3 w-3 text-[#CBD5E1]" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
