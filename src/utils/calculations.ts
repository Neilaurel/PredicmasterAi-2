import {
  AnalysisResult,
  BaseSampleStats,
  DistributionModelType,
  FcdTeamBreakdown,
  PeriodDescriptiveStats,
  Prediction,
  QuantifiedQualitativeContext,
  RecentMatch,
  SPORT_LABELS,
  TotalsOddsLine,
  TotalsPeriod,
  TotalsProbabilityRow,
  TotalsScope
} from '../types';
import { generateMultiAgentConsensus, scanValueBets } from './multiAgentConsensus';
import {
  DIXON_COLES_RHO_DEFAULT,
  EUROPEAN_MU_DOM_DEFAULT,
  EUROPEAN_MU_EXT_DEFAULT,
  getVariancePopulation,
  getVarianceSample,
  dixonColesTau,
  calculateSafeFairOdd,
  factorial,
  poissonPMF,
  binomialPMF,
  negativeBinomialPMF,
  calculateDispersionIndex,
  selectDistributionByDispersion,
  selectDistribution,
  getTheoreticalPMF,
  type SelectedDistributionKind
} from './probabilityDistributions';
import { detectContextualSignals } from './contextualSignals';
import { calculateValidationStats, runMonteCarloSimulation } from './monteCarlo';
import { computePairedNoVig } from './valueBetEngine';
import { evaluateContextualLambdaAdjustment } from './calibrationEngine';

export {
  DIXON_COLES_RHO_DEFAULT,
  EUROPEAN_MU_DOM_DEFAULT,
  EUROPEAN_MU_EXT_DEFAULT,
  getVariancePopulation,
  getVarianceSample,
  dixonColesTau,
  calculateSafeFairOdd,
  factorial,
  poissonPMF,
  binomialPMF,
  negativeBinomialPMF,
  calculateDispersionIndex,
  selectDistributionByDispersion,
  selectDistribution,
  getTheoreticalPMF,
  detectContextualSignals,
  calculateValidationStats,
  runMonteCarloSimulation,
  type SelectedDistributionKind
};

// Normal CDF approximation (Abramowitz & Stegun)
const normalCDF = (x: number, mean: number, stdDev: number): number => {
  const s = stdDev > 0.001 ? stdDev : 1.0;
  const z = (x - mean) / s;
  const absZ = Math.abs(z);
  const t = 1.0 / (1.0 + 0.2316419 * absZ);
  const d = 0.3989422804;
  const l = (((((1.330274429 * t - 1.821255978) * t + 1.781477937) * t - 0.356563782) * t + 0.31938153) * t);
  const prob = 1.0 - d * Math.exp((-absZ * absZ) / 2.0) * l;
  return z >= 0 ? prob : 1.0 - prob;
};

const mean = (arr: number[]): number => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

const parsePeriodTuple = (raw?: string): [number, number] | null => {
  if (!raw || raw === 'N/A' || raw === 'ND' || raw === 'NC') return null;
  const parts = String(raw).trim().split(/[-: ]+/);
  if (parts.length < 2) return null;
  const a = parseInt(parts[0], 10);
  const b = parseInt(parts[1], 10);
  if (isNaN(a) || isNaN(b) || a < 0 || b < 0) return null;
  return [a, b];
};

const parseMatchPeriods = (m: RecentMatch) => {
  const ftScored = typeof m.targetGoalsFT === 'number' ? m.targetGoalsFT : m.goalsScored ?? 0;
  const ftConceded = typeof m.opponentGoalsFT === 'number' ? m.opponentGoalsFT : m.goalsConceded ?? 0;

  let p1Scored: number | null = null;
  let p1Conceded: number | null = null;
  let p2Scored: number | null = null;
  let p2Conceded: number | null = null;

  if (typeof m.targetGoalsHT === 'number' && typeof m.opponentGoalsHT === 'number') {
    p1Scored = m.targetGoalsHT;
    p1Conceded = m.opponentGoalsHT;
  } else {
    const t = parsePeriodTuple(m.MT1);
    if (t) {
      p1Scored = t[0];
      p1Conceded = t[1];
    }
  }

  if (typeof m.targetGoals2H === 'number' && typeof m.opponentGoals2H === 'number') {
    p2Scored = m.targetGoals2H;
    p2Conceded = m.opponentGoals2H;
  } else {
    const t2 = parsePeriodTuple(m.MT2);
    if (t2) {
      p2Scored = t2[0];
      p2Conceded = t2[1];
    } else if (p1Scored !== null && p1Conceded !== null) {
      p2Scored = ftScored - p1Scored;
      p2Conceded = ftConceded - p1Conceded;
    }
  }

  if (p1Scored !== null && p1Conceded !== null && p2Scored !== null && p2Conceded !== null) {
    if (p2Scored < 0 || p2Conceded < 0 || p1Scored > ftScored || p1Conceded > ftConceded) {
      p1Scored = null;
      p1Conceded = null;
      p2Scored = null;
      p2Conceded = null;
    }
  }

  return { ftScored, ftConceded, p1Scored, p1Conceded, p2Scored, p2Conceded };
};

const buildDescriptiveStats = (scored: number[], conceded: number[]): PeriodDescriptiveStats => {
  const n = scored.length;
  const moyS = mean(scored);
  const moyC = mean(conceded);
  const varS = n > 1 ? getVarianceSample(scored) : 0;
  const varC = n > 1 ? getVarianceSample(conceded) : 0;
  const stdS = Math.sqrt(Math.max(0, varS));
  const stdC = Math.sqrt(Math.max(0, varC));
  const totals = scored.map((s, idx) => s + (conceded[idx] ?? 0));
  const varT = n > 1 ? getVarianceSample(totals) : 0;

  return {
    n,
    moyScored: Math.round(moyS * 1000) / 1000,
    moyConceded: Math.round(moyC * 1000) / 1000,
    varScored: Math.round(varS * 1000) / 1000,
    varConceded: Math.round(varC * 1000) / 1000,
    stdScored: Math.round(stdS * 1000) / 1000,
    stdConceded: Math.round(stdC * 1000) / 1000,
    cvScored: moyS > 0 ? Math.round((stdS / moyS) * 1000) / 1000 : 0,
    cvConceded: moyC > 0 ? Math.round((stdC / moyC) * 1000) / 1000 : 0,
    idScored: calculateDispersionIndex(moyS, varS),
    idConceded: calculateDispersionIndex(moyC, varC),
    varTotal: Math.round(varT * 1000) / 1000,
    stdTotal: Math.round(Math.sqrt(Math.max(0, varT)) * 1000) / 1000
  };
};

