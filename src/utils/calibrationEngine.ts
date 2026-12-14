import { Bet, QuantifiedQualitativeContext, Sport, SPORT_LABELS } from '../types';

export interface CalibrationBucket {
  label: string;
  minPct: number;
  maxPct: number;
  count: number;
  wins: number;
  avgPredictedPct: number;
  observedWinPct: number;
  gapPct: number;
  roiPct: number;
}

export interface BreakdownStat {
  key: string;
  label: string;
  totalBets: number;
  wins: number;
  losses: number;
  winRatePct: number;
  totalStaked: number;
  netProfit: number;
  roiPct: number;
  brierScore: number | null;
}

export interface CalibrationReport {
  totalBets: number;
  settledCount: number;
  pendingCount: number;
  wins: number;
  losses: number;
  winRatePct: number;
  totalStaked: number;
  netProfit: number;
  roiPct: number;
  avgOdd: number;
  brierScore: number | null;
  brierSkillScore: number | null;
  logLoss: number | null;
  ecePct: number | null;
  avgEdgePct: number | null;
  avgClvPct: number | null;
  clvSampleSize: number;
  buckets: CalibrationBucket[];
  bySport: BreakdownStat[];
  byTier: BreakdownStat[];
  diagnosis: string;
  recommendedShrinkage: number;
}

export interface ContextualAdjustmentResult {
  homeFactor: number;
  awayFactor: number;
  applied: boolean;
  reasons: string[];
}

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

/**
 * Computes bounded contextual multipliers [0.88, 1.12] strictly from verified quantifiedContext fields.
 * Returns factor 1.0 when verified inputs are absent or 'NC' (preserving deterministic baseline).
 */
export const evaluateContextualLambdaAdjustment = (
  qctx?: Partial<QuantifiedQualitativeContext> | null,
  baseLambdaHome?: number,
  baseLambdaAway?: number
): ContextualAdjustmentResult => {
  if (!qctx) {
    return { homeFactor: 1, awayFactor: 1, applied: false, reasons: [] };
  }

  let homeFactor = 1.0;
  let awayFactor = 1.0;
  const reasons: string[] = [];

  // 1. Fatigue / Recovery hours
  if (typeof qctx.restHoursHome === 'number' && Number.isFinite(qctx.restHoursHome)) {
    if (qctx.restHoursHome < 48) {
      homeFactor *= 0.955;
      reasons.push(`Fatigue Dom (<48h repos: ${qctx.restHoursHome}h) → λDom ×0.955`);
    } else if (qctx.restHoursHome < 64) {
      homeFactor *= 0.98;
      reasons.push(`Repos court Dom (${qctx.restHoursHome}h) → λDom ×0.980`);
    }
  }
  if (typeof qctx.restHoursAway === 'number' && Number.isFinite(qctx.restHoursAway)) {
    if (qctx.restHoursAway < 48) {
      awayFactor *= 0.955;
      reasons.push(`Fatigue Ext (<48h repos: ${qctx.restHoursAway}h) → λExt ×0.955`);
    } else if (qctx.restHoursAway < 64) {
      awayFactor *= 0.98;
      reasons.push(`Repos court Ext (${qctx.restHoursAway}h) → λExt ×0.980`);
    }
  }

  // 2. Schedule congestion (14-day window) & long-haul travel
  if (typeof qctx.games14dHome === 'number' && qctx.games14dHome >= 4) {
    homeFactor *= 0.98;
    reasons.push(`Enchaînement Dom (${qctx.games14dHome} matchs/14j) → λDom ×0.980`);
  }
  if (typeof qctx.games14dAway === 'number' && qctx.games14dAway >= 4) {
    awayFactor *= 0.98;
    reasons.push(`Enchaînement Ext (${qctx.games14dAway} matchs/14j) → λExt ×0.980`);
  }
  if (typeof qctx.distanceKmAway === 'number' && qctx.distanceKmAway >= 2500) {
    awayFactor *= 0.975;
    reasons.push(`Déplacement long (${qctx.distanceKmAway} km) → λExt ×0.975`);
  }

  // 3. Quantified absences (% G+A missing) & Goalkeeper status
  if (typeof qctx.absencesHomePctGa === 'number' && qctx.absencesHomePctGa >= 20) {
    const penalty = clamp(1 - (qctx.absencesHomePctGa - 15) * 0.0022, 0.9, 0.99);
    homeFactor *= penalty;
    reasons.push(`Absences Dom (${qctx.absencesHomePctGa}% G+A) → λDom ×${penalty.toFixed(3)}`);
  }
  if (typeof qctx.absencesAwayPctGa === 'number' && qctx.absencesAwayPctGa >= 20) {
    const penalty = clamp(1 - (qctx.absencesAwayPctGa - 15) * 0.0022, 0.9, 0.99);
    awayFactor *= penalty;
    reasons.push(`Absences Ext (${qctx.absencesAwayPctGa}% G+A) → λExt ×${penalty.toFixed(3)}`);
  }

  const gkAbsentPattern = /\b(absent|bless|suspend|rempla|backup|out|doubt)\b/i;
  if (qctx.gkStatusHome && qctx.gkStatusHome !== 'NC' && gkAbsentPattern.test(qctx.gkStatusHome)) {
    awayFactor *= 1.035;
    reasons.push(`Gardien Dom incertain/remplaçant → λExt ×1.035`);
  }
  if (qctx.gkStatusAway && qctx.gkStatusAway !== 'NC' && gkAbsentPattern.test(qctx.gkStatusAway)) {
    homeFactor *= 1.035;
    reasons.push(`Gardien Ext incertain/remplaçant → λDom ×1.035`);
  }

  // 4. Verified xG / xGA gentle anchoring (max 15% blend when all 4 verified numbers exist)
  if (
    typeof qctx.homeXG === 'number' &&
    typeof qctx.awayXGA === 'number' &&
    typeof qctx.awayXG === 'number' &&
    typeof qctx.homeXGA === 'number' &&
    baseLambdaHome &&
    baseLambdaHome > 0.1 &&
    baseLambdaAway &&
    baseLambdaAway > 0.1
  ) {
    const xgCrossHome = 0.5 * qctx.homeXG + 0.5 * qctx.awayXGA;
    const xgCrossAway = 0.5 * qctx.awayXG + 0.5 * qctx.homeXGA;
    const blendedHomeRatio = (0.85 * baseLambdaHome + 0.15 * xgCrossHome) / baseLambdaHome;
    const blendedAwayRatio = (0.85 * baseLambdaAway + 0.15 * xgCrossAway) / baseLambdaAway;
    homeFactor *= clamp(blendedHomeRatio, 0.93, 1.07);
    awayFactor *= clamp(blendedAwayRatio, 0.93, 1.07);
    reasons.push(`Ancrage xG/xGA vérifié (15%): ${xgCrossHome.toFixed(2)} / ${xgCrossAway.toFixed(2)}`);
  }

  const boundedHome = Math.round(clamp(homeFactor, 0.88, 1.12) * 1000) / 1000;
  const boundedAway = Math.round(clamp(awayFactor, 0.88, 1.12) * 1000) / 1000;
  const applied = Math.abs(boundedHome - 1) > 0.001 || Math.abs(boundedAway - 1) > 0.001;

  return {
    homeFactor: boundedHome,
    awayFactor: boundedAway,
    applied,
    reasons
  };
};

