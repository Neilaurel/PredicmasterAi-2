import React, { useState } from 'react';
import {
  Target, Zap, ShieldCheck, Flame, RotateCcw, Swords,
  Shield, Share2, Calculator
} from 'lucide-react';
import { AnalysisResult, Sport, SPORT_LABELS } from '../../types';
import { calculateQuarterKelly } from '../../utils/kellyCriterion';
import { ShareModal } from '../ShareModal';

interface KeyMetricsStripProps {
  result: AnalysisResult;
  sport?: Sport;
  bankrollBalance?: number;
  bankrollCurrency?: string;
  onOpenSheetsSync?: () => void;
}

export const KeyMetricsStrip: React.FC<KeyMetricsStripProps> = ({
  result,
  sport = 'football',
  bankrollBalance = 1000,
  bankrollCurrency = 'CFA'
}) => {
  const [showShareModal, setShowShareModal] = useState(false);
  const [showKellyCalculator, setShowKellyCalculator] = useState(false);
  const [selectedFraction, setSelectedFraction] = useState<number>(0.25);

  const sportMeta = SPORT_LABELS[result.sport || sport] || SPORT_LABELS.football;
  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6Main = result.base6VenueStats?.TR || result.base6VenueStats?.S12;

  const lambdaTotal10 = base10Main
    ? base10Main.lambdaTotal
    : (result.quantitativeData?.homeLambdaFinal || 0) + (result.quantitativeData?.awayLambdaFinal || 0);
  const lambdaTotal6 = base6Main?.lambdaTotal;

  const topPred = result.predictions?.[0];
  const mc = result.monteCarloTotals;
  const q2 = result.quantifiedContext;
  const signal = result.contextualSignals;

  const bestOdd = topPred?.odd ?? result.totalsOdds?.[0]?.overOdd ?? 1.9;
  const bestProb = topPred ? topPred.confidence / 100 : (result.totalsEvaluation?.[0]?.prob10m ?? 0.5);

  const kellyData = calculateQuarterKelly({
    probability: bestProb,
    odd: bestOdd,
    bankroll: bankrollBalance,
    fraction: selectedFraction,
    maxCapPercent: 3.0
  });

  return (
    <>
      <div className="bg-[#111827] border border-white/10 rounded-2xl p-4 shadow-xl mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3 mb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="px-2.5 py-1 bg-orange-500/10 border border-orange-500/30 text-orange-400 rounded-lg text-[10px] font-black uppercase tracking-wider">
              Synthèse Totaux · {sportMeta.label}
            </span>
            <span className="text-xs text-white/50 font-medium">
              {result.match.homeTeam} vs {result.match.awayTeam} • {result.match.competition || 'Compétition'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {signal && (
              <>
                {signal.isImmediateRematch && (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-red-500/20 border border-red-500/30 text-red-400 flex items-center gap-1">
                    <RotateCcw className="w-3 h-3" /> Revanche Immédiate
                  </span>
                )}
                {signal.hasRecentH2H && !signal.isImmediateRematch && (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-orange-500/20 border border-orange-500/30 text-orange-400 flex items-center gap-1">
                    <Swords className="w-3 h-3" /> H2H Rapproché
                  </span>
                )}
                {signal.isTwoLeggedTie && (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-purple-500/20 border border-purple-500/30 text-purple-400 flex items-center gap-1">
                    <Shield className="w-3 h-3" /> {signal.legType === 'SECOND_LEG' ? 'Match Retour' : 'Match Aller'}
                  </span>
                )}
              </>
            )}

            <button
              onClick={() => setShowShareModal(true)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-orange-500/20 text-white/70 hover:text-orange-400 border border-white/10 hover:border-orange-500/30 text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Exporter la fiche Totaux en PNG ou Telegram"
            >
              <Share2 className="w-3 h-3" />
              <span>Exporter / Partager</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {/* λ Total Base 10m vs 6m */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-white/40 mb-1">
              <Target className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-[9px] font-black uppercase tracking-wider">λ Total 10m</span>
            </div>
            <div className="text-lg font-black font-mono text-white tabular-nums">
              {lambdaTotal10.toFixed(2)}
            </div>
            <span className="text-[10px] font-mono text-cyan-400 font-bold">
              6m Lieu : {lambdaTotal6 !== undefined ? lambdaTotal6.toFixed(2) : '—'}
            </span>
          </div>

          {/* Monte Carlo Médiane & Intervalle P10-P90 */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-3 col-span-2">
            <div className="text-[9px] font-black uppercase tracking-wider text-white/40 mb-1">
              Distribution Totaux Monte-Carlo ({sportMeta.unitLabel})
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="bg-white/5 rounded-lg py-1 px-1.5">
                <span className="text-[8px] font-bold text-white/40 block">P10 (Bas)</span>
                <span className="text-xs font-black text-cyan-300">{mc ? mc.p10.toFixed(1) : '—'}</span>
              </div>
              <div className="bg-white/5 rounded-lg py-1 px-1.5">
                <span className="text-[8px] font-bold text-white/40 block">Médiane</span>
                <span className="text-xs font-black text-orange-400">{mc ? mc.medianTotal.toFixed(1) : '—'}</span>
              </div>
              <div className="bg-white/5 rounded-lg py-1 px-1.5">
                <span className="text-[8px] font-bold text-white/40 block">P90 (Haut)</span>
                <span className="text-xs font-black text-white">{mc ? mc.p90.toFixed(1) : '—'}</span>
              </div>
            </div>
          </div>

          {/* Top Totaux Qualifié */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-emerald-400 mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="text-[9px] font-black uppercase tracking-wider text-white/40">Top Totaux</span>
            </div>
            <div className="text-xs font-bold text-emerald-400 line-clamp-2">
              {topPred ? `${topPred.type} @${topPred.odd.toFixed(2)}` : 'NO BET'}
            </div>
          </div>

          {/* Edge No-Vig */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-amber-400 mb-1">
              <Zap className="w-3.5 h-3.5" />
              <span className="text-[9px] font-black uppercase tracking-wider text-white/40">Edge No-Vig</span>
            </div>
            <div className="text-sm font-black font-mono text-amber-300">
              {topPred?.edgeNoVig !== undefined ? `+${topPred.edgeNoVig.toFixed(1)}%` : '0.0%'}
            </div>
            <span className="text-[9px] text-white/40 font-mono block">
              {topPred?.tier ? `Tier ${topPred.tier}` : 'Filtré'}
            </span>
          </div>

          {/* Grille Q² & Kelly */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-orange-400 mb-1">
                <div className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-black uppercase tracking-wider text-white/40">Grille Q²</span>
                </div>
                <button
                  onClick={() => setShowKellyCalculator(!showKellyCalculator)}
                  className="text-[9px] text-orange-400 hover:text-orange-300 flex items-center gap-0.5 font-bold cursor-pointer"
                  title="Calculateur Kelly Totaux"
                >
                  <Calculator className="w-3 h-3" /> Kelly
                </button>
              </div>
              <div className="text-lg font-black font-mono text-orange-400">
                {q2 ? `${q2.q2Passed}/${q2.q2Total}` : 'NC'}
              </div>
            </div>
            <span className="text-[9px] text-white/40 font-medium block">
              {result.predictions.length} sélection(s)
            </span>
          </div>
        </div>

        {/* Calculateur Kelly Intégré */}
        {showKellyCalculator && (
          <div className="mt-4 pt-4 border-t border-white/5 bg-black/40 p-4 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-orange-400" />
                <span className="text-xs font-black uppercase tracking-wider text-white">
                  Dimensionnement Kelly Totaux ({topPred ? topPred.type : 'Palier par défaut'})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-white/40 font-medium">Fraction :</span>
                {[
                  { label: 'Prudent (1/8)', val: 0.125 },
                  { label: 'Équilibré (1/4)', val: 0.25 },
                  { label: 'Agressif (1/2)', val: 0.5 }
                ].map((p) => (
                  <button
                    key={p.val}
                    onClick={() => setSelectedFraction(p.val)}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold transition-colors cursor-pointer ${
                      selectedFraction === p.val
                        ? 'bg-orange-500 text-black font-black'
                        : 'bg-white/5 text-white/60 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-white/5 p-2.5 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">Solde Bankroll</span>
                <span className="text-sm font-black font-mono text-white">
                  {bankrollBalance.toLocaleString()} {bankrollCurrency}
                </span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">Mise Recommandée (%)</span>
                <span className="text-sm font-black font-mono text-orange-400">
                  {kellyData.recommendedStakePercent}%
                </span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">Montant Conseillé</span>
                <span className="text-sm font-black font-mono text-green-400">
                  {kellyData.recommendedStakeAmount} {bankrollCurrency}
                </span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">EV Estimée</span>
                <span className="text-sm font-black font-mono text-amber-400">
                  {kellyData.expectedValuePercent > 0 ? `+${kellyData.expectedValuePercent}%` : `${kellyData.expectedValuePercent}%`}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        result={result}
        sport={sport}
      />
    </>
  );
};