// Crossed 0.5 / 0.5 FCD PMF for integer low-scoring sports (Football & Hockey)
const buildCrossedFcdPmf = (scoredArr: number[], oppConcededArr: number[], maxK = 12): number[] => {
  if (scoredArr.length === 0 && oppConcededArr.length === 0) {
    return Array.from({ length: maxK + 1 }, (_, k) => (k === 0 ? 1 : 0));
  }
  const sArr = scoredArr.length > 0 ? scoredArr : oppConcededArr;
  const cArr = oppConcededArr.length > 0 ? oppConcededArr : scoredArr;

  const fcdGe = (k: number) => {
    const fS = sArr.filter((v) => v >= k).length / sArr.length;
    const fC = cArr.filter((v) => v >= k).length / cArr.length;
    return 0.5 * fS + 0.5 * fC;
  };

  const pmf: number[] = [];
  for (let k = 0; k <= maxK; k++) {
    const pK = k === maxK ? fcdGe(k) : Math.max(0, fcdGe(k) - fcdGe(k + 1));
    pmf.push(pK);
  }
  const sum = pmf.reduce((a, b) => a + b, 0);
  return sum > 0 ? pmf.map((v) => v / sum) : pmf;
};

const convolvePmfs = (pmfA: number[], pmfB: number[]): number[] => {
  const out = new Array(pmfA.length + pmfB.length - 1).fill(0);
  for (let i = 0; i < pmfA.length; i++) {
    for (let j = 0; j < pmfB.length; j++) {
      out[i + j] += pmfA[i] * pmfB[j];
    }
  }
  const sum = out.reduce((a, b) => a + b, 0);
  return sum > 0 ? out.map((v) => v / sum) : out;
};

const discreteOverUnderProb = (
  pmf: number[],
  line: number,
  side: 'Over' | 'Under'
): { winProb: number; pushProb: number; conditionalProb: number } => {
  const isIntegerLine = Math.abs(line - Math.round(line)) < 0.01;
  let winProb = 0;
  let pushProb = 0;

  for (let k = 0; k < pmf.length; k++) {
    if (isIntegerLine && k === Math.round(line)) {
      pushProb += pmf[k];
    } else if (side === 'Over' ? k > line : k < line) {
      winProb += pmf[k];
    }
  }
  const nonPush = Math.max(0.0001, 1 - pushProb);
  return {
    winProb,
    pushProb,
    conditionalProb: isIntegerLine ? winProb / nonPush : winProb
  };
};

const buildParametricPmf = (lambda: number, dispersion: number, maxK = 12): number[] => {
  const dist: SelectedDistributionKind = dispersion > 1.15 ? 'negative_binomial' : 'poisson';
  const variance = lambda * Math.max(0.5, dispersion);
  const pmf = Array.from({ length: maxK + 1 }, (_, k) => getTheoreticalPMF(k, lambda, variance, dist, maxK));
  const sum = pmf.reduce((a, b) => a + b, 0);
  return sum > 0 ? pmf.map((v) => v / sum) : pmf;
};

const computeFcdBreakdown = (bmA: number[], beB: number[], bmB: number[], beA: number[]): FcdTeamBreakdown => {
  const rate = (arr: number[], k: number) =>
    arr.length > 0 ? Math.round((arr.filter((v) => v >= k).length / arr.length) * 1000) / 10 : 0;
  const sA1 = rate(bmA, 1), sA2 = rate(bmA, 2), sA3 = rate(bmA, 3);
  const cB1 = rate(beB, 1), cB2 = rate(beB, 2), cB3 = rate(beB, 3);
  const sB1 = rate(bmB, 1), sB2 = rate(bmB, 2), sB3 = rate(bmB, 3);
  const cA1 = rate(beA, 1), cA2 = rate(beA, 2), cA3 = rate(beA, 3);
  return {
    scored1: sA1,
    scored2: sA2,
    scored3: sA3,
    conceded1: cB1,
    conceded2: cB2,
    conceded3: cB3,
    crossedA1: Math.round(((sA1 + cB1) / 2) * 10) / 10,
    crossedA2: Math.round(((sA2 + cB2) / 2) * 10) / 10,
    crossedA3: Math.round(((sA3 + cB3) / 2) * 10) / 10,
    crossedB1: Math.round(((sB1 + cA1) / 2) * 10) / 10,
    crossedB2: Math.round(((sB2 + cA2) / 2) * 10) / 10,
    crossedB3: Math.round(((sB3 + cA3) / 2) * 10) / 10
  };
};

