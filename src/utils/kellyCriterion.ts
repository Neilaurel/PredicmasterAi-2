/**
 * Moteur de calcul du critère de Kelly fractionnaire (Fractional Kelly Criterion)
 * Utilisé pour le dimensionnement optimal des mises dans les paris sportifs à espérance positive (+EV).
 */

export interface KellyParams {
  probability: number; // Probabilité estimée par le modèle (0.0 à 1.0)
  odd: number;         // Cote bookmaker (ex: 2.10)
  bankroll: number;    // Solde disponible (ex: 1000 CFA ou 100 €)
  fraction?: number;   // Fraction de Kelly (Défaut: 0.25 pour Quarter Kelly, sécurité optimale)
  maxCapPercent?: number; // Plafond maximal de sécurité (ex: 3% max du capital)
}

export interface KellyResult {
  fullKellyFraction: number; // Fraction brute de Kelly
  optimalFraction: number;   // Fraction fractionnaire appliquée (ex: 1/4 Kelly)
  recommendedStakePercent: number; // Pourcentage recommandé de la bankroll (ex: 2.8%)
  recommendedStakeAmount: number;  // Montant exact en devise (ex: 28 CFA / €)
  expectedValuePercent: number;    // Espérance mathématique (EV % = (P * Cote - 1) * 100)
  isPositiveEV: boolean;           // True si l'edge est positif
  riskLevel: 'SECURE' | 'MODERATE' | 'SPECULATIVE' | 'NO_BET';
  reasoning: string;
}

export function calculateQuarterKelly({
  probability,
  odd,
  bankroll,
  fraction = 0.25,
  maxCapPercent = 3.0
}: KellyParams): KellyResult {
  // Validation des entrées
  if (probability <= 0 || probability >= 1 || odd <= 1.01 || bankroll <= 0) {
    return {
      fullKellyFraction: 0,
      optimalFraction: 0,
      recommendedStakePercent: 0,
      recommendedStakeAmount: 0,
      expectedValuePercent: 0,
      isPositiveEV: false,
      riskLevel: 'NO_BET',
      reasoning: 'Données insuffisantes ou cote non rentable.'
    };
  }

  const b = odd - 1; // Gain net par unité misée
  const p = probability;
  const q = 1 - p;

  // Formule de Kelly: f* = (b*p - q) / b
  const fullKelly = (b * p - q) / b;

  // Calcul de l'Expected Value (EV)
  const ev = (p * odd - 1) * 100;

  if (fullKelly <= 0 || ev < 3.0) {
    return {
      fullKellyFraction: 0,
      optimalFraction: 0,
      recommendedStakePercent: 0,
      recommendedStakeAmount: 0,
      expectedValuePercent: parseFloat(ev.toFixed(2)),
      isPositiveEV: false,
      riskLevel: 'NO_BET',
      reasoning: `Edge insuffisant (${ev.toFixed(1)}% EV < +3.0% requis). Pas de mise recommandée.`
    };
  }

  // Application de la fraction (ex: Quarter Kelly = 25% du Kelly plein)
  let fractionalStake = fullKelly * fraction;

  // Plafonnement de sécurité (ex: Max 5% du capital)
  const maxFraction = maxCapPercent / 100;
  if (fractionalStake > maxFraction) {
    fractionalStake = maxFraction;
  }

  const stakePercent = parseFloat((fractionalStake * 100).toFixed(2));
  const stakeAmount = Math.round(bankroll * fractionalStake * 100) / 100;

  let riskLevel: 'SECURE' | 'MODERATE' | 'SPECULATIVE' = 'MODERATE';
  if (stakePercent <= 1.5) riskLevel = 'SECURE';
  else if (stakePercent <= 3.5) riskLevel = 'MODERATE';
  else riskLevel = 'SPECULATIVE';

  return {
    fullKellyFraction: parseFloat(fullKelly.toFixed(4)),
    optimalFraction: parseFloat(fractionalStake.toFixed(4)),
    recommendedStakePercent: stakePercent,
    recommendedStakeAmount: stakeAmount,
    expectedValuePercent: parseFloat(ev.toFixed(2)),
    isPositiveEV: true,
    riskLevel,
    reasoning: `Avantage statistique de +${ev.toFixed(1)}% EV. Mise Quarter Kelly suggérée : ${stakePercent}% (${stakeAmount}).`
  };
}
