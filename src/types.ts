/**
 * Types globaux pour SmartPick AI 2026 — Protocole Exclusif Totals (Over/Under) 6 Sports
 */

export type Sport = 'football' | 'hockey' | 'basketball' | 'handball' | 'rugby' | 'tennis';
export type MetricType = 'goals' | 'points' | 'games';
export type View =
  | 'analyze'
  | 'valuebets'
  | 'history'
  | 'bankroll'
  | 'settings'
  | 'coupon'
  | 'live'
  | 'explorer'
  | 'course'
  | 'logs'
  | 'assistant'
  | 'community';

export const SPORT_LABELS: Record<
  Sport,
  {
    label: string;
    shortLabel: string;
    periodLabels: string[];
    unitLabel: string;
    modelMethod: 'FCD_CONV_NEGBIN' | 'NORMAL_ANALYTICAL';
  }
> = {
  football: {
    label: 'Football',
    shortLabel: 'Foot',
    periodLabels: ['1MT', '2MT', 'TR'],
    unitLabel: 'Buts',
    modelMethod: 'FCD_CONV_NEGBIN'
  },
  hockey: {
    label: 'Hockey sur glace',
    shortLabel: 'Hockey',
    periodLabels: ['P1', 'TR'],
    unitLabel: 'Buts',
    modelMethod: 'FCD_CONV_NEGBIN'
  },
  basketball: {
    label: 'Basketball',
    shortLabel: 'Basket',
    periodLabels: ['1MT', '2MT', 'TR'],
    unitLabel: 'Points',
    modelMethod: 'NORMAL_ANALYTICAL'
  },
  handball: {
    label: 'Handball',
    shortLabel: 'Hand',
    periodLabels: ['1MT', '2MT', 'TR'],
    unitLabel: 'Buts',
    modelMethod: 'NORMAL_ANALYTICAL'
  },
  rugby: {
    label: 'Rugby',
    shortLabel: 'Rugby',
    periodLabels: ['1MT', '2MT', 'TR'],
    unitLabel: 'Points',
    modelMethod: 'NORMAL_ANALYTICAL'
  },
  tennis: {
    label: 'Tennis',
    shortLabel: 'Tennis',
    periodLabels: ['S1', 'S2', 'S12'],
    unitLabel: 'Jeux',
    modelMethod: 'NORMAL_ANALYTICAL'
  }
};

export const METRIC_LABELS: Record<MetricType, { label: string; singular: string; defaultOverUnder: number }> = {
  goals: { label: 'Buts', singular: 'But', defaultOverUnder: 2.5 },
  points: { label: 'Points', singular: 'Point', defaultOverUnder: 215.5 },
  games: { label: 'Jeux', singular: 'Jeu', defaultOverUnder: 22.5 }
};

export type RiskProfile = 'conservative' | 'balanced' | 'aggressive';
export type DistributionModelType = 'FCD-Convolution' | 'NegBin' | 'Poisson' | 'Gaussienne' | 'FrequencyStdDev';
export type TotalsPeriod = 'TR' | '1MT' | '2MT' | 'P1' | 'S1' | 'S2' | 'S12';
export type TotalsScope = 'common' | 'home' | 'away';

export interface TotalsOddsLine {
  period: TotalsPeriod;
  scope: TotalsScope;
  line: number;
  overOdd: number;
  underOdd: number;
  bookmaker: string;
  isAsian?: boolean;
  openingOverOdd?: number;
  openingUnderOdd?: number;
  sourceUrl?: string;
  unavailableNote?: string;
}

export interface UpcomingRealMatch {
  id: string;
  sport: Sport;
  homeTeam: string;
  awayTeam: string;
  competition: string;
  date: string;
  time?: string;
  totalsLine?: number;
  overOdd?: number;
  underOdd?: number;
  bookmaker?: string;
  sourceUrl?: string;
}

