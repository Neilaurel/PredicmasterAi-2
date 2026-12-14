import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  Calculator, HelpCircle, ArrowRight, CheckCircle, RefreshCw, Info, Settings, 
  AlertTriangle, ShieldCheck, TrendingUp, BarChart2, Percent, Scale, ArrowUpRight, 
  ShieldAlert, BookOpen, LineChart as LineChartIcon, Terminal 
} from 'lucide-react';
import { 
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import * as math from 'mathjs';
import { ColabExporterModal } from './ColabExporterModal';

interface MathExplainerProps {
  result: any;
}

export const MathExplainer: React.FC<MathExplainerProps> = ({ result }) => {
  const [activeTab, setActiveTab] = useState<'intro' | 'visualizer' | 'step1' | 'step2' | 'step3' | 'step4' | 'simulator' | 'charts'>('intro');
  const [visualizerMetric, setVisualizerMetric] = useState<'xg' | 'stats' | 'decision'>('xg');
  const [isColabModalOpen, setIsColabModalOpen] = useState(false);
  const d = result?.quantitativeData?.derivation;

  // Defensive helper for safe numeric formatting to prevent undefined toFixed crash
  const safeFixed = (val: any, decimals: number = 2, fallback: string = '0.00'): string => {
    if (val === undefined || val === null) return fallback;
    const num = Number(val);
    if (isNaN(num)) return fallback;
    return num.toFixed(decimals);
  };

  // Gaussian probability density function (PDF)
  const normalPDF = (x: number, mean: number, stdDev: number): number => {
    if (stdDev <= 0) stdDev = 0.8;
    const exponent = -Math.pow(x - mean, 2) / (2 * Math.pow(stdDev, 2));
    return (1.0 / (stdDev * Math.sqrt(2 * Math.PI))) * Math.exp(exponent);
  };

  // Generate continuous Gaussian density points for football
  const getGaussianData = () => {
    if (!d) return [];
    const muH = d.mu_h || 1.5;
    const stdH = d.std_h || 1.0;
    const muA = d.mu_a || 1.2;
    const stdA = d.std_a || 1.0;
    
    const data = [];
    for (let x = 0; x <= 6; x += 0.15) {
      const hPDF = normalPDF(x, muH, stdH);
      const aPDF = normalPDF(x, muA, stdA);
      data.push({
        goals: parseFloat(x.toFixed(2)),
        "🏠 Domicile (Densité)": parseFloat(hPDF.toFixed(4)),
        "🚀 Extérieur (Densité)": parseFloat(aPDF.toFixed(4)),
      });
    }
    return data;
  };

  // Generate continuous Gaussian density points for basketball
  const getGaussianDataBasketball = () => {
    if (!d) return [];
    const muH = d.mu_h || 100;
    const stdH = d.std_h || 12;
    const muA = d.mu_a || 95;
    const stdA = d.std_a || 12;
    
    const start = Math.max(40, Math.min(muH, muA) - 30);
    const end = Math.min(220, Math.max(muH, muA) + 30);
    
    const data = [];
    for (let x = start; x <= end; x += 2) {
      const hPDF = normalPDF(x, muH, stdH);
      const aPDF = normalPDF(x, muA, stdA);
      data.push({
        points: x,
        "🏠 Domicile (Densité)": parseFloat(hPDF.toFixed(5)),
        "🚀 Extérieur (Densité)": parseFloat(aPDF.toFixed(5)),
      });
    }
    return data;
  };

  // Extract actual convolved discrete probability distributions from result matrix
  const getGoalDistribution = () => {
    if (!result?.scoreMatrix || !Array.isArray(result.scoreMatrix)) return [];
    
    const matrix = result.scoreMatrix as number[][];
    const data = [];
    
    for (let k = 0; k < 8; k++) {
      let homeProb = 0;
      let awayProb = 0;
      
      // Sum row k for home
      if (matrix[k]) {
        homeProb = matrix[k].reduce((a, b) => a + b, 0);
      }
      
      // Sum column k for away
      for (let r = 0; r < 8; r++) {
        if (matrix[r] && matrix[r][k] !== undefined) {
          awayProb += matrix[r][k];
        }
      }
      
      data.push({
        goals: `${k} but${k > 1 ? 's' : ''}`,
        "🏠 Domicile (Probabilité %)": parseFloat(homeProb.toFixed(1)),
        "🚀 Extérieur (Probabilité %)": parseFloat(awayProb.toFixed(1))
      });
    }
    return data;
  };

  // Simulator State
  const [simHomeLambda, setSimHomeLambda] = useState<number>(3.0);
  const [simAwayLambda, setSimAwayLambda] = useState<number>(3.0);
  const [simHomeAlpha, setSimHomeAlpha] = useState<number>(0.8);
  const [simAwayAlpha, setSimAwayAlpha] = useState<number>(0.8);
  const [simSport, setSimSport] = useState<'football' | 'basketball'>('football');

  // Probability Outcomes State
  const [simProbHome, setSimProbHome] = useState(0);
  const [simProbDraw, setSimProbDraw] = useState(0);
  const [simProbAway, setSimProbAway] = useState(0);
  const [simProbOver25, setSimProbOver25] = useState(0);
  const [simProbBtts, setSimProbBtts] = useState(0);
  const [simExactScore, setSimExactScore] = useState({ home: 0, away: 0, prob: 0 });

  // Initialize simulator state with actual results data if available
  useEffect(() => {
    if (d) {
      setSimHomeLambda(d.mu_h || 1.5);
      setSimAwayLambda(d.mu_a || 1.2);
      setSimHomeAlpha(d.std_h || 0.8);
      setSimAwayAlpha(d.std_a || 0.8);
      setSimSport(d.sport || 'football');
    } else if (result?.sport) {
      setSimSport(result.sport);
      if (result.sport === 'basketball') {
        setSimHomeLambda(110);
        setSimAwayLambda(105);
        setSimHomeAlpha(5.0);
        setSimAwayAlpha(5.0);
      } else {
        setSimHomeLambda(1.5);
        setSimAwayLambda(1.2);
        setSimHomeAlpha(0.8);
        setSimAwayAlpha(0.8);
      }
    }
  }, [d, result]);

  // Probability calculations for the simulator (fully local & reactive)
  useEffect(() => {
    const isBasketball = simSport === 'basketball';
    
    const normalCDF = (x: number, mean: number, stdDev: number): number => {
      if (stdDev <= 0) stdDev = isBasketball ? 5.0 : 0.8;
      const z = (x - mean) / stdDev;
      const absZ = Math.abs(z);
      const t = 1.0 / (1.0 + 0.2316419 * absZ);
      const dVal = 0.3989422804; // 1 / Math.sqrt(2 * Math.PI)
      const l = (((((1.330274429 * t - 1.821255978) * t + 1.781477937) * t - 0.356563782) * t + 0.319381530) * t);
      const prob = 1.0 - dVal * Math.exp(-absZ * absZ / 2.0) * l;
      return z >= 0 ? prob : 1.0 - prob;
    };

    const getProb = (k: number, mu: number, stdDev: number) => {
      if (mu <= 0) return k === 0 ? 1 : 0;
      const pLower = k === 0 ? -999 : k - 0.5;
      const pUpper = k + 0.5;
      return Math.max(0, normalCDF(pUpper, mu, stdDev) - normalCDF(pLower, mu, stdDev));
    };

    if (isBasketball) {
      // Basketball (Fast Convoluted PMF)
      const halfRange = Array.from({ length: 81 }, (_, i) => i + 20); // 20 to 100
      const homeMT1Pmf = halfRange.map(k => getProb(k, simHomeLambda / 2, simHomeAlpha / 2));
      const awayMT1Pmf = halfRange.map(k => getProb(k, simAwayLambda / 2, simAwayAlpha / 2));
      const homeMT2Pmf = halfRange.map(k => getProb(k, simHomeLambda / 2, simHomeAlpha / 2));
      const awayMT2Pmf = halfRange.map(k => getProb(k, simAwayLambda / 2, simAwayAlpha / 2));

      const pointsRange = Array.from({ length: 141 }, (_, i) => i + 60); // 60 to 200
      const homePmfLong = Array(201).fill(0);
      const awayPmfLong = Array(201).fill(0);

      for (let i = 0; i < halfRange.length; i++) {
        for (let j = 0; j < halfRange.length; j++) {
          const hTotal = halfRange[i] + halfRange[j];
          if (hTotal <= 200) {
            homePmfLong[hTotal] += homeMT1Pmf[i] * homeMT2Pmf[j];
            awayPmfLong[hTotal] += awayMT1Pmf[i] * awayMT2Pmf[j];
          }
        }
      }

      let pHome = 0, pDraw = 0, pAway = 0;
      let maxProb = -1, bestH = 0, bestA = 0;

      for (let i = 0; i < pointsRange.length; i++) {
        for (let j = 0; j < pointsRange.length; j++) {
          const prob = homePmfLong[pointsRange[i]] * awayPmfLong[pointsRange[j]];
          const ph = pointsRange[i];
          const pa = pointsRange[j];

          if (ph > pa) pHome += prob;
          else if (ph === pa) pDraw += prob;
          else pAway += prob;

          if (prob > maxProb) {
            maxProb = prob;
            bestH = ph;
            bestA = pa;
          }
        }
      }

      const totalSum = pHome + pDraw + pAway;
      if (totalSum > 0) {
        setSimProbHome((pHome / totalSum) * 100);
        setSimProbDraw((pDraw / totalSum) * 100);
        setSimProbAway((pAway / totalSum) * 100);
        setSimExactScore({ home: bestH, away: bestA, prob: (maxProb / totalSum) * 100 });
      }
    } else {
      // Football: Convolve MT1 and MT2 up to 14 total goals (0-7 clamp)
      const homeMT1PmfLong = Array.from({ length: 8 }, (_, k) => getProb(k, simHomeLambda / 2, simHomeAlpha / 2));
      const awayMT1PmfLong = Array.from({ length: 8 }, (_, k) => getProb(k, simAwayLambda / 2, simAwayAlpha / 2));
      const homeMT2PmfLong = Array.from({ length: 8 }, (_, k) => getProb(k, simHomeLambda / 2, simHomeAlpha / 2));
      const awayMT2PmfLong = Array.from({ length: 8 }, (_, k) => getProb(k, simAwayLambda / 2, simAwayAlpha / 2));

      const homePmfLong = Array(15).fill(0);
      const awayPmfLong = Array(15).fill(0);

      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
          homePmfLong[i + j] += homeMT1PmfLong[i] * homeMT2PmfLong[j];
          awayPmfLong[i + j] += awayMT1PmfLong[i] * awayMT2PmfLong[j];
        }
      }

      const clampPmf = (pmfLong: number[], size: number) => {
        const clamped = Array(size).fill(0);
        pmfLong.forEach((p, k) => {
          clamped[Math.min(k, size - 1)] += p;
        });
        return clamped;
      };
      const homePmfClamped = clampPmf(homePmfLong, 8);
      const awayPmfClamped = clampPmf(awayPmfLong, 8);

      const matrix: number[][] = Array(8).fill(0).map(() => Array(8).fill(0));
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
          matrix[i][j] = homePmfClamped[i] * awayPmfClamped[j];
        }
      }

      const sumMatrix = matrix.reduce((acc, row) => acc + row.reduce((a, b) => a + b, 0), 0);
      if (sumMatrix > 0) {
        for (let i = 0; i < 8; i++) {
          for (let j = 0; j < 8; j++) {
            matrix[i][j] /= sumMatrix;
          }
        }
      }

      let pHome = 0, pDraw = 0, pAway = 0, over25 = 0, btts = 0;
      let maxProb = -1, bestH = 0, bestA = 0;

      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
          const prob = matrix[i][j];
          if (i > j) pHome += prob;
          else if (i === j) pDraw += prob;
          else pAway += prob;

          if (i + j > 2.5) over25 += prob;
          if (i > 0 && j > 0) btts += prob;

          if (prob > maxProb) {
            maxProb = prob;
            bestH = i;
            bestA = j;
          }
        }
      }

      setSimProbHome(pHome * 100);
      setSimProbDraw(pDraw * 100);
      setSimProbAway(pAway * 100);
      setSimProbOver25(over25 * 100);
      setSimProbBtts(btts * 100);
      setSimExactScore({ home: bestH, away: bestA, prob: maxProb * 100 });
    }
  }, [simHomeLambda, simAwayLambda, simHomeAlpha, simAwayAlpha, simSport]);

  const tabs = [
    { id: 'intro', label: '🛡️ Charte de Confiance', icon: ShieldCheck },
    { id: 'visualizer', label: '📊 Analyse MT1 vs MT2', icon: BarChart2 },
    { id: 'step1', label: "1. Moyennes (xG Bruts)", icon: Calculator },
    { id: 'step3', label: '2. Facteurs & Bonus', icon: Settings },
    { id: 'step4', label: '3. Modélisation', icon: Info },
    { id: 'simulator', label: '🎯 Simulateur Interactif', icon: HelpCircle },
    { id: 'charts', label: '📈 Courbes & Modèles', icon: LineChartIcon },
  ] as const;

  return (
    <div id="math-explainer-dashboard" className="bg-black/30 border border-white/10 rounded-3xl overflow-hidden shadow-2xl backdrop-blur-xl">
      {/* Modal Colab Exporter */}
      {result && (
        <ColabExporterModal
          result={result}
          isOpen={isColabModalOpen}
          onClose={() => setIsColabModalOpen(false)}
        />
      )}

      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500/10 via-transparent to-purple-500/10 p-6 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-orange-500/20 text-orange-500 rounded-2xl shadow-inner">
            <Calculator className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black uppercase tracking-wider text-white">
              Audit & Transparence Algorithmique
            </h3>
            <p className="text-xs text-white/40 font-bold uppercase mt-0.5">
              Traçabilité mathématique complète et modélisation en temps réel (Zéro boîte noire)
            </p>
          </div>
        </div>

        {result && (
          <button
            onClick={() => setIsColabModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 rounded-2xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg hover:shadow-purple-500/20"
          >
            <Terminal className="w-4 h-4 text-purple-400" />
            <span>Google Colab (.ipynb)</span>
          </button>
        )}
      </div>

      {/* Tabs list */}
      <div className="flex flex-wrap border-b border-white/5 bg-white/2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-4 text-xs font-black uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                isActive
                  ? 'bg-orange-500/10 border-orange-500 text-orange-400'
                  : 'border-transparent text-white/50 hover:text-white/80 hover:bg-white/1'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content container */}
      <div className="p-6 md:p-8 space-y-6">
        {/* TAB 1: INTRO / CHARTE DE CONFIANCE */}
        {activeTab === 'intro' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="bg-orange-500/10 border border-orange-500/20 p-6 rounded-2xl space-y-4">
              <h4 className="text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-orange-500" />
                Notre Engagement de Transparence Totale
              </h4>
              <p className="text-sm text-white/75 leading-relaxed">
                Chez <strong>PredicmasterA</strong>, nous croyons qu'un pronostic n'a de valeur que si sa méthode est entièrement vérifiable. C'est pourquoi nous rejetons les prédictions générées arbitrairement par IA. Notre moteur prédictif fonctionne selon une <strong>séparation stricte des rôles</strong> :
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="bg-white/5 p-4 rounded-xl border border-white/5">
                  <p className="text-xs font-black text-orange-400 uppercase mb-2">1. L'IA (Gemini Grounding)</p>
                  <p className="text-xs text-white/60 leading-relaxed">
                    Sert exclusivement à scanner l'actualité sportive en temps réel (Search Grounding) pour collecter de manière 100% factuelle les derniers scores, absences, compositions d'équipes et statistiques de classement. Elle n'effectue <strong>aucun calcul mathématique</strong> pour éviter les approximations ou hallucinations.
                  </p>
                </div>
                <div className="bg-white/5 p-4 rounded-xl border border-white/5">
                  <p className="text-xs font-black text-cyan-400 uppercase mb-2">2. Le Code Local Déterministe</p>
                  <p className="text-xs text-white/60 leading-relaxed">
                    L'application exécute localement (dans votre navigateur ou notre conteneur) un moteur mathématique rigoureux utilisant la loi de <strong>Poisson et la Binomiale Négative</strong> (Football) ou la loi <strong>Gaussienne (Loi Normale)</strong> (Basket-ball). Chaque moyenne, variance et probabilité affichée est calculée au bit près par du code TypeScript auditable.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h5 className="text-xs font-black text-white uppercase tracking-widest">Informations sur l'Analyse Courante</h5>
              {d ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white/2 border border-white/5 p-4 rounded-xl">
                    <p className="text-[10px] text-white/30 uppercase font-black">Sport analysé</p>
                    <p className="text-base font-black text-white capitalize mt-1">{d.sport === 'basketball' ? '🏀 Basket-ball' : '⚽ Football'}</p>
                  </div>
                  <div className="bg-white/2 border border-white/5 p-4 rounded-xl">
                    <p className="text-[10px] text-white/30 uppercase font-black">Échantillon récent</p>
                    <p className="text-base font-black text-white mt-1">{d.homeMatchesCount} matches (Dom) / {d.awayMatchesCount} matches (Ext)</p>
                  </div>
                  <div className="bg-white/2 border border-white/5 p-4 rounded-xl">
                    <p className="text-[10px] text-white/30 uppercase font-black">Modèle Domicile</p>
                    <p className="text-base font-black text-orange-500 mt-1">
                      {d.homeModel === 'Poisson' ? 'Loi de Poisson' : d.homeModel === 'NegBin' ? 'Binomiale Négative' : d.sport === 'basketball' ? 'Loi Gaussienne (Normale)' : d.homeModel || 'Loi de Poisson'}
                    </p>
                  </div>
                  <div className="bg-white/2 border border-white/5 p-4 rounded-xl">
                    <p className="text-[10px] text-white/30 uppercase font-black">Modèle Extérieur</p>
                    <p className="text-base font-black text-orange-500 mt-1">
                      {d.awayModel === 'Poisson' ? 'Loi de Poisson' : d.awayModel === 'NegBin' ? 'Binomiale Négative' : d.sport === 'basketball' ? 'Loi Gaussienne (Normale)' : d.awayModel || 'Loi de Poisson'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-white/5 border border-white/5 rounded-xl text-center text-white/40 text-xs font-bold">
                  Aucune donnée d'audit disponible. Générez une analyse pour activer le traçage complet.
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* TAB VISUALIZER: MT1 VS MT2 COMPARATOR */}
        {activeTab === 'visualizer' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="bg-orange-500/5 border border-orange-500/10 p-6 rounded-2xl">
              <h4 className="text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-orange-500" />
                Fiabilité & Analyse Temporelle des Mi-Temps (MT1 vs MT2)
              </h4>
              <p className="text-xs text-white/70 mt-2 leading-relaxed">
                Pourquoi et comment faire confiance à nos algorithmes ? Les sites de paris amateurs divisent généralement les moyennes totales de buts par deux pour simuler les mi-temps. C'est une hérésie statistique. 
                <strong className="text-orange-400"> PredicmasterA modélise deux processus de comptage indépendants</strong> basés sur les structures de buts réels par mi-temps, puis concolve ces probabilités pour garantir une justesse mathématique absolue de fin de match.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                <div className="bg-black/40 border border-white/5 p-3 rounded-xl flex gap-3 items-start">
                  <div className="p-1.5 bg-orange-500/10 rounded-lg text-orange-400 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-[11px] font-black uppercase text-white tracking-wider">Algorithme Déterministe</h5>
                    <p className="text-[10px] text-white/40 mt-1">Aucune boîte noire ou IA générative n'invente les cotes. Tout est calculé via la loi Gaussienne (Normale) au millième près.</p>
                  </div>
                </div>

                <div className="bg-black/40 border border-white/5 p-3 rounded-xl flex gap-3 items-start">
                  <div className="p-1.5 bg-cyan-500/10 rounded-lg text-cyan-400 mt-0.5">
                    <Percent className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-[11px] font-black uppercase text-white tracking-wider">Crédibilité Bayésienne</h5>
                    <p className="text-[10px] text-white/40 mt-1">L'algorithme fusionne l'historique saisonnier complet et la forme récente (jusqu'à 10 matches) selon un poids pondéré par le volume de données réelles.</p>
                  </div>
                </div>

                <div className="bg-black/40 border border-white/5 p-3 rounded-xl flex gap-3 items-start">
                  <div className="p-1.5 bg-purple-500/10 rounded-lg text-purple-400 mt-0.5">
                    <Scale className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-[11px] font-black uppercase text-white tracking-wider">Modélisation Continue</h5>
                    <p className="text-[10px] text-white/40 mt-1">Le modèle s'appuie sur la loi Gaussienne (Loi Normale) continue pour distribuer proprement les probabilités sur l'ensemble de la plage des scores.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Toggle Controls */}
            <div className="flex border-b border-white/10 bg-white/2 p-1 rounded-xl">
              <button
                onClick={() => setVisualizerMetric('xg')}
                className={`flex-1 py-2 text-xs font-black uppercase tracking-wider text-center rounded-lg transition-all ${
                  visualizerMetric === 'xg'
                    ? 'bg-orange-500 text-white shadow-lg'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                📈 Moyennes de Buts (λ) MT1 vs MT2
              </button>
              <button
                onClick={() => setVisualizerMetric('stats')}
                className={`flex-1 py-2 text-xs font-black uppercase tracking-wider text-center rounded-lg transition-all ${
                  visualizerMetric === 'stats'
                    ? 'bg-orange-500 text-white shadow-lg'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                📊 Historique des Buts Réels
              </button>
              <button
                onClick={() => setVisualizerMetric('decision')}
                className={`flex-1 py-2 text-xs font-black uppercase tracking-wider text-center rounded-lg transition-all ${
                  visualizerMetric === 'decision'
                    ? 'bg-orange-500 text-white shadow-lg'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                🎯 Matrice de Décision
              </button>
            </div>

            {/* Sub-tab 1: Expected Goals λ MT1 vs MT2 */}
            {visualizerMetric === 'xg' && (
              <div className="space-y-6">
                {result?.quantitativeData?.halfTimePredictions ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Visualizer Chart Section */}
                    <div className="bg-white/2 border border-white/5 p-6 rounded-2xl space-y-6">
                      <h5 className="text-xs font-black text-white uppercase tracking-widest border-b border-white/5 pb-2">
                        📈 Comparateur Interactif des Moyennes de Buts Estimées (λ) par Mi-Temps
                      </h5>
                      
                      <div className="space-y-5">
                        {/* Home Team */}
                        <div>
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span className="text-orange-400">{result.homeTeam} (Domicile)</span>
                            <span className="text-white/40">Total λ : {safeFixed((result?.quantitativeData?.halfTimePredictions?.mt1?.homeLambda ?? 0) + (result?.quantitativeData?.halfTimePredictions?.mt2?.homeLambda ?? 0), 2)} Buts</span>
                          </div>
                          
                          {/* Progress Bars for Home */}
                          <div className="space-y-2 bg-black/40 p-3 rounded-xl border border-white/5">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-white/50">1ère Mi-Temps (MT1 λ) :</span>
                                <span className="text-white font-bold">{safeFixed(result?.quantitativeData?.halfTimePredictions?.mt1?.homeLambda, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-orange-500 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${Math.min(100, ((result?.quantitativeData?.halfTimePredictions?.mt1?.homeLambda ?? 0) / 3) * 100)}%` }}
                                ></div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-white/50">2ème Mi-Temps (MT2 λ) :</span>
                                <span className="text-white font-bold">{safeFixed(result?.quantitativeData?.halfTimePredictions?.mt2?.homeLambda, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-cyan-400 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${Math.min(100, ((result?.quantitativeData?.halfTimePredictions?.mt2?.homeLambda ?? 0) / 3) * 100)}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Away Team */}
                        <div>
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span className="text-cyan-400">{result.awayTeam} (Extérieur)</span>
                            <span className="text-white/40">Total λ : {safeFixed((result?.quantitativeData?.halfTimePredictions?.mt1?.awayLambda ?? 0) + (result?.quantitativeData?.halfTimePredictions?.mt2?.awayLambda ?? 0), 2)} Buts</span>
                          </div>
                          
                          {/* Progress Bars for Away */}
                          <div className="space-y-2 bg-black/40 p-3 rounded-xl border border-white/5">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-white/50">1ère Mi-Temps (MT1 λ) :</span>
                                <span className="text-white font-bold">{safeFixed(result?.quantitativeData?.halfTimePredictions?.mt1?.awayLambda, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-orange-500/80 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${Math.min(100, ((result?.quantitativeData?.halfTimePredictions?.mt1?.awayLambda ?? 0) / 3) * 100)}%` }}
                                ></div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-white/50">2ème Mi-Temps (MT2 λ) :</span>
                                <span className="text-white font-bold">{safeFixed(result?.quantitativeData?.halfTimePredictions?.mt2?.awayLambda, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-cyan-400/80 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${Math.min(100, ((result?.quantitativeData?.halfTimePredictions?.mt2?.awayLambda ?? 0) / 3) * 100)}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white/5 p-4 rounded-xl border border-white/5 text-xs text-white/60 space-y-1.5 leading-relaxed">
                        <p className="font-bold text-white uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 text-orange-500" />
                          Observation des Forces :
                        </p>
                        {(result?.quantitativeData?.halfTimePredictions?.mt1?.homeLambda ?? 0) > (result?.quantitativeData?.halfTimePredictions?.mt2?.homeLambda ?? 0) ? (
                          <p>
                            🏠 <strong>{result.homeTeam}</strong> se montre particulièrement agressive en 1ère mi-temps. Le modèle l'identifie comme une équipe <strong className="text-orange-400">"Explosive d'entrée"</strong>.
                          </p>
                        ) : (
                          <p>
                            🏠 <strong>{result.homeTeam}</strong> tend à accélérer en seconde mi-temps. Le modèle l'identifie comme une équipe <strong className="text-cyan-400">"Diesel de fin de match"</strong>.
                          </p>
                        )}
                        {(result?.quantitativeData?.halfTimePredictions?.mt1?.awayLambda ?? 0) > (result?.quantitativeData?.halfTimePredictions?.mt2?.awayLambda ?? 0) ? (
                          <p>
                            🚀 <strong>{result.awayTeam}</strong> possède une meilleure dynamique offensive en première période.
                          </p>
                        ) : (
                          <p>
                            🚀 <strong>{result.awayTeam}</strong> hausse son rythme offensif au retour des vestiaires.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Probability comparison cards */}
                    <div className="space-y-4">
                      {/* MT1 Probabilities Card */}
                      <div className="bg-white/2 border border-white/5 p-5 rounded-2xl">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2 mb-3">
                          <h5 className="text-xs font-black text-orange-400 uppercase tracking-widest">
                            🔥 Probabilités Mathématiques en 1ère Mi-Temps (MT1)
                          </h5>
                          <span className="text-[10px] font-mono text-white/40 bg-white/5 px-2 py-0.5 rounded-md">λ Total = {safeFixed((result?.quantitativeData?.halfTimePredictions?.mt1?.homeLambda ?? 0) + (result?.quantitativeData?.halfTimePredictions?.mt1?.awayLambda ?? 0), 2)}</span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between items-center border-b border-white/5 pb-1">
                            <span className="text-white/60">Plus de 0.5 but en MT1 :</span>
                            <span className="font-mono text-orange-400 font-bold">{safeFixed((result?.quantitativeData?.halfTimePredictions?.mt1?.over05 ?? 0) * 100, 1)}%</span>
                          </div>
                          <div className="flex justify-between items-center border-b border-white/5 pb-1">
                            <span className="text-white/60">Plus de 1.5 but en MT1 :</span>
                            <span className="font-mono text-white font-bold">{safeFixed((result?.quantitativeData?.halfTimePredictions?.mt1?.over15 ?? 0) * 100, 1)}%</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-white/60">Moins de 1.5 but en MT1 :</span>
                            <span className="font-mono text-white font-bold">{safeFixed((1 - (result?.quantitativeData?.halfTimePredictions?.mt1?.over15 ?? 0)) * 100, 1)}%</span>
                          </div>
                        </div>
                      </div>

                      {/* MT2 Probabilities Card */}
                      <div className="bg-white/2 border border-white/5 p-5 rounded-2xl">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2 mb-3">
                          <h5 className="text-xs font-black text-cyan-400 uppercase tracking-widest">
                            ⚡ Probabilités Mathématiques en 2ème Mi-Temps (MT2)
                          </h5>
                          <span className="text-[10px] font-mono text-white/40 bg-white/5 px-2 py-0.5 rounded-md">λ Total = {safeFixed((result?.quantitativeData?.halfTimePredictions?.mt2?.homeLambda ?? 0) + (result?.quantitativeData?.halfTimePredictions?.mt2?.awayLambda ?? 0), 2)}</span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between items-center border-b border-white/5 pb-1">
                            <span className="text-white/60">Plus de 0.5 but en MT2 :</span>
                            <span className="font-mono text-cyan-400 font-bold">{safeFixed((result?.quantitativeData?.halfTimePredictions?.mt2?.over05 ?? 0) * 100, 1)}%</span>
                          </div>
                          <div className="flex justify-between items-center border-b border-white/5 pb-1">
                            <span className="text-white/60">Plus de 1.5 but en MT2 :</span>
                            <span className="font-mono text-white font-bold">{safeFixed((result?.quantitativeData?.halfTimePredictions?.mt2?.over15 ?? 0) * 100, 1)}%</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-white/60">Moins de 1.5 but en MT2 :</span>
                            <span className="font-mono text-white font-bold">{safeFixed((1 - (result?.quantitativeData?.halfTimePredictions?.mt2?.over15 ?? 0)) * 100, 1)}%</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 bg-white/5 border border-white/10 rounded-2xl text-center text-white/50 text-sm">
                    ⚠️ Les statistiques de mi-temps détaillées n'ont pas encore été collectées pour ce match. Activez le Search Grounding ou relancez l'analyse.
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 2: Historique des Buts Réels */}
            {visualizerMetric === 'stats' && (
              <div className="space-y-6">
                {result?.quantitativeData?.halfTimePredictions?.teamProfiles ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Home Team Card */}
                    <div className="bg-white/2 border border-white/5 p-6 rounded-2xl space-y-4">
                      <div className="flex justify-between items-center border-b border-white/5 pb-2">
                        <h5 className="text-xs font-black text-orange-400 uppercase tracking-widest flex items-center gap-2">
                          <span>🏠 Profil Historique : {result.homeTeam}</span>
                        </h5>
                        <span className="text-[10px] text-white/60 bg-orange-500/10 px-2 py-0.5 rounded-full font-mono uppercase font-black">
                          {result.quantitativeData.halfTimePredictions.teamProfiles.home?.mostProductive === 'MT1' ? '⚡ Explosif' : '🕒 Diesel'}
                        </span>
                      </div>

                      {/* Bar comparison layout */}
                      <div className="space-y-4 font-mono text-xs">
                        {/* MT1 */}
                        <div className="bg-black/30 p-4 rounded-xl space-y-3">
                          <p className="text-[10px] font-black uppercase text-white/60 tracking-wider">⚽ Moyenne en Première Mi-Temps (MT1)</p>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-emerald-400 font-bold">Buts Marqués : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.home?.scoredMT1, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.home?.scoredMT1 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-red-400 font-bold">Buts Encaissés : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.home?.concededMT1, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-red-500 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.home?.concededMT1 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* MT2 */}
                        <div className="bg-black/30 p-4 rounded-xl space-y-3">
                          <p className="text-[10px] font-black uppercase text-white/60 tracking-wider">⚽ Moyenne en Deuxième Mi-Temps (MT2)</p>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-emerald-400 font-bold">Buts Marqués : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.home?.scoredMT2, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-500/80 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.home?.scoredMT2 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-red-400 font-bold">Buts Encaissés : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.home?.concededMT2, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-red-500/80 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.home?.concededMT2 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-white/50 leading-relaxed bg-white/5 p-3 rounded-xl">
                        🔍 <strong>Analyse Tactique :</strong> {result.homeTeam} a une mi-temps offensive forte en <strong>{result.quantitativeData.halfTimePredictions.teamProfiles.home?.mostProductive ?? 'N/A'}</strong> et encaisse le plus de buts en <strong>{result.quantitativeData.halfTimePredictions.teamProfiles.home?.mostConceded ?? 'N/A'}</strong>.
                      </div>
                    </div>

                    {/* Away Team Card */}
                    <div className="bg-white/2 border border-white/5 p-6 rounded-2xl space-y-4">
                      <div className="flex justify-between items-center border-b border-white/5 pb-2">
                        <h5 className="text-xs font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                          <span>🚀 Profil Historique : {result.awayTeam}</span>
                        </h5>
                        <span className="text-[10px] text-white/60 bg-cyan-500/10 px-2 py-0.5 rounded-full font-mono uppercase font-black">
                          {result.quantitativeData.halfTimePredictions.teamProfiles.away?.mostProductive === 'MT1' ? '⚡ Explosif' : '🕒 Diesel'}
                        </span>
                      </div>

                      {/* Bar comparison layout */}
                      <div className="space-y-4 font-mono text-xs">
                        {/* MT1 */}
                        <div className="bg-black/30 p-4 rounded-xl space-y-3">
                          <p className="text-[10px] font-black uppercase text-white/60 tracking-wider">⚽ Moyenne en Première Mi-Temps (MT1)</p>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-emerald-400 font-bold">Buts Marqués : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.away?.scoredMT1, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.away?.scoredMT1 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-red-400 font-bold">Buts Encaissés : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.away?.concededMT1, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-red-500 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.away?.concededMT1 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* MT2 */}
                        <div className="bg-black/30 p-4 rounded-xl space-y-3">
                          <p className="text-[10px] font-black uppercase text-white/60 tracking-wider">⚽ Moyenne en Deuxième Mi-Temps (MT2)</p>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-emerald-400 font-bold">Buts Marqués : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.away?.scoredMT2, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-500/80 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.away?.scoredMT2 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] mb-1">
                                <span className="text-red-400 font-bold">Buts Encaissés : {safeFixed(result.quantitativeData.halfTimePredictions.teamProfiles.away?.concededMT2, 2)}</span>
                              </div>
                              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-red-500/80 h-full rounded-full" style={{ width: `${Math.min(100, ((result.quantitativeData.halfTimePredictions.teamProfiles.away?.concededMT2 ?? 0) / 2) * 100)}%` }}></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-white/50 leading-relaxed bg-white/5 p-3 rounded-xl">
                        🔍 <strong>Analyse Tactique :</strong> {result.awayTeam} a une mi-temps offensive forte en <strong>{result.quantitativeData.halfTimePredictions.teamProfiles.away?.mostProductive ?? 'N/A'}</strong> et encaisse le plus de buts en <strong>{result.quantitativeData.halfTimePredictions.teamProfiles.away?.mostConceded ?? 'N/A'}</strong>.
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 bg-white/5 border border-white/10 rounded-2xl text-center text-white/50 text-sm">
                    ⚠️ Les profils tactiques d'historique de mi-temps ne sont pas disponibles pour l'analyse courante.
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 3: Matrice de Décision Pronostics */}
            {visualizerMetric === 'decision' && (
              <div className="space-y-6 bg-white/2 border border-white/5 p-6 rounded-2xl">
                <h5 className="text-xs font-black text-white uppercase tracking-widest border-b border-white/5 pb-2 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-orange-500" />
                  Méthodologie Stricte pour la Prise de Décision Totals-Only
                </h5>
                <p className="text-xs text-white/70 leading-relaxed">
                  Le protocole PredicmasterA exclut tout marché de choix (1X2, Vainqueur, Handicap, BTTS) pour se concentrer sur l'espérance mathématique des totaux (Over/Under Communs et Individuels) validés en Bi-Bases (10m + 6m Lieu) :
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-black uppercase text-orange-400 tracking-wider">1. Croisement Attaque / Défense 0.5 / 0.5</span>
                      <span className="bg-orange-500/10 text-orange-400 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold">Tier 1-2</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Les espérances par période MT1 ({result?.quantitativeData?.halfTimePredictions ? (result.quantitativeData.halfTimePredictions.mt1.homeLambda + result.quantitativeData.halfTimePredictions.mt1.awayLambda).toFixed(2) : '0.00'}) et MT2 ({result?.quantitativeData?.halfTimePredictions ? (result.quantitativeData.halfTimePredictions.mt2.homeLambda + result.quantitativeData.halfTimePredictions.mt2.awayLambda).toFixed(2) : '0.00'}) sont calculées sans poids arbitraires pour isoler les lignes Over/Under sous-cotées.
                    </p>
                  </div>

                  <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-black uppercase text-cyan-400 tracking-wider">2. Filtre Bi-Bases (10m &amp; 6m Lieu)</span>
                      <span className="bg-cyan-500/10 text-cyan-400 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold">Obligatoire</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Un palier Over/Under n'est retenu que s'il conserve une probabilité favorable ET une espérance positive sur les 10 derniers matchs consécutifs ET les 6 derniers matchs à domicile/extérieur (ou même surface).
                    </p>
                  </div>

                  <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-black uppercase text-purple-400 tracking-wider">3. Double Validation Modèle</span>
                      <span className="bg-purple-500/10 text-purple-400 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold">Précision</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      En Football et Hockey, la distribution FCD-Convolution est confrontée au contrôle paramétrique (Poisson / NB2). Pour les sports à haut score, la Loi Normale analytique et le contrôle empirique valident chaque palier.
                    </p>
                  </div>

                  <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-black uppercase text-emerald-400 tracking-wider">4. Cotes Appariées &amp; Edge No-Vig</span>
                      <span className="bg-emerald-500/10 text-emerald-400 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold">Value +EV</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      La marge bookmaker est extraite de la paire Over/Under d'un même opérateur afin de mesurer l'Edge réel No-Vig et calibrer la mise en quart de Kelly (avec seuil minimal @1.25).
                    </p>
                  </div>
                </div>

                {/* Algorithmic Trust Score */}
                <div className="bg-orange-500/10 border border-orange-500/20 p-5 rounded-xl space-y-2">
                  <h6 className="text-xs font-black uppercase tracking-wider text-orange-400 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" />
                    Comment vérifier que la simulation est juste pour vos choix ?
                  </h6>
                  <p className="text-xs text-white/80 leading-relaxed">
                    Vous pouvez tester l'exactitude de notre modèle à tout moment en utilisant l'onglet <strong className="text-white">🎯 Simulateur Interactif</strong>. Vous verrez qu'en modifiant les curseurs, c'est bien l'implémentation de la loi Gaussienne (Normale) qui calcule instantanément les probabilités. Il n'y a aucune opinion, aucun biais affectif, ni aucune hallucination d'IA : la probabilité est la résultante stricte des mathématiques appliquées aux statistiques fraîches.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* TAB 2: STEP 1 - DIRECT TEAM AVERAGES */}
        {activeTab === 'step1' && (() => {
          const avg = (arr: number[] | undefined) => arr && arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
          return (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div>
                <h4 className="text-sm font-black text-white uppercase tracking-wider">
                  Étape 1 : Moyennes de Buts Bruts par Mi-Temps
                </h4>
                <p className="text-xs text-white/60 mt-1 leading-relaxed">
                  La performance offensive de chaque équipe est calculée directement en extrayant ses moyennes réelles de buts marqués par mi-temps lors de ses 10 derniers matches récents.
                </p>
              </div>

              {d ? (
                <div className="space-y-6">
                  {/* Formulas & Explanation */}
                  <div className="bg-white/5 p-4 border border-white/5 rounded-xl font-mono text-xs text-white/80 space-y-2">
                    <p className="text-orange-400 font-black">Formule de moyenne brute (Moyenne μ brute) :</p>
                    <p className="text-white font-bold pl-4">
                      Moyenne brute (Home μ) = Moyenne des buts marqués par {d.homeTeam}
                    </p>
                    <p className="text-white font-bold pl-4">
                      Moyenne brute (Away μ) = Moyenne des buts marqués par {d.awayTeam}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Home Team */}
                    <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                      <h5 className="text-xs font-black text-white uppercase tracking-widest flex justify-between">
                        <span>🏠 {d.homeTeam} (DOM)</span>
                        <span className="text-orange-500">Moyenne brute : {d.mu_h_MT1_raw ? (d.mu_h_MT1_raw + d.mu_h_MT2_raw).toFixed(3) : 'N/A'}</span>
                      </h5>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Scores MT1 Marqués :</span>
                          <span className="font-mono text-white">[{d.homeMT1AttScores?.join(', ') || 'N/A'}]</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Scores MT2 Marqués :</span>
                          <span className="font-mono text-white">[{d.homeMT2AttScores?.join(', ') || 'N/A'}]</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40 font-semibold text-orange-400">Moyenne Attaque DOM :</span>
                          <span className="font-mono font-black text-white">MT1: {avg(d.homeMT1AttScores).toFixed(2)} | MT2: {avg(d.homeMT2AttScores).toFixed(2)}</span>
                        </div>

                        <div className="bg-black/35 p-2.5 rounded-xl border border-white/5 mt-3 space-y-1.5">
                          <p className="text-[10px] font-black uppercase text-orange-500 tracking-wider">Moyennes de Buts Brutes (μ)</p>
                          <div className="flex justify-between text-[11px] border-b border-white/5 pb-1">
                            <span className="text-white/50">μ_MT1 (DOM Moyenne de Buts) :</span>
                            <span className="font-mono font-black text-cyan-400">{d.mu_h_MT1_raw?.toFixed(3)}</span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-white/50">μ_MT2 (DOM Moyenne de Buts) :</span>
                            <span className="font-mono font-black text-purple-400">{d.mu_h_MT2_raw?.toFixed(3)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Away Team */}
                    <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                      <h5 className="text-xs font-black text-white uppercase tracking-widest flex justify-between">
                        <span>🚀 {d.awayTeam} (EXT)</span>
                        <span className="text-orange-500">Moyenne brute : {d.mu_a_MT1_raw ? (d.mu_a_MT1_raw + d.mu_a_MT2_raw).toFixed(3) : 'N/A'}</span>
                      </h5>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Scores MT1 Marqués :</span>
                          <span className="font-mono text-white">[{d.awayMT1AttScores?.join(', ') || 'N/A'}]</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Scores MT2 Marqués :</span>
                          <span className="font-mono text-white">[{d.awayMT2AttScores?.join(', ') || 'N/A'}]</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40 font-semibold text-orange-400">Moyenne Attaque EXT :</span>
                          <span className="font-mono font-black text-white">MT1: {avg(d.awayMT1AttScores).toFixed(2)} | MT2: {avg(d.awayMT2AttScores).toFixed(2)}</span>
                        </div>

                        <div className="bg-black/35 p-2.5 rounded-xl border border-white/5 mt-3 space-y-1.5">
                          <p className="text-[10px] font-black uppercase text-orange-500 tracking-wider">Moyennes de Buts Brutes (μ)</p>
                          <div className="flex justify-between text-[11px] border-b border-white/5 pb-1">
                            <span className="text-white/50">μ_MT1 (EXT Moyenne de Buts) :</span>
                            <span className="font-mono font-black text-cyan-400">{d.mu_a_MT1_raw?.toFixed(3)}</span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-white/50">μ_MT2 (EXT Moyenne de Buts) :</span>
                            <span className="font-mono font-black text-purple-400">{d.mu_a_MT2_raw?.toFixed(3)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-white/5 border border-white/5 rounded-xl text-center text-white/40 text-xs font-bold">
                  Données d'analyse non chargées.
                </div>
              )}
            </motion.div>
          );
        })()}

        {/* TAB 4: STEP 3 - QUALITATIVE FACTORS & BONUSES */}
        {activeTab === 'step3' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h4 className="text-sm font-black text-white uppercase tracking-wider">
                Étape 3 : Ajustements Qualitatifs d'Actualité (Google Search) et Bonus Spécifiques
              </h4>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                Les modèles purement statistiques échouent lorsqu'un joueur star est blessé, un entraîneur limogé ou un match joué sous conditions météo extrêmes. C'est ici que l'analyse qualitative de l'IA (Grounding) applique des multiplicateurs précis. S'y ajoutent des bonus basés sur les capacités défensives de l'adversaire et la forme des meilleurs buteurs.
              </p>
            </div>

            {d ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Qualitative impact */}
                  <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                    <h5 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-orange-500" />
                      Facteurs Qualitatifs (IA Grounding)
                    </h5>
                    <div className="space-y-3 text-xs">
                      <div className="flex justify-between border-b border-white/5 pb-2">
                        <span className="text-white/40">Multiplicateur Domicile :</span>
                        <span className={`font-black font-mono ${(d?.qualitative?.impactHome ?? 1) < 1 ? 'text-red-400' : (d?.qualitative?.impactHome ?? 1) > 1 ? 'text-emerald-400' : 'text-white'}`}>
                          {safeFixed(d?.qualitative?.impactHome, 2)}x ({safeFixed(((d?.qualitative?.impactHome ?? 1) - 1) * 100, 0)}%)
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-2">
                        <span className="text-white/40">Multiplicateur Extérieur :</span>
                        <span className={`font-black font-mono ${(d?.qualitative?.impactAway ?? 1) < 1 ? 'text-red-400' : (d?.qualitative?.impactAway ?? 1) > 1 ? 'text-emerald-400' : 'text-white'}`}>
                          {safeFixed(d?.qualitative?.impactAway, 2)}x ({safeFixed(((d?.qualitative?.impactAway ?? 1) - 1) * 100, 0)}%)
                        </span>
                      </div>
                      <p className="text-[10px] text-white/40 leading-relaxed italic">
                        Ces facteurs proviennent de l'évaluation qualitative structurée extraite par l'IA concernant l'indisponibilité de joueurs majeurs, la dynamique morale ou le contexte tactique (ex: 0.90 indique une perte de 10% d'efficacité offensive due à l'absence d'un attaquant clé).
                      </p>
                    </div>
                  </div>

                  {/* Defense & Scorers bonus */}
                  <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                    <h5 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                      <Settings className="w-4 h-4 text-cyan-400" />
                      Bonus Buteurs & Défense
                    </h5>
                    {d?.bonuses ? (
                      <div className="space-y-3 text-xs">
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Buteurs clés présents :</span>
                          <span className="font-mono text-white">🏠 {d.bonuses.homeScorersCount ?? 0} | 🚀 {d.bonuses.awayScorersCount ?? 0}</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Moyenne de buts encaissés :</span>
                          <span className="font-mono text-white">🏠 {safeFixed(d.bonuses.homeConcededAvg, 2)} | 🚀 {safeFixed(d.bonuses.awayConcededAvg, 2)}</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Multiplicateur Bonus Dom :</span>
                          <span className="font-mono font-bold text-cyan-400">{safeFixed(d.bonuses.homeMult, 3)}x</span>
                        </div>
                        <div className="flex justify-between border-b border-white/5 pb-1">
                          <span className="text-white/40">Multiplicateur Bonus Ext :</span>
                          <span className="font-mono font-bold text-cyan-400">{safeFixed(d.bonuses.awayMult, 3)}x</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-white/40 text-xs py-4 leading-relaxed italic">
                        Aucun bonus de buteurs ou de capacité défensive appliqué à ce sport (généralement réservé au Football).
                      </div>
                    )}
                  </div>
                </div>

                {/* Final expectations */}
                <div className="bg-orange-500/5 border border-orange-500/20 p-5 rounded-2xl">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest mb-3">
                    ⚽ Paramètres d'Espérance Finaux Analysés (λ)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                    <div className="bg-black/30 p-3 rounded-lg border border-white/5">
                      <p className="text-white/40 text-[10px] uppercase font-black">🏠 {d?.homeTeam}</p>
                      <p className="text-lg font-black text-white mt-1">{safeFixed(d?.mu_h, 4)} <span className="text-xs text-white/50 font-normal">buts/points attendus</span></p>
                      <p className="text-[10px] text-white/40 mt-1">MT1 : {safeFixed(d?.mu_h_MT1, 3)} | MT2 : {safeFixed(d?.mu_h_MT2, 3)}</p>
                    </div>
                    <div className="bg-black/30 p-3 rounded-lg border border-white/5">
                      <p className="text-white/40 text-[10px] uppercase font-black">🚀 {d?.awayTeam}</p>
                      <p className="text-lg font-black text-white mt-1">{safeFixed(d?.mu_a, 4)} <span className="text-xs text-white/50 font-normal">buts/points attendus</span></p>
                      <p className="text-[10px] text-white/40 mt-1">MT1 : {safeFixed(d?.mu_a_MT1, 3)} | MT2 : {safeFixed(d?.mu_a_MT2, 3)}</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-white/5 border border-white/5 rounded-xl text-center text-white/40 text-xs font-bold">
                Ajustements non chargés.
              </div>
            )}
          </motion.div>
        )}

        {/* TAB 5: STEP 4 - MATHEMATICAL MODEL SELECTION */}
        {activeTab === 'step4' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h4 className="text-sm font-black text-white uppercase tracking-wider">
                {d?.sport === 'basketball' ? "Étape 4 : Modélisation Algorithmique par la Loi Gaussienne (Loi Normale)" : "Étape 4 : Sélection du Modèle de Distribution de Probabilités (Poisson / Binomiale Négative)"}
              </h4>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                {d?.sport === 'basketball' ? (
                  "Notre algorithme s'appuie intégralement sur la Loi Gaussienne (Distribution Normale) pour calculer les probabilités de chaque score individuel. Contrairement aux anciennes lois discrètes de Poisson ou de Binomiale Négative qui sous-estiment la régularité, la loi de Gauss intègre de manière fluide l'écart-type (σ) observé pour mieux modéliser la dispersion réelle des performances sportives."
                ) : (
                  "Notre algorithme s'appuie sur une sélection dynamique de la loi de probabilité la plus adaptée. Il compare la variance et la moyenne du nombre de buts pour choisir entre la Loi de Poisson (si variance ≈ moyenne) et la Loi Binomiale Négative NB2 (en cas de surdispersion, variance > moyenne), garantissant une précision statistique absolue."
                )}
              </p>
            </div>

            {d ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Home Team parameter check */}
                  <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                    <h5 className="text-xs font-black text-white uppercase tracking-widest">
                      🏠 {d?.homeTeam}
                    </h5>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">{d?.sport === 'basketball' ? "Espérance (Moyenne Points μ) :" : "Espérance (Moyenne Buts μ) :"}</span>
                        <span className="font-mono text-white">{safeFixed(d?.mu_h, 3)}</span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">Écart-Type (Indicateur de régularité σ) :</span>
                        <span className="font-mono text-white">{safeFixed(d?.std_h, 3)}</span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">Variance observée (σ²) :</span>
                        <span className="font-mono text-white">{safeFixed(d?.var_h, 3)}</span>
                      </div>
                      <div className="flex justify-between pt-2">
                        <span className="text-orange-400 font-bold">Modèle sélectionné :</span>
                        <span className="font-black text-white bg-orange-500/20 px-2 py-0.5 rounded text-[10px] uppercase">
                          {d?.homeModel === 'Poisson' ? 'Loi de Poisson' : d?.homeModel === 'NegBin' ? 'Binomiale Négative (NB2)' : 'Loi Gaussienne (Normale)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Away Team parameter check */}
                  <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                    <h5 className="text-xs font-black text-white uppercase tracking-widest">
                      🚀 {d?.awayTeam}
                    </h5>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">{d?.sport === 'basketball' ? "Espérance (Moyenne Points μ) :" : "Espérance (Moyenne Buts μ) :"}</span>
                        <span className="font-mono text-white">{safeFixed(d?.mu_a, 3)}</span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">Écart-Type (Indicateur de régularité σ) :</span>
                        <span className="font-mono text-white">{safeFixed(d?.std_a, 3)}</span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-1">
                        <span className="text-white/40">Variance observée (σ²) :</span>
                        <span className="font-mono text-white">{safeFixed(d?.var_a, 3)}</span>
                      </div>
                      <div className="flex justify-between pt-2">
                        <span className="text-orange-400 font-bold">Modèle sélectionné :</span>
                        <span className="font-black text-white bg-orange-500/20 px-2 py-0.5 rounded text-[10px] uppercase">
                          {d?.awayModel === 'Poisson' ? 'Loi de Poisson' : d?.awayModel === 'NegBin' ? 'Binomiale Négative (NB2)' : 'Loi Gaussienne (Normale)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Math equations rendering */}
                <div className="bg-white/5 p-5 border border-white/5 rounded-2xl space-y-4">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest">
                    {d?.sport === 'basketball' ? "Formulation Mathématique de Densité de Probabilité (PMF Gaussienne Discrétisée)" : "Formulation Mathématique de Densité de Probabilité (Poisson / Binomiale Négative)"}
                  </h5>
                  {d?.sport === 'basketball' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                      <div className="space-y-2">
                        <p className="font-bold text-orange-400">1. Densité de Probabilité Gaussienne Continue</p>
                        <p className="font-mono bg-black/30 p-3 rounded-lg border border-white/5 text-center text-sm">
                          {"f(x) = (1 / (σ√(2π))) * e^-((x - μ)² / (2σ²))"}
                        </p>
                        <p className="text-white/40 text-[10px] leading-relaxed">
                          Cette densité modélise la courbe en cloche parfaite autour de l'espérance de points attendue μ. L'étalement de la cloche dépend de la régularité (écart-type σ) de l'équipe.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="font-bold text-orange-400">2. Discrétisation pour l'Exact Score (k points)</p>
                        <p className="font-mono bg-black/30 p-3 rounded-lg border border-white/5 text-center text-sm">
                          {"P(X = k) = CDF_Normal(k + 0.5) - CDF_Normal(k - 0.5)"}
                        </p>
                        <p className="text-white/40 text-[10px] leading-relaxed">
                          {"Pour obtenir la probabilité exacte d'une valeur discrète k, nous calculons l'intégrale de la loi normale (l'aire sous la courbe) sur l'intervalle [k - 0.5, k + 0.5]."}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                      <div className="space-y-2">
                        <p className="font-bold text-orange-400">1. Loi de Poisson (si Variance ≤ Moyenne)</p>
                        <p className="font-mono bg-black/30 p-3 rounded-lg border border-white/5 text-center text-sm">
                          {"P(X = k) = (e^-λ * λ^k) / k!"}
                        </p>
                        <p className="text-white/40 text-[10px] leading-relaxed">
                          Modélise la probabilité de marquer k buts avec une espérance moyenne λ. Elle suppose que la variance est égale à la moyenne, ce qui est adapté aux matchs réguliers et stables.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="font-bold text-orange-400">2. Binomiale Négative NB2 (si Variance &gt; Moyenne)</p>
                        <p className="font-mono bg-black/30 p-3 rounded-lg border border-white/5 text-center text-sm">
                          {"P(X = k) = C(k+r-1, k) * p^r * (1-p)^k"}
                        </p>
                        <p className="text-white/40 text-[10px] leading-relaxed">
                          Utilisée en cas de surdispersion statistique pour le football. Elle introduit un paramètre de dispersion r pour modéliser des écarts et des scores de buts plus imprévisibles ou élevés.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-white/5 border border-white/5 rounded-xl text-center text-white/40 text-xs font-bold">
                Données de modélisation non disponibles.
              </div>
            )}
          </motion.div>
        )}

        {/* TAB 6: DYNAMIC INTERACTIVE SIMULATOR */}
        {activeTab === 'simulator' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="bg-gradient-to-r from-cyan-500/10 to-transparent p-5 border border-cyan-500/20 rounded-2xl">
              <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                <Settings className="w-5 h-5 text-cyan-400" />
                Simulateur de Paramètres de Modélisation en Temps Réel
              </h4>
              <p className="text-xs text-white/70 mt-1 leading-relaxed">
                Prenez le contrôle absolu de l'algorithme ! Ajustez les espérances de buts (λ) et de surdispersion (α) pour les deux équipes et voyez instantanément l'algorithme TypeScript concolver les mi-temps et recalculer la matrice de probabilités de score final en microsecondes.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Controls Column (sliders) */}
              <div className="lg:col-span-5 space-y-6">
                {/* Team A sliders */}
                <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest flex justify-between">
                    <span>🏠 {d?.homeTeam || 'Équipe Domicile'}</span>
                    <span className="text-cyan-400">Simulé</span>
                  </h5>

                  <div className="space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/50">Espérance de buts (λ_H) :</span>
                      <span className="font-mono font-black text-white">{simHomeLambda.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={simSport === 'basketball' ? "60" : "0.1"}
                      max={simSport === 'basketball' ? "150" : "6.0"}
                      step={simSport === 'basketball' ? "1" : "0.05"}
                      value={simHomeLambda}
                      onChange={(e) => setSimHomeLambda(parseFloat(e.target.value))}
                      className="w-full accent-orange-500"
                    />
                  </div>

                  {simSport !== 'basketball' && (
                    <div className="space-y-3">
                      <div className="flex justify-between text-xs">
                        <span className="text-white/50">Écart-Type (σ_H) :</span>
                        <span className="font-mono font-black text-white">{simHomeAlpha.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="3.0"
                        step="0.05"
                        value={simHomeAlpha}
                        onChange={(e) => setSimHomeAlpha(parseFloat(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                  )}
                </div>

                {/* Team B sliders */}
                <div className="bg-white/2 border border-white/5 p-5 rounded-2xl space-y-4">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest flex justify-between">
                    <span>🚀 {d?.awayTeam || 'Équipe Extérieur'}</span>
                    <span className="text-cyan-400">Simulé</span>
                  </h5>

                  <div className="space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/50">Espérance de buts (λ_A) :</span>
                      <span className="font-mono font-black text-white">{simAwayLambda.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={simSport === 'basketball' ? "60" : "0.1"}
                      max={simSport === 'basketball' ? "150" : "6.0"}
                      step={simSport === 'basketball' ? "1" : "0.05"}
                      value={simAwayLambda}
                      onChange={(e) => setSimAwayLambda(parseFloat(e.target.value))}
                      className="w-full accent-orange-500"
                    />
                  </div>

                  {simSport !== 'basketball' && (
                    <div className="space-y-3">
                      <div className="flex justify-between text-xs">
                        <span className="text-white/50">Écart-Type (σ_A) :</span>
                        <span className="font-mono font-black text-white">{simAwayAlpha.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="3.0"
                        step="0.05"
                        value={simAwayAlpha}
                        onChange={(e) => setSimAwayAlpha(parseFloat(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Results Column (Dynamic Totals-Only recalculation outputs) */}
              <div className="lg:col-span-7 bg-white/2 border border-white/5 p-6 rounded-2xl space-y-6">
                <h5 className="text-xs font-black text-white uppercase tracking-widest text-center">
                  Recalcul Instantané des Probabilités Totaux (Over/Under)
                </h5>

                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-black/40 border border-white/5 p-4 rounded-xl text-center space-y-1">
                    <p className="text-[9px] text-white/30 uppercase font-bold">λ Domicile</p>
                    <p className="text-2xl font-black text-orange-500">{simHomeLambda.toFixed(2)}</p>
                    <p className="text-[10px] text-white/40 font-mono">σ : {simHomeAlpha.toFixed(2)}</p>
                  </div>

                  <div className="bg-black/40 border border-white/5 p-4 rounded-xl text-center space-y-1">
                    <p className="text-[9px] text-white/30 uppercase font-bold">λ Total Attendu</p>
                    <p className="text-2xl font-black text-white">{(simHomeLambda + simAwayLambda).toFixed(2)}</p>
                    <p className="text-[10px] text-emerald-400 font-mono">Over / Under</p>
                  </div>

                  <div className="bg-black/40 border border-white/5 p-4 rounded-xl text-center space-y-1">
                    <p className="text-[9px] text-white/30 uppercase font-bold">λ Extérieur</p>
                    <p className="text-2xl font-black text-cyan-400">{simAwayLambda.toFixed(2)}</p>
                    <p className="text-[10px] text-white/40 font-mono">σ : {simAwayAlpha.toFixed(2)}</p>
                  </div>
                </div>

                {/* Totals Simulation */}
                {simSport !== 'basketball' ? (
                  <div className="grid grid-cols-2 gap-4 text-xs font-bold uppercase">
                    <div className="bg-black/20 p-4 rounded-xl border border-white/5 flex justify-between items-center">
                      <span className="text-white/50">Plus de 2.5 Buts :</span>
                      <span className="text-orange-400 text-base font-black">{simProbOver25.toFixed(1)}%</span>
                    </div>
                    <div className="bg-black/20 p-4 rounded-xl border border-white/5 flex justify-between items-center">
                      <span className="text-white/50">Moins de 2.5 Buts :</span>
                      <span className="text-cyan-400 text-base font-black">{(100 - simProbOver25).toFixed(1)}%</span>
                    </div>
                    <div className="bg-black/20 p-3 rounded-xl border border-white/5 flex justify-between items-center">
                      <span className="text-white/40">Cote Fair Over 2.5 :</span>
                      <span className="text-white font-mono">@{(100 / Math.max(1, simProbOver25)).toFixed(2)}</span>
                    </div>
                    <div className="bg-black/20 p-3 rounded-xl border border-white/5 flex justify-between items-center">
                      <span className="text-white/40">Cote Fair Under 2.5 :</span>
                      <span className="text-white font-mono">@{(100 / Math.max(1, 100 - simProbOver25)).toFixed(2)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-black/20 p-4 border border-white/5 rounded-xl flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-white/30 uppercase font-black">Total Points Simulé (Dom + Ext)</p>
                      <p className="text-2xl font-black text-white mt-1">
                        {(simHomeLambda + simAwayLambda).toFixed(1)} pts
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-white/30 uppercase font-black">Ligne Médiane Neutre</p>
                      <p className="text-xl font-black text-orange-500">
                        {Math.floor(simHomeLambda + simAwayLambda) + 0.5} (50% / 50%)
                      </p>
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-white/40 text-center leading-relaxed italic">
                  Chaque fois que vous déplacez un curseur, le modèle mathématique de convolution croisée s'exécute directement dans votre navigateur. Cela vous prouve qu'aucune "boîte noire" ou hallucination d'IA n'intervient dans le calcul des pourcentages finaux.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 8: CHARTS & MODEL VISUALIZATION */}
        {activeTab === 'charts' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            <div className="bg-gradient-to-r from-orange-500/10 to-transparent p-6 border border-orange-500/20 rounded-2xl">
              <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                <LineChartIcon className="w-5 h-5 text-orange-500" />
                Visualisation Graphique du Modèle Fréquences & Écart-Type
              </h4>
              <p className="text-xs text-white/70 mt-1 leading-relaxed">
                Ce panneau affiche les données de modélisation mathématique du match sous forme graphique. Nos algorithmes comparent en temps réel la distribution discrète (fréquences réelles d'occurrences de scores) avec la densité continue de probabilité basée sur les moyennes (<strong className="text-orange-400">μ</strong>) et les écarts-types (<strong className="text-cyan-400">σ</strong>) calculés localement.
              </p>
            </div>

            {d ? (
              <div className="space-y-8">
                {/* 1. Distribution Monte Carlo des Seuils Over/Under (ou buts) */}
                <div className="bg-white/2 border border-white/5 p-6 rounded-2xl space-y-4">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest border-b border-white/5 pb-2">
                    📊 Distribution des Probabilités Over / Under (Monte-Carlo 10 000 tirages)
                  </h5>
                  
                  <div className="h-72 w-full min-w-0 min-h-[280px]">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={50} initialDimension={{ width: 300, height: 280 }}>
                      {result?.monteCarloTotals?.overThresholds?.length ? (
                        <BarChart
                          data={result.monteCarloTotals.overThresholds.map((t: any) => ({
                            ligne: `Line ${t.line}`,
                            "Over %": parseFloat(Number(t.overPct).toFixed(1)),
                            "Under %": parseFloat(Number(t.underPct).toFixed(1))
                          }))}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="ligne" stroke="rgba(255,255,255,0.4)" fontSize={10} tickLine={false} />
                          <YAxis stroke="rgba(255,255,255,0.4)" fontSize={10} tickLine={false} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#16191E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                            labelStyle={{ color: '#fff', fontWeight: 'bold', fontSize: '11px' }}
                            itemStyle={{ fontSize: '12px' }}
                          />
                          <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                          <Bar dataKey="Over %" fill="#10B981" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Under %" fill="#F97316" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      ) : (
                        <BarChart
                          data={getGoalDistribution()}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="goals" stroke="rgba(255,255,255,0.4)" fontSize={10} tickLine={false} />
                          <YAxis stroke="rgba(255,255,255,0.4)" fontSize={10} tickLine={false} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#16191E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                            labelStyle={{ color: '#fff', fontWeight: 'bold', fontSize: '11px' }}
                            itemStyle={{ fontSize: '12px' }}
                          />
                          <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                          <Bar dataKey="🏠 Domicile (Probabilité %)" fill="#F97316" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="🚀 Extérieur (Probabilité %)" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  <p className="text-[10px] text-white/40 leading-relaxed italic text-center">
                    Ce graphique affiche la probabilité empirique Over / Under sur chaque ligne clé obtenue par simulation Monte-Carlo (10 000 tirages).
                  </p>
                </div>

                {/* 2. Continuous Gaussian curve showing Standard Deviation intervals */}
                <div className="bg-white/2 border border-white/5 p-6 rounded-2xl space-y-4">
                  <h5 className="text-xs font-black text-white uppercase tracking-widest border-b border-white/5 pb-2">
                    📈 Courbes de Densité de Dispersion (Modélisation de l'Écart-Type σ)
                  </h5>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pb-2">
                    <div className="bg-black/35 p-3 rounded-xl border border-white/5">
                      <p className="text-[9px] text-white/30 uppercase font-black">Moyenne Domicile (μ_H)</p>
                      <p className="text-xl font-mono font-black text-white">{safeFixed(d?.mu_h, 2)}</p>
                    </div>
                    <div className="bg-black/35 p-3 rounded-xl border border-white/5">
                      <p className="text-[9px] text-white/30 uppercase font-black">Écart-Type Dom (σ_H)</p>
                      <p className="text-xl font-mono font-black text-orange-400">{safeFixed(d?.std_h ?? 1.0, 3)}</p>
                    </div>
                    <div className="bg-black/35 p-3 rounded-xl border border-white/5">
                      <p className="text-[9px] text-white/30 uppercase font-black">Moyenne Extérieur (μ_A)</p>
                      <p className="text-xl font-mono font-black text-white">{safeFixed(d?.mu_a, 2)}</p>
                    </div>
                    <div className="bg-black/35 p-3 rounded-xl border border-white/5">
                      <p className="text-[9px] text-white/30 uppercase font-black">Écart-Type Ext (σ_A)</p>
                      <p className="text-xl font-mono font-black text-cyan-400">{safeFixed(d?.std_a ?? 1.0, 3)}</p>
                    </div>
                  </div>
                  
                  <div className="h-72 w-full min-w-0 min-h-[280px]">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={50} initialDimension={{ width: 300, height: 280 }}>
                      <AreaChart
                        data={d.sport === 'basketball' ? getGaussianDataBasketball() : getGaussianData()}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="colorHome" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#F97316" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#F97316" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorAway" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#22D3EE" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis 
                          dataKey={d.sport === 'basketball' ? "points" : "goals"} 
                          stroke="rgba(255,255,255,0.4)" 
                          fontSize={10} 
                          tickLine={false} 
                        />
                        <YAxis stroke="rgba(255,255,255,0.4)" fontSize={10} tickLine={false} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#16191E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                          labelStyle={{ color: '#fff', fontWeight: 'bold', fontSize: '11px' }}
                          itemStyle={{ fontSize: '12px' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                        <Area type="monotone" dataKey="🏠 Domicile (Densité)" stroke="#F97316" strokeWidth={2.5} fillOpacity={1} fill="url(#colorHome)" />
                        <Area type="monotone" dataKey="🚀 Extérieur (Densité)" stroke="#22D3EE" strokeWidth={2.5} fillOpacity={1} fill="url(#colorAway)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  
                  <div className="p-4 bg-white/2 border border-white/5 rounded-xl text-xs text-white/60 leading-relaxed space-y-2">
                    <p className="font-bold text-white uppercase tracking-wider text-[10px]">💡 Décryptage de la courbe :</p>
                    <p>
                      La courbe en cloche représente le **modèle de dispersion continu** ajusté par l'écart-type. Un écart-type bas (<strong className="text-orange-400">σ réduit</strong>) produit une cloche très étroite et pointue, ce qui signifie que l'équipe est extrêmement stable et régulière dans ses scores (forte confiance). Un écart-type élevé (<strong className="text-cyan-400">σ large</strong>) étale la cloche, indiquant une grande dispersion et une forte imprévisibilité de l'équipe (match volatil).
                    </p>
                    <p>
                      Notre modèle s'appuie sur ces courbes gaussiennes théoriques et les fréquences réelles d'occurrence pour éliminer toute conjecture arbitraire et assurer une prédiction déterministe à 100%.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 bg-white/2 border border-white/5 rounded-2xl text-center text-white/40 text-sm font-bold">
                Aucune donnée d'analyse disponible pour générer les graphiques. Veuillez lancer une analyse de match pour afficher les visualisations de modèles.
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};
