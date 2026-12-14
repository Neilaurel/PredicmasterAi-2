export type SelectedDistributionKind = 'poisson' | 'binomial' | 'negative_binomial';

export const DIXON_COLES_RHO_DEFAULT = -0.12;
export const EUROPEAN_MU_DOM_DEFAULT = 1.50;
export const EUROPEAN_MU_EXT_DEFAULT = 1.15;

// Population Variance (ddof = 0)
export const getVariancePopulation = (arr: number[]): number => {
  if (!arr || arr.length === 0) return 0;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  const sqDiffSum = arr.reduce((acc, val) => acc + (val - m) ** 2, 0);
  return sqDiffSum / arr.length;
};

// Unbiased Sample Variance with Bessel's correction (ddof = 1 for N >= 2)
export const getVarianceSample = (arr: number[]): number => {
  if (!arr || arr.length <= 1) return 0;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  const sqDiffSum = arr.reduce((acc, val) => acc + (val - m) ** 2, 0);
  return sqDiffSum / (arr.length - 1);
};

// Dixon-Coles Tau (τ) Correlation Function for low-scoring football matches (ρ = -0.12)
export const dixonColesTau = (
  x: number,
  y: number,
  lambda: number,
  mu: number,
  rho: number = DIXON_COLES_RHO_DEFAULT
): number => {
  let tau = 1.0;
  if (x === 0 && y === 0) {
    tau = 1 - (lambda * mu * rho);
  } else if (x === 1 && y === 0) {
    tau = 1 + (mu * rho);
  } else if (x === 0 && y === 1) {
    tau = 1 + (lambda * rho);
  } else if (x === 1 && y === 1) {
    tau = 1 - rho;
  }
  return Math.max(0, tau);
};

// Safe Fair Odd helper (prevents 0.00 or infinite odds)
export const calculateSafeFairOdd = (prob: number): number => {
  if (!prob || prob <= 0) return 999.0;
  const odd = 1 / prob;
  return Math.min(999.0, Math.round(odd * 100) / 100);
};

// Factorial helper with precomputed lookup cache for fast O(1) performance
const FACTORIAL_CACHE = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];
export const factorial = (n: number): number => {
  if (n < 0) return 1;
  if (n < FACTORIAL_CACHE.length) return FACTORIAL_CACHE[n];
  let res = FACTORIAL_CACHE[FACTORIAL_CACHE.length - 1];
  for (let i = FACTORIAL_CACHE.length; i <= n; i++) res *= i;
  return res;
};

// Poisson PMF: P(X=k) = exp(-lambda) * lambda^k / k!
export const poissonPMF = (k: number, lambda: number): number => {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return Math.exp(-lambda) * Math.pow(lambda, k) / factorial(k);
};

// Binomial PMF: P(X=k) = C(n, k) * p^k * (1-p)^(n-k)
export const binomialPMF = (k: number, n: number, p: number): number => {
  if (k < 0 || k > n || n <= 0) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  let coeff = 1;
  for (let i = 1; i <= k; i++) {
    coeff *= (n - i + 1) / i;
  }
  return coeff * Math.pow(p, k) * Math.pow(1 - p, n - k);
};

// Negative Binomial PMF: P(X=k) = C(k+r-1, k) * (1-p)^k * p^r
export const negativeBinomialPMF = (k: number, r: number, p: number): number => {
  if (k < 0) return 0;
  if (r <= 0 || p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === 0 ? 1 : 0;
  if (k === 0) return Math.pow(p, r);
  let coeff = 1;
  for (let i = 1; i <= k; i++) {
    coeff *= (r + i - 1) / i;
  }
  return coeff * Math.pow(1 - p, k) * Math.pow(p, r);
};

// Dispersion Index ID = sigma^2 / lambda
export const calculateDispersionIndex = (mean: number, variance: number): number => {
  if (!mean || mean <= 0) return 1.0;
  return Math.max(0, variance / mean);
};

// Distribution selection via Dispersion Index (ID):
// 0.85 <= ID <= 1.15 -> Poisson
// ID < 0.85 -> Binomial B(n, p)
// ID > 1.15 -> Negative Binomial NB(r, p)
export const selectDistributionByDispersion = (lambda: number, variance: number): SelectedDistributionKind => {
  if (!lambda || lambda <= 0) return 'poisson';
  const id = calculateDispersionIndex(lambda, variance);
  if (id < 0.85) return 'binomial';
  if (id > 1.15) return 'negative_binomial';
  return 'poisson';
};

// Backward-compatible distribution selector helper
export const selectDistribution = (mean: number, variance: number): 'poisson' | 'negative_binomial' => {
  const dist = selectDistributionByDispersion(mean, variance);
  return dist === 'negative_binomial' ? 'negative_binomial' : 'poisson';
};

// Generalized PMF selector supporting Poisson, Binomial (under-dispersion) & Negative Binomial (over-dispersion)
export const getTheoreticalPMF = (
  k: number,
  mean: number,
  variance: number,
  distribution: SelectedDistributionKind,
  maxObserved: number = 0
): number => {
  if (mean <= 0) return k === 0 ? 1 : 0;
  const id = calculateDispersionIndex(mean, variance);

  if (distribution === 'binomial') {
    const p = Math.max(0.02, Math.min(0.98, 1 - id));
    const n = Math.max(Math.round(mean / p), maxObserved, 1);
    return binomialPMF(k, n, p);
  }

  if (distribution === 'negative_binomial') {
    if (id <= 1.0001) return poissonPMF(k, mean);
    const r = Math.max(0.05, mean / (id - 1));
    const p = r / (r + mean);
    return negativeBinomialPMF(k, r, p);
  }

  return poissonPMF(k, mean);
};