export interface MatchOdds {
  home?: number;
  draw?: number;
  away?: number;
  over25?: number;
  under25?: number;
  totalsLines?: TotalsOddsLine[];
  isFairOdd?: boolean;
  [key: string]: number | boolean | TotalsOddsLine[] | undefined;
}

export interface LeagueAverages {
  muDom: number;
  muExt: number;
  source?: string;
}

export interface MatchInfo {
  homeTeam: string;
  awayTeam: string;
  date: string;
  timestamp: number;
  competition: string;
  odds: MatchOdds;
  leagueAverages?: LeagueAverages;
}

export interface Prediction {
  id: string;
  matchName: string;
  sport: Sport;
  type: string;
  period?: TotalsPeriod;
  scope?: TotalsScope;
  line?: number;
  side?: 'Over' | 'Under';
  odd: number;
  confidence: number;
  reasoning: string;
  isValueBet?: boolean;
  edge?: number;
  edgeNoVig?: number;
  tier?: 1 | 2 | 3 | 0;
  doubleValidation?: boolean;
  biBases?: boolean;
  isFairOdd?: boolean;
  kellyStakePercent?: number;
  bookmaker?: string;
}

export interface ExpertOpinion {
  source: string;
  opinion: string;
  confidence: string;
}

export interface RecentMatch {
  date: string;
  opponent: string;
  score: string;
  goalsScored: number;
  goalsConceded: number;
  result: 'W' | 'D' | 'L';
  isHome: boolean;
  timestamp?: number;
  MT1?: string;
  MT2?: string;
  targetTeam?: string;
  opponentTeam?: string;
  homeTeam?: string;
  awayTeam?: string;
  targetIsHome?: boolean;
  targetGoalsHT?: number;
  opponentGoalsHT?: number;
  targetGoals2H?: number;
  opponentGoals2H?: number;
  targetGoalsFT?: number;
  opponentGoalsFT?: number;
  competition?: string;
  surface?: string;
  sourceFormat?: string;
  sourceUrl?: string;
  validationStatus?: 'VALID' | 'HT_MISSING' | 'NEEDS_VERIFICATION';
  dataStatus?: 'VALID' | 'PARTIAL' | 'NEEDS_VERIFICATION';
  events?: MatchEvent[];
  scorers?: string[];
}

export interface MatchEvent {
  minute: number;
  player: string;
  half: '1st' | '2nd' | string;
  team?: string;
}

export interface LogStep {
  time: string;
  action: string;
  details?: string;
  type: 'info' | 'error' | 'decision' | 'ai_reasoning' | 'warning';
}

export interface AnalysisLog {
  id: string;
  timestamp: number;
  matchName: string;
  steps: LogStep[];
}

export interface PeriodDescriptiveStats {
  n: number;
  moyScored: number;
  moyConceded: number;
  varScored: number;
  varConceded: number;
  stdScored: number;
  stdConceded: number;
  cvScored: number;
  cvConceded: number;
  idScored: number;
  idConceded: number;
  varTotal: number;
  stdTotal: number;
}

export interface BaseSampleStats {
  period: TotalsPeriod;
  home: PeriodDescriptiveStats;
  away: PeriodDescriptiveStats;
  lambdaHome: number;
  lambdaAway: number;
  lambdaTotal: number;
  attackWeightHome: number;
  dispersionCombined: number;
}

export interface TotalsProbabilityRow {
  id: string;
  period: TotalsPeriod;
  scope: TotalsScope;
  side: 'Over' | 'Under';
  line: number;
  selectionLabel: string;
  isAsian?: boolean;
  prob10m: number;
  prob6m: number;
  parametricProb: number;
  doubleValidation: boolean;
  biBases: boolean;
  bookmakerOdd?: number;
  pairedOppositeOdd?: number;
  bookmaker?: string;
  noVigProb?: number;
  edgeNoVig?: number;
  ev10m?: number;
  ev6m?: number;
  fairOdd: number;
  tier: 1 | 2 | 3 | 0;
  accepted: boolean;
  rejectReason?: string;
  kellyPercent?: number;
}