const resolveBetModelProb = (bet: Bet): number | null => {
  if (typeof bet.modelProb === 'number' && Number.isFinite(bet.modelProb) && bet.modelProb > 0 && bet.modelProb < 1) {
    return bet.modelProb;
  }
  return null;
};

const BUCKET_DEFS = [
  { label: '50-55%', minPct: 50, maxPct: 55 },
  { label: '55-65%', minPct: 55, maxPct: 65 },
  { label: '65-75%', minPct: 65, maxPct: 75 },
  { label: '75-85%', minPct: 75, maxPct: 85 },
  { label: '85-100%', minPct: 85, maxPct: 100.01 }
];

export const computeCalibrationReport = (bets: Bet[]): CalibrationReport => {
  const safeBets = Array.isArray(bets) ? bets : [];
  const settled = safeBets.filter((b) => b.status === 'won' || b.status === 'lost');
  const pendingCount = safeBets.filter((b) => b.status === 'pending').length;

  const wins = settled.filter((b) => b.status === 'won').length;
  const losses = settled.filter((b) => b.status === 'lost').length;
  const winRatePct = settled.length > 0 ? Math.round((wins / settled.length) * 1000) / 10 : 0;

  let totalStaked = 0;
  let netProfit = 0;
  let oddSum = 0;
  for (const b of settled) {
    const stake = Math.max(0, Number(b.stake) || 0);
    const odd = Math.max(1, Number(b.odd) || 1);
    totalStaked += stake;
    netProfit += b.status === 'won' ? stake * (odd - 1) : -stake;
    oddSum += odd;
  }

  const roiPct = totalStaked > 0 ? Math.round((netProfit / totalStaked) * 1000) / 10 : 0;
  const avgOdd = settled.length > 0 ? Math.round((oddSum / settled.length) * 100) / 100 : 0;

  // Brier, LogLoss & Calibration Buckets (using stored modelProb; fallback to impliedProb only if absent for edge checks? Strictly track modelProb for Brier!)
  const probPairs: Array<{ prob: number; won: boolean; bet: Bet }> = [];
  let edgeSum = 0;
  let edgeCount = 0;
  let clvSum = 0;
  let clvSampleSize = 0;

  for (const b of settled) {
    const mp = resolveBetModelProb(b);
    const imp = typeof b.impliedProb === 'number' && b.impliedProb > 0 ? b.impliedProb : b.odd > 1 ? 1 / b.odd : null;
    if (mp !== null) {
      probPairs.push({ prob: mp, won: b.status === 'won', bet: b });
      if (imp !== null) {
        edgeSum += (mp - imp) * 100;
        edgeCount += 1;
      }
    }
    if (typeof b.closingOdd === 'number' && b.closingOdd > 1.01 && b.odd > 1.01) {
      clvSum += (b.odd / b.closingOdd - 1) * 100;
      clvSampleSize += 1;
    }
  }

  let brierScore: number | null = null;
  let brierSkillScore: number | null = null;
  let logLoss: number | null = null;
  let ecePct: number | null = null;

  if (probPairs.length > 0) {
    const eps = 1e-12;
    let brierAcc = 0;
    let logLossAcc = 0;
    for (const item of probPairs) {
      const y = item.won ? 1 : 0;
      brierAcc += Math.pow(item.prob - y, 2);
      const pBound = clamp(item.prob, eps, 1 - eps);
      logLossAcc -= item.won ? Math.log(pBound) : Math.log(1 - pBound);
    }
    brierScore = Math.round((brierAcc / probPairs.length) * 10000) / 10000;
    brierSkillScore = Math.round((1 - brierScore / 0.25) * 1000) / 1000;
    logLoss = Math.round((logLossAcc / probPairs.length) * 1000) / 1000;
  }

  const buckets: CalibrationBucket[] = BUCKET_DEFS.map((def) => {
    const inBucket = probPairs.filter((p) => {
      const pct = p.prob * 100;
      return pct >= def.minPct && pct < def.maxPct;
    });
    const bWins = inBucket.filter((p) => p.won).length;
    const avgPred =
      inBucket.length > 0
        ? Math.round((inBucket.reduce((acc, p) => acc + p.prob * 100, 0) / inBucket.length) * 10) / 10
        : (def.minPct + Math.min(100, def.maxPct)) / 2;
    const obsWin = inBucket.length > 0 ? Math.round((bWins / inBucket.length) * 1000) / 10 : 0;
    let bStake = 0;
    let bProfit = 0;
    for (const p of inBucket) {
      const st = Math.max(0, Number(p.bet.stake) || 0);
      bStake += st;
      bProfit += p.won ? st * ((p.bet.odd || 1) - 1) : -st;
    }
    return {
      label: def.label,
      minPct: def.minPct,
      maxPct: def.maxPct,
      count: inBucket.length,
      wins: bWins,
      avgPredictedPct: avgPred,
      observedWinPct: obsWin,
      gapPct: inBucket.length > 0 ? Math.round((obsWin - avgPred) * 10) / 10 : 0,
      roiPct: bStake > 0 ? Math.round((bProfit / bStake) * 1000) / 10 : 0
    };
  });

  if (probPairs.length > 0) {
    const eceRaw = buckets.reduce((acc, b) => {
      if (b.count === 0) return acc;
      return acc + (b.count / probPairs.length) * Math.abs(b.observedWinPct - b.avgPredictedPct);
    }, 0);
    ecePct = Math.round(eceRaw * 10) / 10;
  }

  // Per-Sport Breakdown
  const bySport: BreakdownStat[] = (Object.keys(SPORT_LABELS) as Sport[])
    .map((sp): BreakdownStat | null => {
      const list = settled.filter((b) => b.sport === sp);
      if (list.length === 0) return null;
      const w = list.filter((b) => b.status === 'won').length;
      const st = list.reduce((a, b) => a + Math.max(0, Number(b.stake) || 0), 0);
      const prof = list.reduce(
        (a, b) => a + (b.status === 'won' ? (Number(b.stake) || 0) * ((b.odd || 1) - 1) : -(Number(b.stake) || 0)),
        0
      );
      const withProb = list.filter((b) => resolveBetModelProb(b) !== null);
      const spBrier =
        withProb.length > 0
          ? Math.round(
              (withProb.reduce((acc, b) => acc + Math.pow(resolveBetModelProb(b)! - (b.status === 'won' ? 1 : 0), 2), 0) /
                withProb.length) *
                10000
            ) / 10000
          : null;
      return {
        key: sp,
        label: SPORT_LABELS[sp].shortLabel,
        totalBets: list.length,
        wins: w,
        losses: list.length - w,
        winRatePct: Math.round((w / list.length) * 1000) / 10,
        totalStaked: Math.round(st * 100) / 100,
        netProfit: Math.round(prof * 100) / 100,
        roiPct: st > 0 ? Math.round((prof / st) * 1000) / 10 : 0,
        brierScore: spBrier
      };
    })
    .filter((x): x is BreakdownStat => Boolean(x));

  // Per-Tier Breakdown
  const byTier: BreakdownStat[] = ([1, 2, 3] as const)
    .map((tierNum): BreakdownStat | null => {
      const list = settled.filter((b) => b.tier === tierNum);
      if (list.length === 0) return null;
      const w = list.filter((b) => b.status === 'won').length;
      const st = list.reduce((a, b) => a + Math.max(0, Number(b.stake) || 0), 0);
      const prof = list.reduce(
        (a, b) => a + (b.status === 'won' ? (Number(b.stake) || 0) * ((b.odd || 1) - 1) : -(Number(b.stake) || 0)),
        0
      );
      const withProb = list.filter((b) => resolveBetModelProb(b) !== null);
      const tBrier =
        withProb.length > 0
          ? Math.round(
              (withProb.reduce((acc, b) => acc + Math.pow(resolveBetModelProb(b)! - (b.status === 'won' ? 1 : 0), 2), 0) /
                withProb.length) *
                10000
            ) / 10000
          : null;
      return {
        key: `tier-${tierNum}`,
        label: `Tier ${tierNum}`,
        totalBets: list.length,
        wins: w,
        losses: list.length - w,
        winRatePct: Math.round((w / list.length) * 1000) / 10,
        totalStaked: Math.round(st * 100) / 100,
        netProfit: Math.round(prof * 100) / 100,
        roiPct: st > 0 ? Math.round((prof / st) * 1000) / 10 : 0,
        brierScore: tBrier
      };
    })
    .filter((x): x is BreakdownStat => Boolean(x));

  let diagnosis = 'En attente de paris réglés avec probabilité enregistrée pour calibrer le modèle.';
  let recommendedShrinkage = 1.0;

  if (probPairs.length > 0 && ecePct !== null && brierScore !== null) {
    const meanGap =
      probPairs.reduce((acc, p) => acc + ((p.won ? 100 : 0) - p.prob * 100), 0) / probPairs.length;
    if (probPairs.length < 10) {
      diagnosis = `Échantillon préliminaire (${probPairs.length} paris réglés). Continuez à enregistrer vos sélections pour stabiliser le score Brier (${brierScore.toFixed(3)}).`;
    } else if (ecePct <= 4.5 && brierScore < 0.21) {
      diagnosis = `Calibration excellente (ECE ${ecePct}%, Brier ${brierScore.toFixed(3)}). Les probabilités du moteur correspondent fidèlement à la réalité terrain.`;
    } else if (meanGap < -5) {
      diagnosis = `Légère surconfiance détectée (écart moyen ${meanGap.toFixed(1)}%). Recommandation : appliquer un lissage prudent (${Math.max(0.85, 1 + meanGap / 100).toFixed(2)}) sur le Kelly.`;
      recommendedShrinkage = Math.max(0.85, Math.round((1 + meanGap / 100) * 100) / 100);
    } else if (meanGap > 5) {
      diagnosis = `Modèle conservateur (taux réel supérieur de +${meanGap.toFixed(1)}% aux probabilités estimées, ROI ${roiPct >= 0 ? '+' : ''}${roiPct}%).`;
    } else {
      diagnosis = `Calibration équilibrée (ECE ${ecePct}%, Brier ${brierScore.toFixed(3)}).`;
    }
  } else if (settled.length > 0) {
    diagnosis = `${settled.length} pari(s) réglé(s) (ROI ${roiPct >= 0 ? '+' : ''}${roiPct}%). Les prochains paris incluront la probabilité exacte du modèle pour le calcul du Brier Score.`;
  }

  return {
    totalBets: safeBets.length,
    settledCount: settled.length,
    pendingCount,
    wins,
    losses,
    winRatePct,
    totalStaked: Math.round(totalStaked * 100) / 100,
    netProfit: Math.round(netProfit * 100) / 100,
    roiPct,
    avgOdd,
    brierScore,
    brierSkillScore,
    logLoss,
    ecePct,
    avgEdgePct: edgeCount > 0 ? Math.round((edgeSum / edgeCount) * 10) / 10 : null,
    avgClvPct: clvSampleSize > 0 ? Math.round((clvSum / clvSampleSize) * 10) / 10 : null,
    clvSampleSize,
    buckets,
    bySport,
    byTier,
    diagnosis,
    recommendedShrinkage
  };
};
