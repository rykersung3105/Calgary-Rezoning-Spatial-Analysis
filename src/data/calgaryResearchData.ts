import type { CitationItem, ProjectMetaConfig } from '../types/research';

export const DEFAULT_PROJECT_META: ProjectMetaConfig = {
  authors: 'Ryker Sung',
  courseTerm: 'GIS Spatial Analysis · December 2026',
  institution: 'University of Toronto',
};

export interface DatasetRow {
  dataset: string;
  endpointId: string;
  temporalCoverage: string;
  filterCriteria: string;
  analyticalRole: string;
}

export const CORE_DATASETS: DatasetRow[] = [
  {
    dataset: 'Development Permits (data.calgary.ca)',
    endpointId: '6933-unw5',
    temporalCoverage: 'Jan 2022 – Latest',
    filterCriteria:
      'Filtered to infill and low/medium-density ground-oriented applications across R-CG, R-G, and H-GO zones with valid parcel coordinates and applied dates.',
    analyticalRole:
      'Tracks the early policy-anticipation wave and sharp post-repeal drop in developer applications across quarters.',
  },
  {
    dataset: 'Building Permits · Completed Supply (data.calgary.ca)',
    endpointId: 'c2es-76ed',
    temporalCoverage: 'Jan 2022 – Latest',
    filterCriteria:
      'Filtered strictly to finalized residential permits (statuscurrent = Completed, housingunits > 0), separating ground-oriented Density Units (rowhouses, townhouses, duplexes) from secondary suites and apartments.',
    analyticalRole:
      'Anchors HDBSCAN micro-clusters, completion-infrastructure time-lag tests, and Stage B neighborhood supply rates (accounting for post-repeal build finish times).',
  },
  {
    dataset: '311 Service Requests · Physical Infrastructure (data.calgary.ca)',
    endpointId: 'iahh-g8bj',
    temporalCoverage: 'Jan 2022 – Latest',
    filterCriteria:
      'Filtered strictly to physical public assets across five groups: WATS Core (water/sewer), Roads, WRS ex-Carts, WRS New Carts* (move-in positive control), and Trees; subjective Bylaw/neighbor complaints excluded.',
    analyticalRole:
      'Aggregated to native Community Districts by policy window; WRS New Carts* confirms expected move-in demand against fixed pipe and road assets.',
  },
  {
    dataset: '2026 Property Assessments & Zoning (data.calgary.ca)',
    endpointId: '4bsw-nn7w',
    temporalCoverage: 'Pre vs. Policy Parcels',
    filterCriteria:
      'Residential parcel records grouped by community, collapsing multi-unit condominium buildings onto unique parcel footprints with median construction age and 2026 R-CG vs. R-G share.',
    analyticalRole:
      'Builds accurate period-specific parcel denominators so growing greenfield neighborhoods are fairly scaled, plus urban-form regression controls.',
  },
  {
    dataset: 'Calgary Community Boundaries (data.calgary.ca)',
    endpointId: 'ab7m-f369',
    temporalCoverage: 'Static Administrative',
    filterCriteria:
      'All 308 municipal areas masked down to 218 residential communities (removing 90 non-residential parks, airport, and industrial zones) and split into Established (176) vs. Greenfield (42) strata.',
    analyticalRole:
      'Serves as the natural spatial unit for 311 alignment, Queen-contiguity spatial weights, Bivariate LISA, and Stage B ANCOVA models.',
  },
];