export interface QuantifiedQualitativeContext {
  homeXG?: number | null;
  homeXGA?: number | null;
  awayXG?: number | null;
  awayXGA?: number | null;
  xGSourceUrl?: string;
  absencesHomePctGa?: number | null;
  absencesAwayPctGa?: number | null;
  absencesHomeDetail?: string;
  absencesAwayDetail?: string;
  gkStatusHome?: string;
  gkStatusAway?: string;
  restHoursHome?: number | null;
  restHoursAway?: number | null;
  games14dHome?: number | null;
  games14dAway?: number | null;
  games30dHome?: number | null;
  games30dAway?: number | null;
  distanceKmAway?: number | null;
  rankHome?: number | null;
  rankAway?: number | null;
  ppgHome?: number | null;
  ppgAway?: number | null;
  coachChangeHome?: string;
  coachChangeAway?: string;
  surface?: string;
  weatherTemp?: string;
  weatherWind?: string;
  q2Checks: Array<{ label: string; passed: boolean; value: string; sourceUrl?: string }>;
  q2Passed: number;
  q2Total: number;
}

export interface MonteCarloTotalsResult {
  iterations: number;
  p10: number;
  medianTotal: number;
  p90: number;
  avgHome: number;
  avgAway: number;
  overThresholds: Array<{ line: number; overPct: number; underPct: number }>;
  homeIndivOver: Array<{ line: number; overPct: number }>;
  awayIndivOver: Array<{ line: number; overPct: number }>;
}

export interface ContextualMatchSignal {
  isTwoLeggedTie: boolean;
  legType?: 'FIRST_LEG' | 'SECOND_LEG' | 'SINGLE_MATCH';
  aggregateScore?: string;
  hasRecentH2H: boolean;
  isImmediateRematch?: boolean;
  recentH2HDate?: string;
  recentH2HScore?: string;
  recentH2HTotal?: number;
  psychologicalAdvantage: 'HOME' | 'AWAY' | 'NEUTRAL';
  tacticalImpactSummary: string;
  revengeIntensity: 'HIGH' | 'MEDIUM' | 'NONE';
  impactScoreModifier: {
    homeMultiplier: number;
    awayMultiplier: number;
    expectedPace: 'SLOWER' | 'FASTER' | 'STANDARD';
  };
  keyTakeaways: string[];
}

export interface AgentVerdict {
  agentName: string;
  role: 'QUANT_STATISTICIAN' | 'SCOUT_TACTICAL' | 'BOOKMAKER_RISK';
  avatar: string;
  verdict: string;
  confidence: number;
  marketPick: string;
  riskRating: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ';
  keyArgument: string;
  flags?: string[];
}

export interface MultiAgentConsensus {
  overallAgreement: number;
  consensusStatus: 'UNANIME' | 'MAJORITAIRE' | 'DIVISÉ' | 'ALERTE_PIÈGE';
  finalSharedPick: string;
  recommendedStakeMultiplier: number;
  agents: AgentVerdict[];
  synthesis: string;
}

export interface ValueBetScanItem {
  id: string;
  matchName: string;
  competition: string;
  sport: Sport;
  market: string;
  period?: TotalsPeriod;
  scope?: TotalsScope;
  line?: number;
  bookmakerOdd: number;
  fairOdd: number;
  modelProb: number;
  impliedProb: number;
  noVigProb?: number;
  expectedValue: number;
  kellyFractionStake: number;
  confidence: number;
  riskLevel: 'TIER_1' | 'TIER_2' | 'TIER_3' | 'VALUE' | 'SECURE' | 'SPECULATIVE';
  tier?: 1 | 2 | 3 | 0;
  reasoning: string;
  timestamp: number;
}

export interface FcdTeamBreakdown {
  scored1: number;
  scored2: number;
  scored3: number;
  conceded1: number;
  conceded2: number;
  conceded3: number;
  crossedA1: number;
  crossedA2: number;
  crossedA3: number;
  crossedB1: number;
  crossedB2: number;
  crossedB3: number;
}

