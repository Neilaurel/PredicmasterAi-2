import React, { useState } from 'react';
import { Cpu, Terminal, Clock, BarChart3, CheckCircle2, XCircle, Layers } from 'lucide-react';
import { AnalysisResult, Sport, SPORT_LABELS, TotalsPeriod } from '../../types';
import { ColabExporterModal } from '../ColabExporterModal';

interface MathPillarProps {
  result: AnalysisResult;
  sport: Sport;
  onOpenSheetsSync?: () => void;
}

export const MathPillar: React.FC<MathPillarProps> = React.memo(({ result, sport }) => {
  const [isColabModalOpen, setIsColabModalOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<TotalsPeriod | 'ALL'>('ALL');
  const [onlyAccepted, setOnlyAccepted] = useState(false);

  const quant = result.quantitativeData;
  const sportMeta = SPORT_LABELS[sport] || SPORT_LABELS.football;
  const base10 = result.base10Stats || {};
  const base6 = result.base6VenueStats || {};
  const periods = sportMeta.periodLabels as TotalsPeriod[];
  const mainPeriod: TotalsPeriod = periods[periods.length - 1] || 'TR';
  const b10Main = base10[mainPeriod] || base10.TR || base10.S12;
  const b6Main = base6[mainPeriod] || base6.TR || base6.S12;

  const evalRows = (result.totalsEvaluation || []).filter((r) => {
    if (onlyAccepted && !r.accepted) return false;
    if (selectedPeriod !== 'ALL' && r.period !== selectedPeriod) return false;
    return true;
  });

  if (!quant && !b10Main) return null;

  return (
    <div className="space-y-6">
      <ColabExporterModal
        result={result}
        isOpen={isColabModalOpen}
        onClose={() => setIsColabModalOpen(false)}
      />

      {/* 1. Modélisation Mathématique Bi-Bases (10m Consécutifs & 6m Lieu/Surface) */}
      <div className="bg-[#12151B] border border-white/10 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between border-b border-white/5 pb-3 mb-4 gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-orange-400" />
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">
              Modélisation Totaux Bi-Bases ({sportMeta.modelMethod === 'FCD_CONV_NEGBIN' ? 'FCD + Convolution + NegBin' : 'Loi Normale Analytique'})
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              onClick={() => setIsColabModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 rounded-lg text-[10px] font-mono uppercase tracking-wider transition-colors cursor-pointer"
              title="Exporter le script Python Totaux Google Colab"
            >
              <Terminal className="w-3 h-3 text-orange-400" />
              <span>Export Colab</span>
            </button>
            <span className="text-[10px] font-mono text-white/40 uppercase">
              Croisement 0.5 / 0.5 · Périodes : {periods.join(' · ')}
            </span>
          </div>
        </div>

        {/* Paramètres Descriptifs Home vs Away sur Base 10m vs Base 6m */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          {/* Domicile / Joueur 1 */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black text-white">
                {result.match.homeTeam} ({sport === 'tennis' ? 'J1' : 'DOM'})
              </span>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-orange-500/15 text-orange-400 border border-orange-500/30">
                Poids Attaque : {((b10Main?.attackWeightHome ?? 0.5) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">λ 10m</span>
                <span className="text-sm font-black font-mono text-orange-400 tabular-nums">
                  {(b10Main?.lambdaHome ?? quant?.homeLambdaFinal ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">λ 6m Lieu</span>
                <span className="text-sm font-black font-mono text-cyan-400 tabular-nums">
                  {(b6Main?.lambdaHome ?? b10Main?.lambdaHome ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">σ / CV</span>
                <span className="text-xs font-black font-mono text-white/80 tabular-nums">
                  {(b10Main?.home.stdScored ?? Math.sqrt(quant?.homeVariance ?? 0)).toFixed(2)} / {(b10Main?.home.cvScored ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">Indice ID</span>
                <span className="text-sm font-black font-mono text-emerald-400 tabular-nums">
                  {(b10Main?.home.idScored ?? quant?.homeDispersion ?? 1).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Extérieur / Joueur 2 */}
          <div className="bg-black/40 border border-white/5 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black text-white">
                {result.match.awayTeam} ({sport === 'tennis' ? 'J2' : 'EXT'})
              </span>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                Poids Attaque : {(100 - (b10Main?.attackWeightHome ?? 0.5) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">λ 10m</span>
                <span className="text-sm font-black font-mono text-blue-400 tabular-nums">
                  {(b10Main?.lambdaAway ?? quant?.awayLambdaFinal ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">λ 6m Lieu</span>
                <span className="text-sm font-black font-mono text-cyan-400 tabular-nums">
                  {(b6Main?.lambdaAway ?? b10Main?.lambdaAway ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">σ / CV</span>
                <span className="text-xs font-black font-mono text-white/80 tabular-nums">
                  {(b10Main?.away.stdScored ?? Math.sqrt(quant?.awayVariance ?? 0)).toFixed(2)} / {(b10Main?.away.cvScored ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[8px] font-bold text-white/40 uppercase block">Indice ID</span>
                <span className="text-sm font-black font-mono text-emerald-400 tabular-nums">
                  {(b10Main?.away.idScored ?? quant?.awayDispersion ?? 1).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Synthèse par Période (1MT / 2MT / TR ou P1 / TR ou S1 / S2 / S12) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          {periods.map((pKey) => {
            const p10 = base10[pKey];
            const p6 = base6[pKey];
            if (!p10) return null;
            return (
              <div key={pKey} className="bg-black/35 border border-white/5 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                  <span className="text-xs font-black uppercase text-orange-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Période {pKey}
                  </span>
                  <span className="text-[9px] font-mono text-white/40">
                    n10={p10.home.n}/{p10.away.n} · n6={p6?.home.n ?? 0}/{p6?.away.n ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center font-mono">
                  <div className="bg-white/5 rounded-lg p-1.5">
                    <span className="text-[8px] text-white/40 block">λ Dom</span>
                    <span className="text-xs font-black text-white">{p10.lambdaHome.toFixed(2)}</span>
                  </div>
                  <div className="bg-white/5 rounded-lg p-1.5">
                    <span className="text-[8px] text-white/40 block">λ Ext</span>
                    <span className="text-xs font-black text-white">{p10.lambdaAway.toFixed(2)}</span>
                  </div>
                  <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-1.5">
                    <span className="text-[8px] text-orange-300 block">λ Total</span>
                    <span className="text-xs font-black text-orange-400">{p10.lambdaTotal.toFixed(2)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-white/50 pt-1">
                  <span>6m Lieu : λ={p6 ? p6.lambdaTotal.toFixed(2) : '—'}</span>
                  <span>ID={p10.dispersionCombined.toFixed(2)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Fréquences FCD croisées (Football & Hockey) */}
        {sportMeta.modelMethod === 'FCD_CONV_NEGBIN' && quant?.fullTimeFCD && (
          <div className="bg-black/35 border border-white/5 rounded-xl p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5" />
                Fréquences Cumulées Décroissantes Croisées (FCD · TR)
              </span>
              <span className="text-[9px] font-mono text-white/40">P(X ≥ k) en %</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-[10px] font-mono">
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Dom ≥ 1</span>
                <span className="font-black text-orange-400">{quant.fullTimeFCD.crossedA1}%</span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Dom ≥ 2</span>
                <span className="font-black text-orange-400">{quant.fullTimeFCD.crossedA2}%</span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Dom ≥ 3</span>
                <span className="font-black text-orange-400">{quant.fullTimeFCD.crossedA3}%</span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Ext ≥ 1</span>
                <span className="font-black text-blue-400">{quant.fullTimeFCD.crossedB1}%</span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Ext ≥ 2</span>
                <span className="font-black text-blue-400">{quant.fullTimeFCD.crossedB2}%</span>
              </div>
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-white/40 block">Ext ≥ 3</span>
                <span className="font-black text-blue-400">{quant.fullTimeFCD.crossedB3}%</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Matrice Complète d'Évaluation Totaux (Over / Under Communs & Individuels) */}
      <div className="bg-[#12151B] border border-white/10 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-400" />
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">
              Matrice Totaux Over / Under ({evalRows.length} paliers)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-black/50 p-0.5 rounded-lg border border-white/10 text-[10px] font-mono">
              <button
                onClick={() => setSelectedPeriod('ALL')}
                className={`px-2 py-1 rounded cursor-pointer ${selectedPeriod === 'ALL' ? 'bg-orange-500 text-black font-black' : 'text-white/50 hover:text-white'}`}
              >
                Toutes
              </button>
              {periods.map((p) => (
                <button
                  key={p}
                  onClick={() => setSelectedPeriod(p)}
                  className={`px-2 py-1 rounded cursor-pointer ${selectedPeriod === p ? 'bg-orange-500 text-black font-black' : 'text-white/50 hover:text-white'}`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              onClick={() => setOnlyAccepted(!onlyAccepted)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
                onlyAccepted
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-white/50 hover:text-white'
              }`}
            >
              Validées Uniquement
            </button>
          </div>
        </div>

        {evalRows.length === 0 ? (
          <div className="text-center py-8 text-xs text-white/40 font-mono">
            Aucune ligne Over/Under correspondante sur ce filtre.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-white/10 text-[9px] uppercase text-white/40 bg-white/[0.02]">
                  <th className="py-2 px-2">Période</th>
                  <th className="py-2 px-2">Sélection Totaux</th>
                  <th className="py-2 px-2 text-center">P_10m</th>
                  <th className="py-2 px-2 text-center">P_6m</th>
                  <th className="py-2 px-2 text-center">Param.</th>
                  <th className="py-2 px-2 text-center">Valid.</th>
                  <th className="py-2 px-2 text-center">Cote Book</th>
                  <th className="py-2 px-2 text-center">No-Vig</th>
                  <th className="py-2 px-2 text-center">Edge</th>
                  <th className="py-2 px-2 text-right">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {evalRows.slice(0, 36).map((row) => (
                  <tr key={row.id} className={row.accepted ? 'bg-emerald-500/[0.04]' : 'hover:bg-white/[0.02]'}>
                    <td className="py-2 px-2 text-orange-400 font-bold">{row.period}</td>
                    <td className="py-2 px-2 text-white font-sans font-semibold text-xs">
                      {row.selectionLabel}
                      {row.isAsian && (
                        <span className="ml-1.5 text-[8px] font-mono px-1 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                          Asiatique
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-white">
                      {(row.prob10m * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-2 text-center text-cyan-300">
                      {(row.prob6m * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-2 text-center text-white/60">
                      {(row.parametricProb * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span className="inline-flex items-center gap-1">
                        {row.doubleValidation ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-white/25" />
                        )}
                        <span className={`text-[9px] ${row.biBases ? 'text-emerald-400' : 'text-white/30'}`}>
                          {row.biBases ? '2B' : '1B'}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-white">
                      {row.bookmakerOdd ? `@${row.bookmakerOdd.toFixed(2)}` : <span className="text-white/30">Fair @{row.fairOdd.toFixed(2)}</span>}
                    </td>
                    <td className="py-2 px-2 text-center text-white/60">
                      {row.noVigProb !== undefined ? `${(row.noVigProb * 100).toFixed(1)}%` : '—'}
                    </td>
                    <td className={`py-2 px-2 text-center font-bold ${
                      row.edgeNoVig !== undefined && row.edgeNoVig > 0 ? 'text-emerald-400' : 'text-white/40'
                    }`}>
                      {row.edgeNoVig !== undefined
                        ? `${row.edgeNoVig > 0 ? '+' : ''}${(row.edgeNoVig * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="py-2 px-2 text-right">
                      {row.accepted ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-black">
                          Tier {row.tier}
                        </span>
                      ) : (
                        <span className="text-[9px] text-white/40">{row.rejectReason || 'Écarté'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
});
