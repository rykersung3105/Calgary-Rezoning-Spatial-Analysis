export interface ProjectMetaConfig {
  authors: string;
  courseTerm: string;
  institution: string;
}

export type OutcomeCategoryKey =
  | 'total'
  | 'wats_core'
  | 'roads'
  | 'wrs_ex_new_carts'
  | 'wrs_new_carts'
  | 'trees';

export type NonTotalOutcomeKey = Exclude<OutcomeCategoryKey, 'total'>;

export type StratumKey =
  | 'established176'
  | 'allClean212'
  | 'establishedRcg146'
  | 'greenfield36';

export type LisaQuadrant = 'HH' | 'HL' | 'LH' | 'LL' | 'NS';

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

export interface CommunityLisaInfo {
  q: LisaQuadrant;
  p: number;
  pFdr?: number;
  lagDelta: number;
  delta: number;
}

export interface CommunityGwrInfo {
  localBetaMm: number;
  localBetaPre311: number;
  localBetaDensity: number;
  localR2: number;
  olsStdResid: number;
  gwrStdResid: number;
}

export interface CommunityRecord {
  commCode: string;
  name: string;
  sector: string;
  stratum:
    | 'established_rcg'
    | 'established_non_rcg'
    | 'greenfield_developing'
    | 'greenfield_complete';
  isEstablished: boolean;
  isRcgBlanket: boolean;
  isClean: boolean;
  policyParcels: number;
  preParcels: number;
  medianBuildAge: number;
  grossDensityPerHa: number;
  pctRcg2026: number;
  pctRg2026: number;
  pwMmUnits: number;
  pwMmPer1k: number;
  pwImprUnits: number;
  pwImprPer1k: number;
  pwAptUnits: number;
  pwAptPer1k: number;
  preRates: Record<OutcomeCategoryKey, number>;
  postRates: Record<OutcomeCategoryKey, number>;
  lisa: Partial<Record<OutcomeCategoryKey, CommunityLisaInfo>>;
  commLagR: Partial<Record<NonTotalOutcomeKey, number[]>>;
  gwrEst: Partial<Record<OutcomeCategoryKey, CommunityGwrInfo>>;
  gwrRcg?: Partial<Record<OutcomeCategoryKey, CommunityGwrInfo>>;
  gwrAll: Partial<Record<OutcomeCategoryKey, CommunityGwrInfo>>;
  pwCohortMmUnits?: number;
  pwCohortMmPer1k?: number;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface NonResidentialPolygon {
  commCode: string;
  name: string;
  maskReason: string;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface HdbscanPointRecord {
  id: string;
  lng: number;
  lat: number;
  commCode: string;
  stratumGroup: 'established' | 'greenfield';
  clusterId?: number;
  isClustered: boolean;
  cityClusterId?: number;
  isCityClustered: boolean;
  typology?: string;
  units: number;
  appliedDate?: string;
  completedDate?: string;
  postRepeal?: boolean;
}

export interface Category311Breakdown {
  key: string;
  label: string;
  prefixHint: string;
  prePolicyCount: number;
  postEnactmentCount: number;
  totalCount: number;
  pctShare: number;
  isPositiveControl?: boolean;
}

export interface LifecycleTypologyRow {
  key: string;
  label: string;
  group: string;
  preRepealUnits: number;
  postRepealUnits: number;
  completedTotal: number;
  postRepealPct: number;
  activePipelineUnits: number;
  medianBuildDays: number;
}

export interface PartialSpearmanCell {
  rho: number;
  p: number;
}

export interface PartialSpearmanRow {
  key: string;
  label: string;
  cells: Record<OutcomeCategoryKey, PartialSpearmanCell>;
}

export interface CcfLagPoint {
  lag: number;
  r: number;
  ciLo: number;
  ciHi: number;
  p: number;
}

export interface AncovaModelMetrics {
  betaMm: number;
  seMm: number;
  pMm: number;
  betaImpr: number;
  seImpr: number;
  pImpr: number;
  betaApt: number;
  seApt: number;
  pApt: number;
  betaPre311: number;
  pPre311: number;
  betaAge: number;
  pAge: number;
  betaDensity: number;
  pDensity: number;
  adjR2: number;
  aic: number;
  residMoranI: number;
  residMoranP: number;
}

export interface OlsMetrics extends AncovaModelMetrics {
  maxVif: number;
  koenkerBpP: number;
  seMmHc3?: number;
  pMmHc3?: number;
}

export interface SemMetrics extends AncovaModelMetrics {
  lambda: number;
  lambdaP: number;
  lrP: number;
}

export interface GwrSummaryMetrics {
  bandwidth: number;
  betaMmMean: number;
  betaMmMin: number;
  betaMmMax: number;
  betaPre311Mean: number;
  betaDensityMean: number;
  localR2Mean: number;
  adjR2: number;
  aicc: number;
  residMoranI: number;
  residMoranP: number;
}

export interface OutcomeRegressionEntry {
  n: number;
  bivariate: {
    betaMm: number;
    seMm: number;
    pMm: number;
    adjR2: number;
  };
  controlsOnly: {
    betaMm: number;
    pMm: number;
    betaAge: number;
    pAge: number;
    adjR2: number;
  };
  ols: OlsMetrics;
  sem: SemMetrics;
  gwr?: GwrSummaryMetrics;
}

export interface StageBScatterPoint {
  commCode: string;
  name: string;
  stratum: string;
  isEstablished: boolean;
  zInfill: number;
  zOutcome: number;
}

export interface LiveAnalysisMeta {
  syncedAt: string;
  latestDevPermitDate: string;
  latestBldgDate: string;
  latest311Date: string;
  enactmentDate: string;
  repealDate: string;
  totalDevPermits: number;
  completedPermitsTotal: number;
  completedUnitsTotal: number;
  pwCompletedNonSfdUnits: number;
  pwCompletedMmUnits: number;
  pwCompletedImprSuiteUnits: number;
  pwCompletedAptUnits: number;
  pwPostRepealNonSfdUnits: number;
  pwPostRepealPct: number;
  activePipelineNonSfdUnits: number;
  estPwMmUnits: number;
  gfPwMmUnits: number;
  stageACohortDefinition?: string;
  post24CompletedMmUnits?: number;
  estPost24MmUnits?: number;
  gfPost24MmUnits?: number;
  post24CompletedImprSuiteUnits?: number;
  post24CompletedAptUnits?: number;
  total311Requests: number;
  excludedNonRes311: number;
  prePolicyParcelTotal: number;
  totalResidentialParcels: number;
  totalMunicipalAreas: number;
  residentialCommunitiesCount: number;
  maskedOutCommunitiesCount: number;
  establishedCount: number;
  establishedRcgCount: number;
  greenfieldCount: number;
  greenfieldCleanCount: number;
  allCleanCount: number;
  unmaskedMeanMmPer1k: number;
  maskedMeanMmPer1k: number;
  hdbscanEstClusters: number;
  hdbscanEstPermits: number;
  hdbscanEstUnits: number;
  hdbscanEstClusteredUnitPct: number;
  hdbscanCityClusters: number;
  hdbscanCityPermits: number;
  hdbscanCityUnits: number;
  hdbscanCityClusteredUnitPct: number;
  quarters: string[];
  enactmentQuarterIdx: number;
  repealQuarterIdx: number;
  bounds: [[number, number], [number, number]];
}

export interface LiveAnalysisBundle {
  meta: LiveAnalysisMeta;
  category311Breakdown: Category311Breakdown[];
  lifecycle: LifecycleTypologyRow[];
  quarterlySeries: {
    devPermitsPer1k: number[];
    completedMmEstPer1k: number[];
    completedMmGfPer1k: number[];
    completedMmAllPer1k: number[];
    phys311Per1k: number[];
    carts311EstPer1k: number[];
    carts311GfPer1k: number[];
    carts311AllPer1k: number[];
  };
  nonResidentialPolygons: NonResidentialPolygon[];
  communities: CommunityRecord[];
  hdbscanPoints: HdbscanPointRecord[];
  lisaSummary: Record<OutcomeCategoryKey, Record<LisaQuadrant, number>>;
  partialSpearman: PartialSpearmanRow[];
  ccfSeries: Record<NonTotalOutcomeKey, CcfLagPoint[]>;
  regressions: Record<StratumKey, Record<OutcomeCategoryKey, OutcomeRegressionEntry>>;
  scatterPoints: Record<'established176' | 'allClean212', Record<OutcomeCategoryKey, StageBScatterPoint[]>>;
}

export interface SyncStatusResponse {
  state: 'idle' | 'syncing' | 'ready' | 'error';
  step: string;
  progressPct: number;
  lastSyncedAt?: string;
  errorMessage?: string;
}

export interface CitationItem {
  id: string;
  category: 'Urban Policy' | 'Spatial Methods' | 'Data Ethics' | 'Municipal Data';
  authors: string;
  year: string;
  title: string;
  publication: string;
  url?: string;
  roleInStudy: string;
}
