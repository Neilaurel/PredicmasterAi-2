import { describe, it, expect } from 'vitest';
import {
  poissonPMF,
  getVariancePopulation,
  getVarianceSample,
  dixonColesTau,
  detectContextualSignals,
  calculateValidationStats,
  calculateDispersionIndex,
  selectDistributionByDispersion,
  getTheoreticalPMF,
  recalculateAnalysis
} from '../utils/calculations';
import { evaluateValueBet } from '../utils/valueBetEngine';
import { scanValueBets } from '../utils/multiAgentConsensus';
import type { AnalysisResult, RecentMatch } from '../types';

describe('Totals-Only Quantitative Engine (6 Sports)', () => {
  it('should calculate Poisson probability correctly using poissonPMF', () => {
    const prob = poissonPMF(2, 1.5);
    expect(prob).toBeGreaterThan(0);
    expect(prob).toBeLessThan(1);
    expect(prob).toBeCloseTo(0.251, 2);
  });

  it('should calculate population and sample variance correctly', () => {
    const data = [2, 4, 4, 4, 5, 5, 7, 9];
    const popVar = getVariancePopulation(data);
    const sampleVar = getVarianceSample(data);
    expect(popVar).toBeGreaterThan(0);
    expect(sampleVar).toBeGreaterThan(popVar);
  });

  it('should compute Dixon-Coles tau adjustment helper safely', () => {
    expect(dixonColesTau(0, 0, 1.5, 1.2, -0.045)).toBeGreaterThan(1.0);
    expect(dixonColesTau(2, 2, 1.5, 1.2, -0.045)).toBe(1.0);
  });

  it('should detect immediate rematch and two-legged context', () => {
    const homeMatches = [
      { date: '2026-02-10', opponent: 'Real Madrid', score: '1-2', goalsScored: 1, goalsConceded: 2, result: 'L' as const, isHome: true }
    ];
    const awayMatches = [
      { date: '2026-02-10', opponent: 'Barcelona', score: '2-1', goalsScored: 2, goalsConceded: 1, result: 'W' as const, isHome: false }
    ];

    const signal = detectContextualSignals('Barcelona', 'Real Madrid', homeMatches, awayMatches, 'UEFA Champions League - 2nd Leg');
    expect(signal.hasRecentH2H).toBe(true);
    expect(signal.isImmediateRematch).toBe(true);
    expect(signal.isTwoLeggedTie).toBe(true);
    expect(signal.legType).toBe('SECOND_LEG');
  });

  it('should calculate validation stats safely with empty inputs', () => {
    const stats = calculateValidationStats([], []);
    expect(stats.matchedCount).toBe(0);
    expect(typeof stats.brierScoreWin).toBe('number');
  });

  it('should switch probability law accurately via Dispersion Index ID', () => {
    expect(calculateDispersionIndex(2.0, 1.0)).toBeCloseTo(0.5, 4);
    expect(selectDistributionByDispersion(2.0, 1.0)).toBe('binomial');
    expect(selectDistributionByDispersion(2.0, 2.0)).toBe('poisson');
    expect(selectDistributionByDispersion(2.0, 3.0)).toBe('negative_binomial');

    let sumBinom = 0;
    let sumPois = 0;
    let sumNegBin = 0;
    for (let k = 0; k <= 15; k++) {
      sumBinom += getTheoreticalPMF(k, 1.6, 0.8, 'binomial', 3);
      sumPois += getTheoreticalPMF(k, 1.6, 1.6, 'poisson', 4);
      sumNegBin += getTheoreticalPMF(k, 1.6, 3.2, 'negative_binomial', 5);
    }
    expect(sumBinom).toBeCloseTo(1.0, 2);
    expect(sumPois).toBeCloseTo(1.0, 2);
    expect(sumNegBin).toBeCloseTo(1.0, 2);
  });

  it('should preserve N/A for HT_MISSING, exclude 1X2/BTTS/ExactScores, and evaluate Totals-Only lines', () => {
    const makeMatch = (idx: number, isHome: boolean, bmFT: number, beFT: number, missingHT = false): RecentMatch => ({
      date: `2026-10-${String(20 - idx).padStart(2, '0')}`,
      opponent: `Club ${idx} (${isHome ? 'D' : 'E'})`,
      score: `${bmFT}-${beFT}`,
      goalsScored: bmFT,
      goalsConceded: beFT,
      targetGoalsFT: bmFT,
      opponentGoalsFT: beFT,
      targetGoalsHT: missingHT ? undefined : Math.min(bmFT, 1),
      opponentGoalsHT: missingHT ? undefined : Math.min(beFT, 0),
      targetGoals2H: missingHT ? undefined : Math.max(0, bmFT - Math.min(bmFT, 1)),
      opponentGoals2H: missingHT ? undefined : Math.max(0, beFT - Math.min(beFT, 0)),
      MT1: missingHT ? 'N/A' : `${Math.min(bmFT, 1)}-${Math.min(beFT, 0)}`,
      MT2: missingHT ? 'N/A' : `${Math.max(0, bmFT - Math.min(bmFT, 1))}-${Math.max(0, beFT - Math.min(beFT, 0))}`,
      validationStatus: missingHT ? 'HT_MISSING' : 'VALID',
      dataStatus: missingHT ? 'PARTIAL' : 'VALID',
      result: bmFT > beFT ? 'W' : bmFT === beFT ? 'D' : 'L',
      isHome
    });

    const homeMatches: RecentMatch[] = Array.from({ length: 10 }, (_, i) => makeMatch(i, i % 2 === 0, 2, 1, i === 1));
    const awayMatches: RecentMatch[] = Array.from({ length: 10 }, (_, i) => makeMatch(i, i % 2 === 1, 2, 1, i === 2));

    const input: AnalysisResult = {
      id: 'test-totals-1',
      timestamp: Date.now(),
      sport: 'football',
      match: {
        homeTeam: 'Lyon',
        awayTeam: 'Nice',
        competition: 'Ligue 1',
        date: '2026-11-13',
        timestamp: Date.now(),
        odds: {}
      },
      totalsOdds: [
        { period: 'TR', scope: 'common', line: 2.5, overOdd: 2.15, underOdd: 1.72, bookmaker: 'Pinnacle' }
      ],
      recentMatches: { home: homeMatches, away: awayMatches },
      predictions: [],
      h2hMatches: [],
      sources: [],
      expertOpinions: [],
      formAnalysis: '',
      h2hAnalysis: '',
      absencesAnalysis: '',
      playerAnalysis: '',
      summary: ''
    };

    const res = recalculateAnalysis(input);

    expect(res.recentMatches!.home[1].MT1).toBe('N/A');
    expect(res.recentMatches!.away[2].MT1).toBe('N/A');
    expect(res.base10Stats?.TR?.lambdaTotal).toBeGreaterThan(2.5);
    expect(res.base6VenueStats?.TR).toBeDefined();

    // Only Totals Over/Under accepted, zero 1X2/BTTS/ExactScore/Handicap
    expect(res.predictions.length).toBeGreaterThan(0);
    res.predictions.forEach((p) => {
      expect(p.type).toMatch(/Plus de|Moins de/);
      expect(p.type).not.toMatch(/1X2|1N2|BTTS|Handicap|Double Chance/i);
    });

    const scans = scanValueBets(res);
    expect(scans.length).toBeGreaterThan(0);
    expect(scans[0].expectedValue).toBeGreaterThan(0);
  });

  it('should return NO BET & empty scans when paired bookmaker odds are absent', () => {
    const makeSimple = (idx: number, isHome: boolean): RecentMatch => ({
      date: `2026-10-${String(20 - idx).padStart(2, '0')}`,
      opponent: `Opp ${idx}`,
      score: '2-1',
      goalsScored: 2,
      goalsConceded: 1,
      result: 'W',
      isHome
    });
    const input: AnalysisResult = {
      id: 'test-nobet',
      timestamp: Date.now(),
      sport: 'hockey',
      match: { homeTeam: 'Edmonton Oilers', awayTeam: 'Florida Panthers', competition: 'NHL', date: '2026-11-14', timestamp: Date.now(), odds: {} },
      recentMatches: {
        home: Array.from({ length: 10 }, (_, i) => makeSimple(i, i % 2 === 0)),
        away: Array.from({ length: 10 }, (_, i) => makeSimple(i, i % 2 === 1))
      },
      predictions: [],
      expertOpinions: [],
      formAnalysis: '',
      h2hAnalysis: '',
      absencesAnalysis: '',
      playerAnalysis: '',
      summary: ''
    };

    const res = recalculateAnalysis(input);
    expect(res.match.odds.isFairOdd).toBe(true);
    expect(res.predictions).toEqual([]);
    expect(res.noBetReason).toContain('NO BET');
    expect(scanValueBets(res)).toEqual([]);
  });

  it('should enforce EV >= +3.0% and Quarter Kelly capped at 3.0%', () => {
    const nonValue = evaluateValueBet(0.5, 2.04, 'Total Over 2.5');
    expect(nonValue.isValue).toBe(false);
    expect(nonValue.kellyFraction).toBe(0);

    const strongValue = evaluateValueBet(0.65, 2.2, 'Total Over 2.5', 4, 1.7);
    expect(strongValue.isValue).toBe(true);
    expect(strongValue.edgeNoVig).toBeGreaterThan(0);
    expect(strongValue.kellyFraction).toBe(3.0);
  });
});