export const CITATIONS: CitationItem[] = [
  // Urban Policy
  {
    id: 'buchler-lutz-2024',
    category: 'Urban Policy',
    authors: 'Büchler, S., & Lutz, E.',
    year: '2024',
    title: 'Making housing affordable? The local effects of relaxing land-use regulation',
    publication: 'Journal of Urban Economics, 143, 103689',
    url: 'https://doi.org/10.1016/j.jue.2024.103689',
    roleInStudy:
      'Explains why broad upzoning clusters in older central neighborhoods and unfolds across multi-year construction pipelines.',
  },
  {
    id: 'been-ellen-oregan-2025',
    category: 'Urban Policy',
    authors: 'Been, V., Ellen, I. G., & O’Regan, K.',
    year: '2025',
    title: 'Supply skepticism revisited',
    publication: 'Housing Policy Debate, 35(1), 96–113',
    url: 'https://doi.org/10.1080/10511482.2024.2334011',
    roleInStudy:
      'Frames why visible infill construction triggers neighborhood pushback over perceived crowding and infrastructure strain.',
  },
  {
    id: 'somerville-2001',
    category: 'Urban Policy',
    authors: 'Somerville, C. T.',
    year: '2001',
    title: 'Permits, starts, and completions: Structural relationships versus real options',
    publication: 'Real Estate Economics, 29(1), 161–190',
    url: 'https://doi.org/10.1111/1080-8620.00006',
    roleInStudy:
      'Justifies separating early Development Permit applications (policy intent) from Completed Building Permit units (actual physical occupancy and service load).',
  },
  {
    id: 'greenaway-mcgrevy-phillips-2023',
    category: 'Urban Policy',
    authors: 'Greenaway-McGrevy, R., & Phillips, P. C. B.',
    year: '2023',
    title: 'The impact of upzoning on housing construction in Auckland',
    publication: 'Journal of Urban Economics, 136, 103555',
    url: 'https://doi.org/10.1016/j.jue.2023.103555',
    roleInStudy:
      'Comparative evidence showing how multi-unit density housing responses materialize sequentially across building permit cohorts after reform.',
  },
  {
    id: 'school-of-cities-2025',
    category: 'Urban Policy',
    authors: 'School of Cities, University of Toronto.',
    year: '2025',
    title: 'Canada housing starts and urban affordability monitors (Calgary CMA profile)',
    publication: 'University of Toronto School of Cities',
    url: 'https://schoolofcities.github.io/gentle-density/',
    roleInStudy:
      'Documents Calgary’s simultaneous status as a national housing-starts leader alongside 15% core housing need in 2024.',
  },
  {
    id: 'calgary-choi-2025',
    category: 'Urban Policy',
    authors: 'Choi, M. (City of Calgary Administration).',
    year: '2025',
    title: 'Citywide rezoning infrastructure review: Approved infill units vs. capital upgrades',
    publication: 'City of Calgary Intergovernmental & Corporate Administration Briefing (CBC News Calgary)',
    url: 'https://www.calgary.ca/planning/projects/rezoning.html',
    roleInStudy:
      'Provides the primary municipal empirical claim tested in this study (<1% of approved infill units required new public infrastructure).',
  },

  // Spatial Methods
  {
    id: 'gotway-young-2002',
    category: 'Spatial Methods',
    authors: 'Gotway, C. A., & Young, L. J.',
    year: '2002',
    title: 'Combining incompatible spatial data',
    publication: 'Journal of the American Statistical Association, 97(458), 632–648',
    url: 'https://doi.org/10.1198/016214502760047140',
    roleInStudy:
      'Governs our Change of Support (COSP) design: mapping exact permit addresses via HDBSCAN while running 311 comparisons at the native Community District reporting scale.',
  },
  {
    id: 'ester-et-al-1996',
    category: 'Spatial Methods',
    authors: 'Ester, M., Kriegel, H.-P., Sander, J., & Xu, X.',
    year: '1996',
    title: 'A density-based algorithm for discovering clusters in large spatial databases with noise',
    publication: 'Proceedings of the Second International Conference on Knowledge Discovery and Data Mining (KDD-96), 226–231',
    roleInStudy:
      'Foundational density-based spatial clustering framework separating organic permit concentrations from isolated single-lot noise.',
  },
  {
    id: 'campello-moulavi-sander-2013',
    category: 'Spatial Methods',
    authors: 'Campello, R. J. G. B., Moulavi, D., & Sander, J.',
    year: '2013',
    title: 'Density-based clustering based on hierarchical density estimates',
    publication: 'Advances in Knowledge Discovery and Data Mining (PAKDD 2013), Springer LNCS 7819, 160–172',
    url: 'https://doi.org/10.1007/978-3-642-37456-2_14',
    roleInStudy:
      'Underpins HDBSCAN’s ability to find real multi-lot redevelopment pockets across both compact urban blocks and wider suburban lots without arbitrary boundary grids.',
  },
  {
    id: 'anselin-1995',
    category: 'Spatial Methods',
    authors: 'Anselin, L.',
    year: '1995',
    title: 'Local indicators of spatial association: LISA',
    publication: 'Geographical Analysis, 27(2), 93–115',
    url: 'https://doi.org/10.1111/j.1538-4632.1995.tb00338.x',
    roleInStudy:
      'Defines Bivariate Local Moran’s I (HH, HL, LH, LL quadrants) used to identify where completed infill coincides with 311 demand changes across neighboring districts.',
  },
  {
    id: 'greene-robinson-millward-2018',
    category: 'Spatial Methods',
    authors: 'Greene, C. S., Robinson, P. J., & Millward, A. A.',
    year: '2018',
    title: 'Canopy of advantage: Who benefits most from city trees?',
    publication: 'Journal of Environmental Management, 208, 24–35',
    url: 'https://doi.org/10.1016/j.jenvman.2017.12.015',
    roleInStudy:
      'Adapts the sequential spatial regression progression (OLS -> Spatial Error Model -> GWR) used inside our Stage B ANCOVA models.',
  },
  {
    id: 'brunsdon-fotheringham-1996',
    category: 'Spatial Methods',
    authors: 'Brunsdon, C., Fotheringham, A. S., & Charlton, M. E.',
    year: '1996',
    title: 'Geographically Weighted Regression: A method for exploring spatial nonstationarity',
    publication: 'Geographical Analysis, 28(4), 281–298',
    url: 'https://doi.org/10.1111/j.1538-4632.1996.tb00936.x',
    roleInStudy:
      'Underpins our adaptive bisquare GWR model revealing local differences in service sensitivity across established neighborhoods and greenfield suburbs.',
  },

  // Data Ethics
  {
    id: 'kontokosta-hong-2021',
    category: 'Data Ethics',
    authors: 'Kontokosta, C. E., & Hong, B.',
    year: '2021',
    title: 'Bias in smart city governance: How socio-spatial disparities in 311 complaint behavior impact the fairness of data-driven decisions',
    publication: 'Sustainable Cities and Society, 64, 102503',
    url: 'https://doi.org/10.1016/j.scs.2020.102503',
    roleInStudy:
      'Shows how demographic differences in resident propensity to file 311 tickets can bias municipal data if complaint volume is mistaken for objective infrastructure need.',
  },
  {
    id: 'obrien-sampson-winship-2015',
    category: 'Data Ethics',
    authors: 'O’Brien, D. T., Sampson, R. J., & Winship, C.',
    year: '2015',
    title: 'Ecometrics in the age of big data: Measuring and assessing "broken windows" using large-scale administrative records',
    publication: 'Sociological Methodology, 45(1), 101–147',
    url: 'https://doi.org/10.1177/0081175015576601',
    roleInStudy:
      'Supports separating physical infrastructure maintenance requests from subjective social or construction-dispute complaints when auditing 311 logs.',
  },
  {
    id: 'acolin-kim-2024',
    category: 'Data Ethics',
    authors: 'Acolin, A., & Kim, A. M.',
    year: '2024',
    title: '311 data bias in urban housing and infrastructure planning',
    publication: 'Journal of the American Planning Association',
    roleInStudy:
      'Reinforces pairing civic service request analytics with direct field audits so underserved communities are not overlooked.',
  },
  {
    id: 'boyd-crawford-2012',
    category: 'Data Ethics',
    authors: 'boyd, d., & Crawford, K.',
    year: '2012',
    title: 'Critical questions for Big Data: Provocations for a cultural, technological, and scholarly phenomenon',
    publication: 'Information, Communication & Society, 15(5), 662–679',
    url: 'https://doi.org/10.1080/1369118X.2012.678878',
    roleInStudy:
      'Frames our critique of treating administrative 311 counts as neutral ground truth rather than resident reporting behavior.',
  },
  {
    id: 'zook-et-al-2017',
    category: 'Data Ethics',
    authors: 'Zook, M., Barocas, S., boyd, d., Crawford, K., Keller, E., Gangadharan, S. P., Goodman, A., Hollander, R., Koenig, B. A., Metcalf, J., Narayanan, A., Nelson, A., & Pasquale, F.',
    year: '2017',
    title: 'Ten simple rules for responsible big data research',
    publication: 'PLoS Computational Biology, 13(3), e1005399',
    url: 'https://doi.org/10.1371/journal.pcbi.1005399',
    roleInStudy:
      'Guides responsible aggregation of parcel build-year records and respect for privacy-snapped municipal 311 coordinates.',
  },
  {
    id: 'dignazio-klein-2020',
    category: 'Data Ethics',
    authors: 'D’Ignazio, C., & Klein, L. F.',
    year: '2020',
    title: 'Data feminism',
    publication: 'MIT Press',
    roleInStudy:
      'Frames structural power asymmetries in municipal administrative data, cautioning against equating lower 311 complaint volume in tenant-heavy neighborhoods with zero infrastructure need.',
  },

  // Municipal Data
  {
    id: 'calgary-bylaw-21p2024',
    category: 'Municipal Data',
    authors: 'City of Calgary.',
    year: '2024a',
    title: 'Bylaw 21P2024: Land Use Bylaw 1P2007 Amendment (Citywide Residential Rezoning to R-CG)',
    publication: 'City of Calgary Planning & Development Services',
    url: 'https://www.calgary.ca/planning/projects/rezoning.html',
    roleInStudy:
      'Establishes the August 6, 2024 enactment date defining the R-CG / R-G / H-GO density rezoning policy regime.',
  },
  {
    id: 'calgary-home-is-here-2024',
    category: 'Municipal Data',
    authors: 'City of Calgary.',
    year: '2024b',
    title: 'Home is Here: The City of Calgary’s Housing Strategy (2024–2030) & Refresh Framework',
    publication: 'City of Calgary Housing Solutions',
    url: 'https://www.calgary.ca/communities/housing-in-calgary/housing-strategy.html',
    roleInStudy:
      'Provides the municipal policy mandate and actionable planning recommendations.',
  },
  {
    id: 'calgary-lub-1p2007',
    category: 'Municipal Data',
    authors: 'City of Calgary.',
    year: '2026a',
    title: 'Land Use Bylaw 1P2007 (Part 5: Low Density Residential Districts R-CG, R-G, H-GO)',
    publication: 'City of Calgary Land Use & Planning Bylaws',
    url: 'https://www.calgary.ca/planning/land-use-bylaw.html',
    roleInStudy:
      'Defines technical rules for R-CG, R-G, and H-GO residential parcels analyzed across Established vs. Greenfield strata.',
  },
  {
    id: 'calgary-repeal-2026',
    category: 'Municipal Data',
    authors: 'City of Calgary.',
    year: '2026b',
    title: 'Council decision repealing citywide R-CG base zoning effective August 4, 2026',
    publication: 'City of Calgary Council Record & Public Notice',
    url: 'https://www.calgary.ca/planning/projects/rezoning.html',
    roleInStudy:
      'Establishes the August 4, 2026 repeal milestone dividing policy-window applications from lagged post-repeal home completions.',
  },
  {
    id: 'calgary-open-data',
    category: 'Municipal Data',
    authors: 'City of Calgary Open Data Portal.',
    year: '2026c',
    title: 'SODA API Datasets: Development Permits (6933-unw5), Building Permits (c2es-76ed), 311 Service Requests (iahh-g8bj), Property Assessments (4bsw-nn7w), Community Boundaries (ab7m-f369)',
    publication: 'data.calgary.ca',
    url: 'https://data.calgary.ca/',
    roleInStudy:
      'Supplies all five open datasets aggregated inside the reproducible snapshot pipeline.',
  },
];