export interface HalfPeriodPrediction {
  homeLambda: number;
  awayLambda: number;
  homeVariance?: number;
  awayVariance?: number;
  dispersionHome?: number;
  dispersionAway?: number;
  over05: number;
  over15: number;
  over25?: number;
  distributionHome?: DistributionModelType;
  distributionAway?: DistributionModelType;
  crossedCumulativeFrequencies?: {
    home: Record<number, number>;
    away: Record<number, number>;
    fcdBreakdown?: FcdTeamBreakdown;
  };
}

export interface AnalysisResult {
  id: string;
  timestamp: number;
  userId?: string;
  sport: Sport;
  metricType?: MetricType;
  match: MatchInfo;
  predictions: Prediction[];
  expertOpinions: ExpertOpinion[];
  formAnalysis: string;
  h2hAnalysis: string;
  absencesAnalysis: string;
  playerAnalysis: string;
  summary: string;
  multiAgentConsensus?: MultiAgentConsensus;
  valueBetScans?: ValueBetScanItem[];
  contextualSignals?: ContextualMatchSignal;
  totalsOdds?: TotalsOddsLine[];
  totalsEvaluation?: TotalsProbabilityRow[];
  base10Stats?: Partial<Record<TotalsPeriod, BaseSampleStats>>;
  base6VenueStats?: Partial<Record<TotalsPeriod, BaseSampleStats>>;
  quantifiedContext?: QuantifiedQualitativeContext;
  monteCarloTotals?: MonteCarloTotalsResult;
  h2hRecentCount?: number;
  h2hObsolescenceNote?: string;
  noBetReason?: string;
  probabilities?: {
    over05?: number;
    over15?: number;
    over25: number;
    over35?: number;
  };
  sources?: { name: string; url: string }[];
  recentMatches?: {
    home: RecentMatch[];
    away: RecentMatch[];
  };
  venueMatches?: {
    home: RecentMatch[];
    away: RecentMatch[];
  };
  quantitativeData?: {
    leagueAverages?: LeagueAverages;
    halfTimeStats?: { homeHT: string; awayHT: string };
    halfTimePredictions?: {
      mt1: HalfPeriodPrediction;
      mt2: HalfPeriodPrediction;
      distributionFirstHalf?: { home: DistributionModelType; away: DistributionModelType };
      distributionSecondHalf?: { home: DistributionModelType; away: DistributionModelType };
      distributionFullTime?: { home: DistributionModelType; away: DistributionModelType };
      teamProfiles: {
        home: {
          scoredMT1: number;
          concededMT1: number;
          scoredMT2: number;
          concededMT2: number;
          mostProductive: string;
          mostConceded: string;
        };
        away: {
          scoredMT1: number;
          concededMT1: number;
          scoredMT2: number;
          concededMT2: number;
          mostProductive: string;
          mostConceded: string;
        };
      };
    };
    fullTimeFCD?: FcdTeamBreakdown;
    defenseCapacity?: { homeConcededAvg: number; awayConcededAvg: number };
    homeModel: DistributionModelType;
    awayModel: DistributionModelType;
    homeLambdaAtt: number;
    homeLambdaDef: number;
    awayLambdaAtt: number;
    awayLambdaDef: number;
    homeLambdaFinal: number;
    awayLambdaFinal: number;
    homeVariance: number;
    awayVariance: number;
    homeDispersion?: number;
    awayDispersion?: number;
    homeR: number | null;
    awayR: number | null;
    h2hApplied: boolean;
    dcApplied: boolean;
    weightedScores?: {
      home: number[];
      away: number[];
      weights: number[];
    };
    qualScore: {
      home: number;
      away: number;
      verdict: string;
      impactHome?: number;
      impactAway?: number;
    };
    notes: string;
    calculationSteps?: string;
    metricFormulas?: { [key: string]: string };
    derivation?: Derivation;
    contextualAdjustment?: {
      homeFactor: number;
      awayFactor: number;
      applied: boolean;
      reasons: string[];
    };
  };
  h2hMatches?: {
    date: string;
    home: string;
    away: string;
    score: string;
    mt1?: string;
    mt2?: string;
    goalsHome: number;
    goalsAway: number;
    competition?: string;
    ageMonths?: number;
    sourceUrl?: string;
    timestamp?: number;
  }[];
  standings?: {
    home: {
      rank: number;
      points: number;
      played: number;
      ppg?: number;
      gf_total?: number;
      ga_total?: number;
      gf_home?: number;
      ga_home?: number;
      alert: string | null;
    };
    away: {
      rank: number;
      points: number;
      played: number;
      ppg?: number;
      gf_total?: number;
      ga_total?: number;
      gf_away?: number;
      ga_away?: number;
      alert: string | null;
    };
  };
  qualitative?: {
    absences: string;
    momentum: string;
    referee: string;
    keyAbsencesList?: {
      home?: Array<{ name: string; position: string; pctGa?: number; impactLevel: 'CRITICAL' | 'MODERATE' | 'MINOR'; comment: string }>;
      away?: Array<{ name: string; position: string; pctGa?: number; impactLevel: 'CRITICAL' | 'MODERATE' | 'MINOR'; comment: string }>;
      defenseVulnerability?: 'HOME_FRAGILE' | 'AWAY_FRAGILE' | 'BALANCED';
    };
    analystVerdict?: {
      mainScenario?: string;
      secureBet?: string;
      valueBet?: string;
      confidenceRating?: number;
      riskFlags?: string[];
    };
  };
  isBatch?: boolean;
  batchIds?: string[];
  comboReport?: string;
  report?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  debugPrompts?: {
    collector: string;
    analyzer: string;
    report: string;
  };
  complianceAudit?: {
    isCompliant: boolean;
    score: number;
    checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }>;
    sources: Array<{ id: string; name: string; url: string; domain: string; category: string; matchesCovered?: number }>;
    summary: string;
    timestamp: number;
  };
}

