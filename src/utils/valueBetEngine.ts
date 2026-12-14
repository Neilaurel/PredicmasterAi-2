/**
 * Value Bet Engine & No-Vig Analytics — Exclusif Marchés de Total (Over/Under)
 */

export interface ValueBetAnalysis {
  outcome: string;
  calculatedProb: number;
  fairOdd: number;
  bookmakerOdd: number;
  noVigProb?: number;
  edgeNoVig?: number;
  expectedValuePercent: number;
  isValue: boolean;
  edge: number;
  kellyFraction: number;
  confidenceTier: "HIGH" | "MEDIUM" | "LOW" | "NONE";
}

export interface CalibrationStats {
  totalPredictions: number;
  brierScore: number;
  logLoss: number;
  accuracyPercent: number;
  expectedRoiPercent: number;
}

/**
 * Calcule la probabilité No-Vig depuis une paire appariée Over / Under chez un même bookmaker.
 */
export function computePairedNoVig(overOdd: number, underOdd: number): {
  overround: number;
  noVigOver: number;
  noVigUnder: number;
} | null {
  if (!overOdd || !underOdd || overOdd <= 1.01 || underOdd <= 1.01) return null;
  const pImpOver = 1 / overOdd;
  const pImpUnder = 1 / underOdd;
  const overround = pImpOver + pImpUnder;
  if (overround <= 0) return null;
  return {
    overround,
    noVigOver: pImpOver / overround,
    noVigUnder: pImpUnder / overround
  };
}

/**
 * Évalue une sélection de Total (avec garde-fous EV >= +3.0% & Quarter Kelly plafonné à 3.0%)
 */
export function evaluateValueBet(
  calculatedProb: number,
  bookmakerOdd: number,
  outcome: string,
  fractionalKellyDivider: number = 4,
  pairedOppositeOdd?: number
): ValueBetAnalysis {
  if (calculatedProb <= 0 || bookmakerOdd <= 1) {
    return {
      outcome,
      calculatedProb: 0,
      fairOdd: 0,
      bookmakerOdd,
      expectedValuePercent: -100,
      isValue: false,
      edge: 0,
      kellyFraction: 0,
      confidenceTier: "NONE"
    };
  }

  const fairOdd = Math.round((1 / calculatedProb) * 100) / 100;
  const impliedMarketProb = 1 / bookmakerOdd;
  let noVigProb: number | undefined;
  let edgeNoVig: number | undefined;

  if (pairedOppositeOdd && pairedOppositeOdd > 1.01) {
    const sumImp = impliedMarketProb + 1 / pairedOppositeOdd;
    noVigProb = impliedMarketProb / sumImp;
    edgeNoVig = calculatedProb - noVigProb;
  }

  const edge = calculatedProb - impliedMarketProb;
  const ev = (calculatedProb * bookmakerOdd - 1) * 100;

  const fullKelly = (calculatedProb * bookmakerOdd - 1) / (bookmakerOdd - 1);
  const rawQuarterKelly = Math.max(0, (fullKelly / fractionalKellyDivider) * 100);
  const cappedKelly = ev >= 3.0 ? Math.min(3.0, rawQuarterKelly) : 0;

  let confidenceTier: "HIGH" | "MEDIUM" | "LOW" | "NONE" = "NONE";
  if (ev >= 8 && calculatedProb >= 0.55) {
    confidenceTier = "HIGH";
  } else if (ev >= 5 && calculatedProb >= 0.45) {
    confidenceTier = "MEDIUM";
  } else if (ev >= 3.0) {
    confidenceTier = "LOW";
  }

  return {
    outcome,
    calculatedProb: Math.round(calculatedProb * 1000) / 1000,
    fairOdd,
    bookmakerOdd,
    noVigProb: noVigProb !== undefined ? Math.round(noVigProb * 1000) / 1000 : undefined,
    edgeNoVig: edgeNoVig !== undefined ? Math.round(edgeNoVig * 1000) / 1000 : undefined,
    expectedValuePercent: Math.round(ev * 10) / 10,
    isValue: ev >= 3.0,
    edge: Math.round(edge * 1000) / 1000,
    kellyFraction: Math.round(cappedKelly * 10) / 10,
    confidenceTier
  };
}

export function calculateBrierScore(
  predictions: Array<{ forecastProb: number; occurred: boolean }>
): number {
  if (!predictions || predictions.length === 0) return 0;
  const sumSquaredDiff = predictions.reduce((acc, p) => {
    const actual = p.occurred ? 1 : 0;
    return acc + Math.pow(p.forecastProb - actual, 2);
  }, 0);
  return Math.round((sumSquaredDiff / predictions.length) * 10000) / 10000;
}

export function calculateLogLoss(
  predictions: Array<{ forecastProb: number; occurred: boolean }>
): number {
  if (!predictions || predictions.length === 0) return 0;
  const eps = 1e-15;
  const totalLoss = predictions.reduce((acc, p) => {
    const pBounded = Math.max(eps, Math.min(1 - eps, p.forecastProb));
    return acc - (p.occurred ? Math.log(pBounded) : Math.log(1 - pBounded));
  }, 0);
  return Math.round((totalLoss / predictions.length) * 1000) / 1000;
}