const computeQ2Grid = (
  result: AnalysisResult,
  base10: Partial<Record<TotalsPeriod, BaseSampleStats>>,
  base6: Partial<Record<TotalsPeriod, BaseSampleStats>>
): QuantifiedQualitativeContext => {
  const ctx: QuantifiedQualitativeContext = {
    ...(result.quantifiedContext || { q2Checks: [], q2Passed: 0, q2Total: 0 }),
    q2Checks: [],
    q2Passed: 0,
    q2Total: 0
  };

  const tr10 = base10.TR || base10.S12;
  const tr6 = base6.TR || base6.S12;
  const lambda10 = tr10?.lambdaTotal ?? 0;
  const lambda6 = tr6?.lambdaTotal ?? lambda10;

  const hasXG =
    typeof ctx.homeXG === 'number' &&
    typeof ctx.awayXG === 'number' &&
    typeof ctx.homeXGA === 'number' &&
    typeof ctx.awayXGA === 'number';
  const xgTotal = hasXG
    ? 0.5 * (ctx.homeXG! + ctx.awayXGA!) + 0.5 * (ctx.awayXG! + ctx.homeXGA!)
    : null;

  const restKnown = typeof ctx.restHoursHome === 'number' && typeof ctx.restHoursAway === 'number';
  const absKnown = typeof ctx.absencesHomePctGa === 'number' || typeof ctx.absencesAwayPctGa === 'number';
  const h2hRecent = (result.h2hMatches || []).filter((m) => (m.ageMonths ?? 12) <= 36);

  const checks: Array<{ label: string; passed: boolean; value: string; sourceUrl?: string }> = [
    {
      label: 'Convergence Bi-Bases (10m vs 6m Lieu)',
      passed: lambda10 > 0 && Math.abs(lambda10 - lambda6) <= Math.max(0.45, lambda10 * 0.12),
      value: `λ10=${lambda10.toFixed(2)} | λ6=${lambda6.toFixed(2)}`
    },
    {
      label: 'Validation xG / xGA sous-jacent',
      passed: xgTotal !== null ? Math.abs(xgTotal - lambda10) <= 0.6 : false,
      value: xgTotal !== null ? `xG Total=${xgTotal.toFixed(2)} (Δ ${(lambda10 - xgTotal).toFixed(2)})` : 'NC',
      sourceUrl: ctx.xGSourceUrl
    },
    {
      label: 'Absences quantifiées (% G+A & Gardien)',
      passed: absKnown
        ? Math.max(ctx.absencesHomePctGa ?? 0, ctx.absencesAwayPctGa ?? 0) < 35
        : false,
      value: absKnown
        ? `Dom ${ctx.absencesHomePctGa ?? 0}% | Ext ${ctx.absencesAwayPctGa ?? 0}% | GK: ${ctx.gkStatusHome || 'NC'}/${ctx.gkStatusAway || 'NC'}`
        : 'NC'
    },
    {
      label: 'Calendrier & Fatigue (Heures repos)',
      passed: restKnown ? Math.min(ctx.restHoursHome!, ctx.restHoursAway!) >= 60 : false,
      value: restKnown
        ? `Dom ${ctx.restHoursHome}h vs Ext ${ctx.restHoursAway}h (${ctx.distanceKmAway ?? 'NC'} km)`
        : 'NC'
    },
    {
      label: 'Historique H2H (< 36 mois)',
      passed: h2hRecent.length >= 2,
      value:
        h2hRecent.length >= 2
          ? `${h2hRecent.length} H2H récents (moy. ${mean(h2hRecent.map((m) => m.goalsHome + m.goalsAway)).toFixed(2)})`
          : 'H2H insuffisant / Obsolète'
    }
  ];

  ctx.q2Checks = checks;
  ctx.q2Total = checks.length;
  ctx.q2Passed = checks.filter((c) => c.passed).length;
  return ctx;
};