export interface CouponItem {
  prediction: Prediction;
  match: MatchInfo;
}

export interface Bet {
  id: string;
  userId?: string;
  matchId: string;
  matchName: string;
  prediction: string;
  odd: number;
  stake: number;
  status: 'pending' | 'won' | 'lost';
  score?: string;
  timestamp: number;
  sport: Sport;
  competition?: string;
  isCombined?: boolean;
  modelProb?: number;
  impliedProb?: number;
  closingOdd?: number;
  tier?: 1 | 2 | 3 | 0;
  period?: TotalsPeriod;
  line?: number;
  settledAt?: number;
}

export interface BalanceSnapshot {
  timestamp: number;
  balance: number;
}

export interface Bankroll {
  balance: number;
  initialBalance: number;
  lockedBalance: number;
  currency: string;
  savingsGoal: number;
  dailyTargetOdd: number;
  maxTicketsPerDay: number;
  maxEventsPerCoupon: number;
  minConfidence: number;
  riskProfile: RiskProfile;
  adaptiveMode: boolean;
  balanceHistory: BalanceSnapshot[];
}

export interface Derivation {
  sport: Sport | string;
  homeTeam: string;
  awayTeam: string;
  homeMatchesCount: number;
  awayMatchesCount: number;
  mu_h?: number;
  std_h?: number;
  mu_a?: number;
  std_a?: number;
  [key: string]: unknown;
}

export interface AiRequestConfig {
  tools?: Array<{ type?: string; googleSearch?: Record<string, unknown> }>;
  temperature?: number;
  thinkingConfig?: {
    thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH' | string;
    thinkingBudget?: number;
  };
  [key: string]: unknown;
}

export interface AiRequest {
  contents: string;
  config?: AiRequestConfig;
  forceRefresh?: boolean;
  usageTag?: string;
}

export interface AiResponse {
  text: string;
  response?: unknown;
}
