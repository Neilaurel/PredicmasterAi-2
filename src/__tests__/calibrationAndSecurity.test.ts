import { describe, it, expect } from 'vitest';
import { SlidingWindowRateLimiter, GeminiQuotaTracker } from '../utils/quotaAndRateLimit';
import {
  evaluateContextualLambdaAdjustment,
  computeCalibrationReport
} from '../utils/calibrationEngine';
import { Bet } from '../types';

describe('SlidingWindowRateLimiter', () => {
  it('enforces maxRequests within sliding window and resets after expiry', () => {
    const limiter = new SlidingWindowRateLimiter();
    const t0 = 1_700_000_000_000;

    const r1 = limiter.check('127.0.0.1:gemini', 2, 60_000, t0);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = limiter.check('127.0.0.1:gemini', 2, 60_000, t0 + 5_000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    const r3 = limiter.check('127.0.0.1:gemini', 2, 60_000, t0 + 10_000);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBe(50);

    // Advance past window expiry relative to r1
    const r4 = limiter.check('127.0.0.1:gemini', 2, 60_000, t0 + 61_000);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(0);
  });
});

describe('GeminiQuotaTracker', () => {
  it('tracks RPD, RPM, tokens, cache savings, cooldowns, limits update, and day rollover', () => {
    const t0 = Date.UTC(2026, 2, 10, 12, 0, 0);
    const tracker = new GeminiQuotaTracker(t0);

    tracker.recordSuccess(
      'gemini-4-hydrogen',
      'collecte_search',
      { promptTokenCount: 1200, candidatesTokenCount: 300, totalTokenCount: 1500 },
      850,
      t0
    );
    tracker.recordCacheHit('gemini-4-hydrogen', 'collecte_search', t0 + 1000);
    tracker.record429('gemini-3.5-flash-lite', 'rattrapage', t0 + 2000);

    const cooldowns = new Map<string, number>([
      ['gemini-3.5-flash-lite', t0 + 32_000]
    ]);
    const snap = tracker.getSnapshot(cooldowns, null, 7, t0 + 2000);

    expect(snap.dayUtc).toBe('2026-03-10');
    expect(snap.totalRequestsToday).toBe(1);
    expect(snap.totalCacheHitsToday).toBe(1);
    expect(snap.cacheSavingsPercent).toBe(50);
    expect(snap.totalTokensToday).toBe(1500);
    expect(snap.byCategory.collecte_search.requests).toBe(1);
    expect(snap.byCategory.collecte_search.cacheHits).toBe(1);

    const hydrogen = snap.models.find((m) => m.model === 'gemini-4-hydrogen')!;
    expect(hydrogen.rpmCurrent).toBe(1);
    expect(hydrogen.lastLatencyMs).toBe(850);

    const lite = snap.models.find((m) => m.model === 'gemini-3.5-flash-lite')!;
    expect(lite.errors429Today).toBe(1);
    expect(lite.cooldownRemainingSeconds).toBe(30);

    tracker.updateLimits('gemini-4-hydrogen', 50, 10);
    const updatedSnap = tracker.getSnapshot(cooldowns, null, 7, t0 + 2000);
    const updatedHydrogen = updatedSnap.models.find((m) => m.model === 'gemini-4-hydrogen')!;
    expect(updatedHydrogen.dailyLimit).toBe(50);
    expect(updatedHydrogen.remainingToday).toBe(49);

    // Next UTC day resets counters automatically
    const nextDay = t0 + 24 * 60 * 60 * 1000;
    const rolloverSnap = tracker.getSnapshot(new Map(), null, 0, nextDay);
    expect(rolloverSnap.dayUtc).toBe('2026-03-11');
    expect(rolloverSnap.totalRequestsToday).toBe(0);
    expect(rolloverSnap.totalTokensToday).toBe(0);
  });
});

describe('evaluateContextualLambdaAdjustment', () => {
  it('returns neutral 1.0 multipliers when verified context is missing or NC', () => {
    const empty = evaluateContextualLambdaAdjustment(null, 1.5, 1.2);
    expect(empty.applied).toBe(false);
    expect(empty.homeFactor).toBe(1);
    expect(empty.awayFactor).toBe(1);

    const ncOnly = evaluateContextualLambdaAdjustment(
      { gkStatusHome: 'NC', gkStatusAway: 'NC' },
      1.5,
      1.2
    );
    expect(ncOnly.applied).toBe(false);
    expect(ncOnly.homeFactor).toBe(1);
    expect(ncOnly.awayFactor).toBe(1);
  });

  it('applies bounded [0.88, 1.12] adjustments for verified fatigue, absences, GK status, and xG', () => {
    const res = evaluateContextualLambdaAdjustment(
      {
        restHoursHome: 40,
        games14dHome: 5,
        absencesHomePctGa: 50,
        distanceKmAway: 3500,
        gkStatusHome: 'Gardien titulaire blessé (absent)',
        homeXG: 1.8,
        homeXGA: 1.1,
        awayXG: 1.4,
        awayXGA: 1.3
      },
      1.6,
      1.2
    );
    expect(res.applied).toBe(true);
    expect(res.homeFactor).toBeGreaterThanOrEqual(0.88);
    expect(res.homeFactor).toBeLessThanOrEqual(1.12);
    expect(res.awayFactor).toBeGreaterThanOrEqual(0.88);
    expect(res.awayFactor).toBeLessThanOrEqual(1.12);
    expect(res.reasons.length).toBeGreaterThan(2);
  });
});

describe('computeCalibrationReport', () => {
  it('calculates Brier Score, Log Loss, ECE, ROI%, CLV%, and sport/tier breakdowns', () => {
    const bets: Bet[] = [
      {
        id: 'b1',
        matchId: 'm1',
        matchName: 'Arsenal vs Chelsea',
        prediction: 'Over 2.5 (FT)',
        odd: 2.0,
        closingOdd: 1.9,
        stake: 100,
        status: 'won',
        timestamp: 1000,
        sport: 'football',
        modelProb: 0.7,
        impliedProb: 0.5,
        tier: 1
      },
      {
        id: 'b2',
        matchId: 'm2',
        matchName: 'Lakers vs Celtics',
        prediction: 'Over 220.5',
        odd: 1.9,
        closingOdd: 1.85,
        stake: 100,
        status: 'lost',
        timestamp: 2000,
        sport: 'basketball',
        modelProb: 0.6,
        impliedProb: 0.526,
        tier: 2
      },
      {
        id: 'b3',
        matchId: 'm3',
        matchName: 'PSG vs Lyon',
        prediction: 'Under 3.5',
        odd: 1.75,
        stake: 50,
        status: 'pending',
        timestamp: 3000,
        sport: 'football',
        modelProb: 0.65,
        tier: 1
      }
    ];

    const report = computeCalibrationReport(bets);
    expect(report.totalBets).toBe(3);
    expect(report.settledCount).toBe(2);
    expect(report.pendingCount).toBe(1);
    expect(report.wins).toBe(1);
    expect(report.losses).toBe(1);
    expect(report.winRatePct).toBe(50);
    // b1 won (+100), b2 lost (-100) => netProfit 0, ROI 0%
    expect(report.netProfit).toBe(0);
    expect(report.roiPct).toBe(0);
    // Brier: ((0.7 - 1)^2 + (0.6 - 0)^2) / 2 = (0.09 + 0.36) / 2 = 0.225
    expect(report.brierScore).toBeCloseTo(0.225, 4);
    expect(report.logLoss).not.toBeNull();
    expect(report.ecePct).not.toBeNull();
    // CLV: b1 = (2.0/1.9 - 1)*100 = 5.263%, b2 = (1.9/1.85 - 1)*100 = 2.703% => avg ~ 4.0%
    expect(report.clvSampleSize).toBe(2);
    expect(report.avgClvPct).toBeCloseTo(4.0, 1);
    expect(report.bySport.length).toBe(2);
    expect(report.byTier.length).toBe(2);
  });
});