export const recalculateAnalysis = (currentResult: AnalysisResult): AnalysisResult => {
  const sport = currentResult.sport || 'football';
  const sportMeta = SPORT_LABELS[sport] || SPORT_LABELS.football;
  const isFcdSport = sportMeta.modelMethod === 'FCD_CONV_NEGBIN';
  const homeTeamName = currentResult.match?.homeTeam || 'Équipe Domicile';
  const awayTeamName = currentResult.match?.awayTeam || 'Équipe Extérieur';

  const sanitizeWindow = (list: RecentMatch[], maxLen: number): RecentMatch[] =>
    (list || []).slice(0, maxLen).map((m) => {
      const p = parseMatchPeriods(m);
      const hasHT = p.p1Scored !== null && p.p1Conceded !== null;
      return {
        ...m,
        goalsScored: p.ftScored,
        goalsConceded: p.ftConceded,
        targetGoalsFT: p.ftScored,
        opponentGoalsFT: p.ftConceded,
        targetGoalsHT: hasHT ? p.p1Scored! : undefined,
        opponentGoalsHT: hasHT ? p.p1Conceded! : undefined,
        targetGoals2H: hasHT && p.p2Scored !== null ? p.p2Scored : undefined,
        opponentGoals2H: hasHT && p.p2Conceded !== null ? p.p2Conceded : undefined,
        MT1: hasHT ? `${p.p1Scored}-${p.p1Conceded}` : 'N/A',
        MT2: hasHT && p.p2Scored !== null && p.p2Conceded !== null ? `${p.p2Scored}-${p.p2Conceded}` : 'N/A',
        validationStatus: hasHT ? ('VALID' as const) : ('HT_MISSING' as const),
        dataStatus: hasHT ? ('VALID' as const) : ('PARTIAL' as const)
      };
    });

  const home10 = sanitizeWindow(currentResult.recentMatches?.home || [], 10);
  const away10 = sanitizeWindow(currentResult.recentMatches?.away || [], 10);

  // Base 6m Venue: use dedicated venueMatches if provided, else extract from Base 10m
  const rawVenueH = currentResult.venueMatches?.home?.length
    ? currentResult.venueMatches.home
    : home10.filter((m) => m.isHome);
  const rawVenueA = currentResult.venueMatches?.away?.length
    ? currentResult.venueMatches.away
    : away10.filter((m) => !m.isHome);

  const home6Venue = sanitizeWindow(rawVenueH.length > 0 ? rawVenueH : home10, 6);
  const away6Venue = sanitizeWindow(rawVenueA.length > 0 ? rawVenueA : away10, 6);

  const extractSeries = (matches: RecentMatch[]) => {
    const parsed = matches.map(parseMatchPeriods);
    const ftS = parsed.map((p) => p.ftScored);
    const ftC = parsed.map((p) => p.ftConceded);
    const p1S: number[] = [];
    const p1C: number[] = [];
    const p2S: number[] = [];
    const p2C: number[] = [];
    parsed.forEach((p) => {
      if (p.p1Scored !== null && p.p1Conceded !== null && p.p2Scored !== null && p.p2Conceded !== null) {
        p1S.push(p.p1Scored);
        p1C.push(p.p1Conceded);
        p2S.push(p.p2Scored);
        p2C.push(p.p2Conceded);
      }
    });
    return { ftS, ftC, p1S, p1C, p2S, p2C };
  };

  const s10H = extractSeries(home10);
  const s10A = extractSeries(away10);
  const s6H = extractSeries(home6Venue);
  const s6A = extractSeries(away6Venue);

  const buildPeriodStat = (
    period: TotalsPeriod,
    hS: number[],
    hC: number[],
    aS: number[],
    aC: number[]
  ): BaseSampleStats => {
    const homeDesc = buildDescriptiveStats(hS, hC);
    const awayDesc = buildDescriptiveStats(aS, aC);
    // Strict 0.5 Attack / 0.5 Defense crossed expectation (zero arbitrary weights)
    const lambdaHome = 0.5 * homeDesc.moyScored + 0.5 * awayDesc.moyConceded;
    const lambdaAway = 0.5 * awayDesc.moyScored + 0.5 * homeDesc.moyConceded;
    const lambdaTotal = lambdaHome + lambdaAway;
    const attackWeightHome = lambdaTotal > 0 ? lambdaHome / lambdaTotal : 0.5;
    const dispDom = 0.5 * homeDesc.idScored + 0.5 * awayDesc.idConceded;
    const dispExt = 0.5 * awayDesc.idScored + 0.5 * homeDesc.idConceded;
    return {
      period,
      home: homeDesc,
      away: awayDesc,
      lambdaHome: Math.round(lambdaHome * 1000) / 1000,
      lambdaAway: Math.round(lambdaAway * 1000) / 1000,
      lambdaTotal: Math.round(lambdaTotal * 1000) / 1000,
      attackWeightHome: Math.round(attackWeightHome * 1000) / 1000,
      dispersionCombined: Math.round(((dispDom + dispExt) / 2) * 1000) / 1000
    };
  };

  const p1Key: TotalsPeriod = sport === 'hockey' ? 'P1' : sport === 'tennis' ? 'S1' : '1MT';
  const p2Key: TotalsPeriod = sport === 'tennis' ? 'S2' : '2MT';
  const trKey: TotalsPeriod = sport === 'tennis' ? 'S12' : 'TR';

  const base10Stats: Partial<Record<TotalsPeriod, BaseSampleStats>> = {
    [trKey]: buildPeriodStat(trKey, s10H.ftS, s10H.ftC, s10A.ftS, s10A.ftC)
  };
  if (s10H.p1S.length > 0 && s10A.p1S.length > 0) {
    base10Stats[p1Key] = buildPeriodStat(p1Key, s10H.p1S, s10H.p1C, s10A.p1S, s10A.p1C);
  }
  if (sport !== 'hockey' && s10H.p2S.length > 0 && s10A.p2S.length > 0) {
    base10Stats[p2Key] = buildPeriodStat(p2Key, s10H.p2S, s10H.p2C, s10A.p2S, s10A.p2C);
  }

  const base6VenueStats: Partial<Record<TotalsPeriod, BaseSampleStats>> = {
    [trKey]: buildPeriodStat(trKey, s6H.ftS, s6H.ftC, s6A.ftS, s6A.ftC)
  };
  if (s6H.p1S.length > 0 && s6A.p1S.length > 0) {
    base6VenueStats[p1Key] = buildPeriodStat(p1Key, s6H.p1S, s6H.p1C, s6A.p1S, s6A.p1C);
  }
  if (sport !== 'hockey' && s6H.p2S.length > 0 && s6A.p2S.length > 0) {
    base6VenueStats[p2Key] = buildPeriodStat(p2Key, s6H.p2S, s6H.p2C, s6A.p2S, s6A.p2C);
  }

  const q2 = computeQ2Grid(currentResult, base10Stats, base6VenueStats);
  const q2Ratio = q2.q2Total > 0 ? q2.q2Passed / q2.q2Total : 0.5;

  const trPre10 = base10Stats[trKey];
  const contextualAdj = evaluateContextualLambdaAdjustment(
    q2,
    trPre10?.lambdaHome,
    trPre10?.lambdaAway
  );
  if (contextualAdj.applied) {
    for (const pKey of [trKey, p1Key, p2Key]) {
      for (const mapTarget of [base10Stats, base6VenueStats]) {
        const st = mapTarget[pKey];
        if (!st) continue;
        st.lambdaHome = Math.round(st.lambdaHome * contextualAdj.homeFactor * 1000) / 1000;
        st.lambdaAway = Math.round(st.lambdaAway * contextualAdj.awayFactor * 1000) / 1000;
        st.lambdaTotal = Math.round((st.lambdaHome + st.lambdaAway) * 1000) / 1000;
        st.attackWeightHome = st.lambdaTotal > 0 ? Math.round((st.lambdaHome / st.lambdaTotal) * 1000) / 1000 : 0.5;
      }
    }
  }

  // Gather TotalsOddsLine (from totalsOdds OR legacy over25/under25 if supplied)
  const rawOddsLines: TotalsOddsLine[] = [
    ...(currentResult.totalsOdds || []),
    ...(currentResult.match?.odds?.totalsLines || [])
  ];
  if (
    rawOddsLines.length === 0 &&
    typeof currentResult.match?.odds?.over25 === 'number' &&
    typeof currentResult.match?.odds?.under25 === 'number' &&
    currentResult.match.odds.over25 > 1.01 &&
    currentResult.match.odds.under25 > 1.01
  ) {
    rawOddsLines.push({
      period: trKey,
      scope: 'common',
      line: sport === 'hockey' ? 5.5 : 2.5,
      overOdd: currentResult.match.odds.over25,
      underOdd: currentResult.match.odds.under25,
      bookmaker: 'Marché'
    });
  }

  const hasPairedMarketOdds = rawOddsLines.some((o) => o.overOdd > 1.01 && o.underOdd > 1.01);

  // Build default benchmark lines if a period lacks market quotes (for pure model probability display)
  const benchmarkTargets: Array<{ period: TotalsPeriod; scope: TotalsScope; line: number }> = [];
  const trMu = base10Stats[trKey]?.lambdaTotal || 2.5;

  if (sport === 'football') {
    benchmarkTargets.push(
      { period: 'TR', scope: 'common', line: 1.5 },
      { period: 'TR', scope: 'common', line: 2.5 },
      { period: 'TR', scope: 'common', line: 3.5 },
      { period: 'TR', scope: 'home', line: 1.5 },
      { period: 'TR', scope: 'away', line: 1.5 }
    );
    if (base10Stats['1MT']) {
      benchmarkTargets.push(
        { period: '1MT', scope: 'common', line: 0.5 },
        { period: '1MT', scope: 'common', line: 1.5 }
      );
    }
    if (base10Stats['2MT']) {
      benchmarkTargets.push(
        { period: '2MT', scope: 'common', line: 0.5 },
        { period: '2MT', scope: 'common', line: 1.5 }
      );
    }
  } else if (sport === 'hockey') {
    benchmarkTargets.push(
      { period: 'TR', scope: 'common', line: 4.5 },
      { period: 'TR', scope: 'common', line: 5.5 },
      { period: 'TR', scope: 'common', line: 6.5 },
      { period: 'TR', scope: 'home', line: 2.5 },
      { period: 'TR', scope: 'away', line: 2.5 }
    );
    if (base10Stats['P1']) {
      benchmarkTargets.push({ period: 'P1', scope: 'common', line: 1.5 });
    }
  } else {
    const step = sport === 'basketball' ? 6 : sport === 'tennis' ? 2 : 3;
    const mid = Math.round(trMu) - 0.5;
    benchmarkTargets.push(
      { period: trKey, scope: 'common', line: Math.max(1.5, mid - step) },
      { period: trKey, scope: 'common', line: Math.max(1.5, mid) },
      { period: trKey, scope: 'common', line: Math.max(1.5, mid + step) },
      { period: trKey, scope: 'home', line: Math.max(0.5, Math.round(base10Stats[trKey]!.lambdaHome) - 0.5) },
      { period: trKey, scope: 'away', line: Math.max(0.5, Math.round(base10Stats[trKey]!.lambdaAway) - 0.5) }
    );
  }

  const targetLinesMap = new Map<string, { period: TotalsPeriod; scope: TotalsScope; line: number; odds?: TotalsOddsLine }>();
  for (const bm of benchmarkTargets) {
    const key = `${bm.period}__${bm.scope}__${bm.line}`;
    targetLinesMap.set(key, { period: bm.period, scope: bm.scope, line: bm.line });
  }
  for (const o of rawOddsLines) {
    const p = (o.period || trKey) as TotalsPeriod;
    const sc = (o.scope || 'common') as TotalsScope;
    const key = `${p}__${sc}__${o.line}`;
    targetLinesMap.set(key, { period: p, scope: sc, line: o.line, odds: o });
  }

  const getSeriesForPeriod = (src: typeof s10H, period: TotalsPeriod): { s: number[]; c: number[] } => {
    if (period === '1MT' || period === 'P1' || period === 'S1') return { s: src.p1S, c: src.p1C };
    if (period === '2MT' || period === 'S2') return { s: src.p2S, c: src.p2C };
    return { s: src.ftS, c: src.ftC };
  };

  const evaluateSide = (
    period: TotalsPeriod,
    scope: TotalsScope,
    line: number,
    side: 'Over' | 'Under',
    odds?: TotalsOddsLine
  ): TotalsProbabilityRow | null => {
    const st10 = base10Stats[period];
    const st6 = base6VenueStats[period] || st10;
    if (!st10 || !st6) return null;

    let prob10m = 0.5;
    let prob6m = 0.5;
    let parametricProb = 0.5;
    let pushProb10 = 0;

    if (isFcdSport) {
      const p10H = getSeriesForPeriod(s10H, period);
      const p10A = getSeriesForPeriod(s10A, period);
      const p6H = getSeriesForPeriod(s6H, period);
      const p6A = getSeriesForPeriod(s6A, period);

      const pmf10H = buildCrossedFcdPmf(p10H.s, p10A.c);
      const pmf10A = buildCrossedFcdPmf(p10A.s, p10H.c);
      const pmf6H = buildCrossedFcdPmf(p6H.s, p6A.c);
      const pmf6A = buildCrossedFcdPmf(p6A.s, p6H.c);

      const targetPmf10 =
        scope === 'home' ? pmf10H : scope === 'away' ? pmf10A : convolvePmfs(pmf10H, pmf10A);
      const targetPmf6 =
        scope === 'home' ? pmf6H : scope === 'away' ? pmf6A : convolvePmfs(pmf6H, pmf6A);

      const d10 = discreteOverUnderProb(targetPmf10, line, side);
      const d6 = discreteOverUnderProb(targetPmf6, line, side);
      prob10m = d10.conditionalProb;
      prob6m = d6.conditionalProb;
      pushProb10 = d10.pushProb;

      const paramLambda =
        scope === 'home' ? st10.lambdaHome : scope === 'away' ? st10.lambdaAway : st10.lambdaTotal;
      const paramDisp =
        scope === 'home'
          ? (st10.home.idScored + st10.away.idConceded) / 2
          : scope === 'away'
          ? (st10.away.idScored + st10.home.idConceded) / 2
          : st10.dispersionCombined;
      const paramPmf = buildParametricPmf(paramLambda, paramDisp);
      parametricProb = discreteOverUnderProb(paramPmf, line, side).conditionalProb;

      if (contextualAdj.applied) {
        const shiftBlend = 0.25;
        prob10m = Math.max(0.01, Math.min(0.99, prob10m * (1 - shiftBlend) + parametricProb * shiftBlend));
        const st6Lambda =
          scope === 'home' ? st6.lambdaHome : scope === 'away' ? st6.lambdaAway : st6.lambdaTotal;
        const st6Disp =
          scope === 'home'
            ? (st6.home.idScored + st6.away.idConceded) / 2
            : scope === 'away'
            ? (st6.away.idScored + st6.home.idConceded) / 2
            : st6.dispersionCombined;
        const param6Prob = discreteOverUnderProb(buildParametricPmf(st6Lambda, st6Disp), line, side).conditionalProb;
        prob6m = Math.max(0.01, Math.min(0.99, prob6m * (1 - shiftBlend) + param6Prob * shiftBlend));
      }
    } else {
      // Basketball, Handball, Rugby, Tennis -> Analytical Normal CDF
      const mu10 = scope === 'home' ? st10.lambdaHome : scope === 'away' ? st10.lambdaAway : st10.lambdaTotal;
      const mu6 = scope === 'home' ? st6.lambdaHome : scope === 'away' ? st6.lambdaAway : st6.lambdaTotal;

      const sig10 =
        scope === 'home'
          ? Math.sqrt(Math.max(0.25, (st10.home.varScored + st10.away.varConceded) / 2))
          : scope === 'away'
          ? Math.sqrt(Math.max(0.25, (st10.away.varScored + st10.home.varConceded) / 2))
          : Math.sqrt(Math.max(0.5, (st10.home.varTotal + st10.away.varTotal) / 2));

      const sig6 =
        scope === 'home'
          ? Math.sqrt(Math.max(0.25, (st6.home.varScored + st6.away.varConceded) / 2))
          : scope === 'away'
          ? Math.sqrt(Math.max(0.25, (st6.away.varScored + st6.home.varConceded) / 2))
          : Math.sqrt(Math.max(0.5, (st6.home.varTotal + st6.away.varTotal) / 2));

      prob10m = side === 'Over' ? 1 - normalCDF(line, mu10, sig10) : normalCDF(line, mu10, sig10);
      prob6m = side === 'Over' ? 1 - normalCDF(line, mu6, sig6) : normalCDF(line, mu6, sig6);
      parametricProb = side === 'Over' ? 1 - normalCDF(line + 0.25, mu10, sig10 * 1.04) : normalCDF(line - 0.25, mu10, sig10 * 1.04);
    }

    const doubleValidation = Math.abs(prob10m - parametricProb) <= 0.085 && (prob10m - 0.5) * (parametricProb - 0.5) >= -0.002;
    const fairOdd = calculateSafeFairOdd(prob10m);
    const scopeLabel = scope === 'common' ? 'Total Match' : scope === 'home' ? `Total ${homeTeamName}` : `Total ${awayTeamName}`;
    const selectionLabel = `${scopeLabel} (${period}) : ${side === 'Over' ? 'Plus de' : 'Moins de'} ${line}`;

    const bookOdd = odds ? (side === 'Over' ? odds.overOdd : odds.underOdd) : undefined;
    const oppOdd = odds ? (side === 'Over' ? odds.underOdd : odds.overOdd) : undefined;

    let noVigProb: number | undefined;
    let edgeNoVig: number | undefined;
    let ev10m: number | undefined;
    let ev6m: number | undefined;
    let biBases = prob10m >= 0.5 && prob6m >= 0.5;
    let tier: 1 | 2 | 3 | 0 = 0;
    let accepted = false;
    let rejectReason: string | undefined;
    let kellyPercent: number | undefined;

    if (bookOdd && oppOdd && bookOdd > 1.01 && oppOdd > 1.01) {
      const nv = computePairedNoVig(odds!.overOdd, odds!.underOdd);
      noVigProb = nv ? (side === 'Over' ? nv.noVigOver : nv.noVigUnder) : 1 / bookOdd;
      edgeNoVig = prob10m - noVigProb;
      ev10m = pushProb10 > 0 ? prob10m * (1 - pushProb10) * bookOdd + pushProb10 - 1 : prob10m * bookOdd - 1;
      ev6m = prob6m * bookOdd - 1;
      biBases = ev10m > 0 && ev6m > 0;

      const isZeroGoalArtefact = period === '1MT' && side === 'Under' && line === 0.5 && (prob10m < 0.58 || prob6m < 0.58);

      if (bookOdd < 1.25) {
        rejectReason = 'Cote < 1.25';
      } else if (isZeroGoalArtefact) {
        rejectReason = 'Artefact 0-but 1MT écarté';
      } else if (edgeNoVig <= 0 || ev10m <= 0) {
        rejectReason = 'Edge No-Vig <= 0%';
      } else {
        accepted = true;
        if (edgeNoVig >= 0.04 && doubleValidation && biBases && q2Ratio >= 0.6) {
          tier = 1;
        } else if (edgeNoVig >= 0.02 && biBases) {
          tier = 2;
        } else {
          tier = 3;
        }
        const rawKelly = ((prob10m * bookOdd - 1) / (bookOdd - 1)) * 0.25 * 100;
        kellyPercent = Math.min(3.0, Math.max(0, Math.round(rawKelly * 10) / 10));
      }
    } else {
      rejectReason = 'Cotes appariées indisponibles';
    }

    return {
      id: `tot-${period}-${scope}-${side}-${line}`,
      period,
      scope,
      side,
      line,
      selectionLabel,
      isAsian: Math.abs(line - Math.round(line)) < 0.01,
      prob10m: Math.round(prob10m * 1000) / 1000,
      prob6m: Math.round(prob6m * 1000) / 1000,
      parametricProb: Math.round(parametricProb * 1000) / 1000,
      doubleValidation,
      biBases,
      bookmakerOdd: bookOdd,
      pairedOppositeOdd: oppOdd,
      bookmaker: odds?.bookmaker,
      noVigProb: noVigProb !== undefined ? Math.round(noVigProb * 1000) / 1000 : undefined,
      edgeNoVig: edgeNoVig !== undefined ? Math.round(edgeNoVig * 1000) / 1000 : undefined,
      ev10m: ev10m !== undefined ? Math.round(ev10m * 1000) / 1000 : undefined,
      ev6m: ev6m !== undefined ? Math.round(ev6m * 1000) / 1000 : undefined,
      fairOdd,
      tier,
      accepted,
      rejectReason,
      kellyPercent
    };
  };

  const allEvaluations: TotalsProbabilityRow[] = [];
  for (const target of targetLinesMap.values()) {
    const overRow = evaluateSide(target.period, target.scope, target.line, 'Over', target.odds);
    const underRow = evaluateSide(target.period, target.scope, target.line, 'Under', target.odds);
    if (overRow) allEvaluations.push(overRow);
    if (underRow) allEvaluations.push(underRow);
  }

  // Sort accepted predictions by descending probability (highest certainty first), removing correlated duplicates per period+scope
  const acceptedSorted = allEvaluations
    .filter((r) => r.accepted)
    .sort((a, b) => b.prob10m - a.prob10m);

  const seenPeriodScope = new Set<string>();
  const predictions: Prediction[] = [];
  for (const r of acceptedSorted) {
    const key = `${r.period}__${r.scope}`;
    if (seenPeriodScope.has(key)) continue;
    seenPeriodScope.add(key);
    predictions.push({
      id: r.id,
      matchName: `${homeTeamName} vs ${awayTeamName}`,
      sport,
      type: r.selectionLabel,
      period: r.period,
      scope: r.scope,
      line: r.line,
      side: r.side,
      odd: r.bookmakerOdd!,
      confidence: Math.round(r.prob10m * 100),
      reasoning: `Base 10m ${(r.prob10m * 100).toFixed(1)}% vs Base 6m ${(r.prob6m * 100).toFixed(1)}% — Edge No-Vig +${((r.edgeNoVig || 0) * 100).toFixed(1)}% (Tier ${r.tier}, ${r.bookmaker || 'Book'}).`,
      isValueBet: true,
      edge: Math.round(((r.ev10m || 0) * 100) * 10) / 10,
      edgeNoVig: Math.round(((r.edgeNoVig || 0) * 100) * 10) / 10,
      tier: r.tier,
      doubleValidation: r.doubleValidation,
      biBases: r.biBases,
      kellyStakePercent: r.kellyPercent,
      bookmaker: r.bookmaker
    });
  }

  const noBetReason =
    predictions.length === 0
      ? hasPairedMarketOdds
        ? 'NO BET : Aucun palier Over/Under ne respecte simultanément Cote >= 1.25, Bi-Bases 10m/6m et Edge No-Vig > 0%.'
        : 'NO BET : Cotes appariées Over/Under indisponibles sur ce match — probabilités pures calculées sans simulation.'
      : undefined;

  const tr10Stats = base10Stats[trKey]!;
  const p1Stats = base10Stats[p1Key];
  const p2Stats = base10Stats[p2Key];

  const monteCarloTotals = runMonteCarloSimulation(
    tr10Stats.lambdaHome,
    tr10Stats.lambdaAway,
    sport,
    10000,
    Math.sqrt(Math.max(0.25, (tr10Stats.home.varScored + tr10Stats.away.varConceded) / 2)),
    Math.sqrt(Math.max(0.25, (tr10Stats.away.varScored + tr10Stats.home.varConceded) / 2))
  );

  // Probabilities summary strictly focused on Over lines
  const findOverProb = (period: TotalsPeriod, line: number) =>
    allEvaluations.find((r) => r.period === period && r.scope === 'common' && r.line === line && r.side === 'Over')?.prob10m ?? 0;

  const over05 = findOverProb(trKey, 0.5);
  const over15 = findOverProb(trKey, 1.5);
  const over25 = findOverProb(trKey, sport === 'hockey' ? 5.5 : 2.5);
  const over35 = findOverProb(trKey, sport === 'hockey' ? 6.5 : 3.5);

  const h2hRecent = (currentResult.h2hMatches || []).filter((m) => (m.ageMonths ?? 12) <= 36);
  const h2hObsolescenceNote =
    h2hRecent.length < 2 ? 'H2H insuffisant / Obsolète (< 2 matchs < 36 mois)' : undefined;

  const fcdTR = computeFcdBreakdown(s10H.ftS, s10A.ftC, s10A.ftS, s10H.ftC);
  const fcdMT1 = computeFcdBreakdown(s10H.p1S, s10A.p1C, s10A.p1S, s10H.p1C);
  const fcdMT2 = computeFcdBreakdown(s10H.p2S, s10A.p2C, s10A.p2S, s10H.p2C);

  const steps = `MOTEUR TOTALS-ONLY (${sportMeta.label.toUpperCase()} — ÉQUIPONDÉRATION 0.5 / 0.5)
• Base 10m : λ_Dom=${tr10Stats.lambdaHome.toFixed(2)} | λ_Ext=${tr10Stats.lambdaAway.toFixed(2)} | λ_Total=${tr10Stats.lambdaTotal.toFixed(2)}${contextualAdj.applied ? ` (Ajust. borné ×${contextualAdj.homeFactor}/×${contextualAdj.awayFactor})` : ''}
• Base 6m Lieu : λ_Total=${(base6VenueStats[trKey]?.lambdaTotal ?? tr10Stats.lambdaTotal).toFixed(2)}
• Grille Q² : ${q2.q2Passed}/${q2.q2Total} critères chiffrés validés
• Sélections qualifiées : ${predictions.length > 0 ? predictions.map((p) => `${p.type} @${p.odd}`).join(' | ') : noBetReason}`;

  const contextualSignals = detectContextualSignals(
    homeTeamName,
    awayTeamName,
    home10,
    away10,
    currentResult.match?.competition || '',
    h2hRecent
  );

  const resultObj: AnalysisResult = {
    ...currentResult,
    match: {
      ...currentResult.match,
      odds: {
        ...(currentResult.match?.odds || {}),
        totalsLines: rawOddsLines,
        isFairOdd: !hasPairedMarketOdds
      }
    },
    totalsOdds: rawOddsLines,
    totalsEvaluation: allEvaluations,
    base10Stats,
    base6VenueStats,
    quantifiedContext: q2,
    monteCarloTotals,
    h2hRecentCount: h2hRecent.length,
    h2hObsolescenceNote,
    noBetReason,
    predictions,
    contextualSignals,
    recentMatches: { home: home10, away: away10 },
    venueMatches: { home: home6Venue, away: away6Venue },
    probabilities: { over05, over15, over25, over35 },
    quantitativeData: {
      ...(currentResult.quantitativeData || ({} as any)),
      fullTimeFCD: fcdTR,
      homeModel: isFcdSport ? (tr10Stats.dispersionCombined > 1.15 ? 'NegBin' : 'FCD-Convolution') : 'Gaussienne',
      awayModel: isFcdSport ? (tr10Stats.dispersionCombined > 1.15 ? 'NegBin' : 'FCD-Convolution') : 'Gaussienne',
      homeLambdaAtt: tr10Stats.home.moyScored,
      homeLambdaDef: tr10Stats.home.moyConceded,
      awayLambdaAtt: tr10Stats.away.moyScored,
      awayLambdaDef: tr10Stats.away.moyConceded,
      homeLambdaFinal: tr10Stats.lambdaHome,
      awayLambdaFinal: tr10Stats.lambdaAway,
      homeVariance: tr10Stats.home.varScored,
      awayVariance: tr10Stats.away.varScored,
      homeDispersion: tr10Stats.home.idScored,
      awayDispersion: tr10Stats.away.idScored,
      homeR: tr10Stats.dispersionCombined > 1.15 ? tr10Stats.lambdaHome / (tr10Stats.dispersionCombined - 1) : null,
      awayR: tr10Stats.dispersionCombined > 1.15 ? tr10Stats.lambdaAway / (tr10Stats.dispersionCombined - 1) : null,
      h2hApplied: h2hRecent.length >= 2,
      dcApplied: false,
      qualScore: {
        home: q2.q2Passed,
        away: q2.q2Total,
        verdict: `Grille Q² : ${q2.q2Passed}/${q2.q2Total}`
      },
      halfTimePredictions: {
        mt1: {
          homeLambda: p1Stats?.lambdaHome ?? 0,
          awayLambda: p1Stats?.lambdaAway ?? 0,
          homeVariance: p1Stats?.home.varScored ?? 0,
          awayVariance: p1Stats?.away.varScored ?? 0,
          dispersionHome: p1Stats?.home.idScored ?? 1,
          dispersionAway: p1Stats?.away.idScored ?? 1,
          over05: findOverProb(p1Key, 0.5),
          over15: findOverProb(p1Key, 1.5),
          crossedCumulativeFrequencies: { home: {}, away: {}, fcdBreakdown: fcdMT1 }
        },
        mt2: {
          homeLambda: p2Stats?.lambdaHome ?? 0,
          awayLambda: p2Stats?.lambdaAway ?? 0,
          homeVariance: p2Stats?.home.varScored ?? 0,
          awayVariance: p2Stats?.away.varScored ?? 0,
          dispersionHome: p2Stats?.home.idScored ?? 1,
          dispersionAway: p2Stats?.away.idScored ?? 1,
          over05: findOverProb(p2Key, 0.5),
          over15: findOverProb(p2Key, 1.5),
          crossedCumulativeFrequencies: { home: {}, away: {}, fcdBreakdown: fcdMT2 }
        },
        teamProfiles: {
          home: {
            scoredMT1: p1Stats?.home.moyScored ?? 0,
            concededMT1: p1Stats?.home.moyConceded ?? 0,
            scoredMT2: p2Stats?.home.moyScored ?? 0,
            concededMT2: p2Stats?.home.moyConceded ?? 0,
            mostProductive:
              (p1Stats?.home.moyScored ?? 0) > (p2Stats?.home.moyScored ?? 0) ? p1Key : p2Key,
            mostConceded:
              (p1Stats?.home.moyConceded ?? 0) > (p2Stats?.home.moyConceded ?? 0) ? p1Key : p2Key
          },
          away: {
            scoredMT1: p1Stats?.away.moyScored ?? 0,
            concededMT1: p1Stats?.away.moyConceded ?? 0,
            scoredMT2: p2Stats?.away.moyScored ?? 0,
            concededMT2: p2Stats?.away.moyConceded ?? 0,
            mostProductive:
              (p1Stats?.away.moyScored ?? 0) > (p2Stats?.away.moyScored ?? 0) ? p1Key : p2Key,
            mostConceded:
              (p1Stats?.away.moyConceded ?? 0) > (p2Stats?.away.moyConceded ?? 0) ? p1Key : p2Key
          }
        }
      },
      notes: currentResult.quantitativeData?.notes || '',
      calculationSteps: steps,
      contextualAdjustment: contextualAdj
    }
  };

  resultObj.multiAgentConsensus = generateMultiAgentConsensus(resultObj);
  resultObj.valueBetScans = scanValueBets(resultObj);
  return resultObj;
};
