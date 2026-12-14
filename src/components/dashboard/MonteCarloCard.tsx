import React, { useMemo } from 'react';
import { Dices } from 'lucide-react';
import { runMonteCarloSimulation } from '../../utils/calculations';
import { AnalysisResult, SPORT_LABELS } from '../../types';

interface MonteCarloCardProps {
  result: AnalysisResult;
}

export const MonteCarloCard: React.FC<MonteCarloCardProps> = React.memo(({ result }) => {
  const quant = result.quantitativeData;
  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;
  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;

  const lambdaHome = base10Main?.lambdaHome ?? quant?.homeLambdaFinal ?? 1.5;
  const lambdaAway = base10Main?.lambdaAway ?? quant?.awayLambdaFinal ?? 1.2;

  const simulation = useMemo(() => {
    if (result.monteCarloTotals) return result.monteCarloTotals;
    return runMonteCarloSimulation(lambdaHome, lambdaAway, result.sport, 10000);
  }, [result.monteCarloTotals, lambdaHome, lambdaAway, result.sport]);

  const homeTeam = result.match?.homeTeam || 'Domicile';
  const awayTeam = result.match?.awayTeam || 'Extérieur';

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6 space-y-6" id="monte-carlo-simulation-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono font-semibold mb-1.5 tabular-nums">
            <Dices className="w-4 h-4 shrink-0" />
            <span>{simulation.iterations.toLocaleString('fr-FR')} tirages stochastiques · Calcul local</span>
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            Simulation Monte-Carlo (Totaux {sportMeta.unitLabel})
          </h3>
          <p className="text-xs text-white/60 mt-1 font-mono tabular-nums">
            Distribution à partir de λ(dom) = {lambdaHome.toFixed(2)} et λ(ext) = {lambdaAway.toFixed(2)} ({sportMeta.label}).
          </p>
        </div>

        <div className="border-l border-white/10 pl-4 text-left sm:text-right shrink-0">
          <span className="text-[11px] font-mono text-white/55 block">Médiane (P50)</span>
          <span className="text-xl font-extrabold font-mono text-emerald-400 tabular-nums">
            {simulation.medianTotal.toFixed(1)} {sportMeta.unitLabel.toLowerCase()}
          </span>
        </div>
      </div>

      {/* Quantiles P10 / Médiane / P90 & Moyennes Individuelles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-black/30 border border-white/5 p-4 rounded-2xl">
          <span className="text-[10px] font-mono uppercase text-white/40 block mb-1">
            Percentile Bas (P10)
          </span>
          <span className="text-2xl font-black font-mono text-cyan-400 tabular-nums">
            {simulation.p10.toFixed(1)}
          </span>
        </div>

        <div className="bg-black/30 border border-white/5 p-4 rounded-2xl">
          <span className="text-[10px] font-mono uppercase text-white/40 block mb-1">
            Percentile Haut (P90)
          </span>
          <span className="text-2xl font-black font-mono text-orange-400 tabular-nums">
            {simulation.p90.toFixed(1)}
          </span>
        </div>

        <div className="bg-black/30 border border-white/5 p-4 rounded-2xl">
          <span className="text-[10px] font-mono uppercase text-white/40 block mb-1 truncate">
            Moyenne {homeTeam}
          </span>
          <span className="text-2xl font-black font-mono text-white tabular-nums">
            {simulation.avgHome.toFixed(2)}
          </span>
        </div>

        <div className="bg-black/30 border border-white/5 p-4 rounded-2xl">
          <span className="text-[10px] font-mono uppercase text-white/40 block mb-1 truncate">
            Moyenne {awayTeam}
          </span>
          <span className="text-2xl font-black font-mono text-blue-400 tabular-nums">
            {simulation.avgAway.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Paliers Totaux Communs Over / Under */}
      <div className="pt-2 space-y-4">
        <div>
          <h4 className="text-xs font-black uppercase text-white/70 tracking-wider mb-3">
            Paliers Over / Under Communs (Temps Réglementaire)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {simulation.overThresholds.map((item, index) => (
              <div key={index} className="bg-white/5 border border-white/5 rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono font-bold text-orange-400 uppercase block">
                    Ligne {item.line}
                  </span>
                  <span className="text-xs font-bold text-white/60">Total Match</span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-black text-emerald-400">Over {item.overPct.toFixed(1)}%</div>
                  <div className="text-[11px] font-bold text-cyan-300">Under {item.underPct.toFixed(1)}%</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Paliers Individuels Domicile & Extérieur */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-black/30 border border-white/5 rounded-xl p-3.5">
            <h5 className="text-[10px] font-black uppercase text-orange-400 tracking-wider mb-2">
              Totaux Individuels {homeTeam}
            </h5>
            <div className="flex flex-wrap gap-2">
              {simulation.homeIndivOver.map((item, idx) => (
                <span key={idx} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-mono text-white">
                  Over {item.line} : <strong className="text-orange-400">{item.overPct.toFixed(1)}%</strong>
                </span>
              ))}
            </div>
          </div>

          <div className="bg-black/30 border border-white/5 rounded-xl p-3.5">
            <h5 className="text-[10px] font-black uppercase text-blue-400 tracking-wider mb-2">
              Totaux Individuels {awayTeam}
            </h5>
            <div className="flex flex-wrap gap-2">
              {simulation.awayIndivOver.map((item, idx) => (
                <span key={idx} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-mono text-white">
                  Over {item.line} : <strong className="text-blue-400">{item.overPct.toFixed(1)}%</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
