import React from 'react';
import {
  Target, Swords, UserMinus, RotateCcw, Shield, Flame,
  CheckCircle2, XCircle, Activity
} from 'lucide-react';
import { AnalysisResult } from '../../types';

interface QualitativePillarProps {
  result: AnalysisResult;
}

const fmt = (val: number | string | null | undefined, suffix = ''): string => {
  if (val === null || val === undefined || val === '' || val === 'NC') return 'NC';
  return `${val}${suffix}`;
};

export const QualitativePillar: React.FC<QualitativePillarProps> = React.memo(({ result }) => {
  const signal = result.contextualSignals;
  const quali = result.qualitative;
  const verdict = quali?.analystVerdict;
  const absences = quali?.keyAbsencesList;
  const q2 = result.quantifiedContext;

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between border-b border-white/10 pb-4 gap-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-orange-400 shrink-0" />
          <h3 className="text-sm font-bold text-white">
            Contexte Chiffré & Grille Q²
          </h3>
        </div>
        {q2 && (
          <span className="text-xs font-mono tabular-nums text-orange-400 font-semibold">
            {q2.q2Passed}/{q2.q2Total} critères validés
          </span>
        )}
      </div>

      {/* 1. Grille Quantifiée Q² */}
      {q2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">xG / xGA Domicile</span>
              <span className="text-sm font-bold text-orange-400 tabular-nums">
                {fmt(q2.homeXG)} / {fmt(q2.homeXGA)}
              </span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">xG / xGA Extérieur</span>
              <span className="text-sm font-bold text-blue-400 tabular-nums">
                {fmt(q2.awayXG)} / {fmt(q2.awayXGA)}
              </span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Repos (Dom vs Ext)</span>
              <span className="text-sm font-bold text-white tabular-nums">
                {fmt(q2.restHoursHome, 'h')} vs {fmt(q2.restHoursAway, 'h')}
              </span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Absences (% G+A)</span>
              <span className="text-sm font-bold text-rose-400 tabular-nums">
                Dom {fmt(q2.absencesHomePctGa, '%')} · Ext {fmt(q2.absencesAwayPctGa, '%')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs">
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Gardien Titulaire</span>
              <span className="text-white/90 font-semibold">
                Dom : {fmt(q2.gkStatusHome)} · Ext : {fmt(q2.gkStatusAway)}
              </span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Charge 14j / 30j</span>
              <span className="text-white/90 font-semibold tabular-nums">
                Dom {fmt(q2.games14dHome)}/{fmt(q2.games30dHome)} · Ext {fmt(q2.games14dAway)}/{fmt(q2.games30dAway)}
              </span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Distance Extérieur</span>
              <span className="text-white/90 font-semibold tabular-nums">{fmt(q2.distanceKmAway, ' km')}</span>
            </div>
            <div className="border-t border-white/10 pt-3">
              <span className="text-[11px] font-sans text-white/55 block mb-1">Conditions / Surface</span>
              <span className="text-white/90 font-semibold">
                {q2.surface ? q2.surface : `${fmt(q2.weatherTemp)} · Vent ${fmt(q2.weatherWind)}`}
              </span>
            </div>
          </div>

          {q2.q2Checks && q2.q2Checks.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <span className="text-xs font-bold text-white/80 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-orange-400" />
                Points de contrôle Q²
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {q2.q2Checks.map((chk, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 bg-black/30 px-3 py-2 rounded-lg border border-white/10 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <span className="text-white/85 truncate">{chk.label}</span>
                    </div>
                    <span className="font-mono font-semibold text-orange-300 tabular-nums shrink-0">{chk.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Verdict Synthétique Totaux */}
      {verdict && (
        <div className="pt-5 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">Lecture Stratégique Totaux</span>
            {verdict.confidenceRating && (
              <span className="font-mono text-white/65 tabular-nums">
                Indice : <strong className="text-orange-400 font-bold">{verdict.confidenceRating}/10</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-black/25 p-3.5 rounded-xl border border-white/10">
              <span className="text-[11px] font-mono text-white/55 block mb-1">
                1. Scénario de volume
              </span>
              <p className="text-xs text-white/90 leading-relaxed">
                {verdict.mainScenario || result.summary || 'Analyse en cours...'}
              </p>
            </div>

            <div className="bg-black/25 p-3.5 rounded-xl border border-white/10">
              <span className="text-[11px] font-mono text-white/55 block mb-1">
                2. Palier prioritaire
              </span>
              <p className="text-xs text-emerald-400 leading-relaxed font-semibold">
                {verdict.secureBet || result.predictions?.[0]?.type || 'NO BET'}
              </p>
            </div>

            <div className="bg-black/25 p-3.5 rounded-xl border border-white/10">
              <span className="text-[11px] font-mono text-white/55 block mb-1">
                3. Opportunité Edge No-Vig
              </span>
              <p className="text-xs text-amber-300 leading-relaxed font-semibold">
                {verdict.valueBet || 'Filtrage No-Vig strict'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Signaux Contextuels (sans badges pilules) */}
      {signal && (
        <div className="pt-5 border-t border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-bold text-orange-400">
                Signaux de cadence & antécédents
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              {signal.isImmediateRematch && (
                <span className="text-red-400 flex items-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5" /> Revanche immédiate
                </span>
              )}
              {signal.hasRecentH2H && !signal.isImmediateRematch && (
                <span className="text-orange-400 flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5" /> H2H rapproché
                </span>
              )}
              {signal.isTwoLeggedTie && (
                <span className="text-purple-300 flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5" /> {signal.legType === 'SECOND_LEG' ? 'Match retour' : 'Match aller'}
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-white/80 leading-relaxed">
            {signal.tacticalImpactSummary}
          </p>
        </div>
      )}

      {/* 4. Absences Quantifiées (% G+A) */}
      {absences && (
        <div className="pt-5 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white">
              <UserMinus className="w-4 h-4 text-red-400" />
              <span className="text-xs font-bold">Absences & impact production (% G+A)</span>
            </div>
            {absences.defenseVulnerability && (
              <span className="text-xs font-mono text-white/75">
                {absences.defenseVulnerability}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['home', 'away'] as const).map((side) => {
              const list = absences[side] || [];
              const teamLabel = side === 'home' ? result.match.homeTeam : result.match.awayTeam;
              return (
                <div key={side} className="space-y-2">
                  <p className="text-xs font-semibold text-white/65">Absences {teamLabel}</p>
                  {list.length > 0 ? (
                    <div className="space-y-2">
                      {list.map((abs, idx) => (
                        <div key={idx} className="bg-black/30 p-3 rounded-xl border border-white/10 flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-white">{abs.name}</span>
                              <span className="text-[11px] text-white/55 font-mono">({abs.position})</span>
                              {abs.pctGa !== undefined && (
                                <span className="text-[11px] text-orange-400 font-mono font-semibold tabular-nums">{abs.pctGa}% prod.</span>
                              )}
                            </div>
                            <p className="text-xs text-white/65 mt-0.5">{abs.comment}</p>
                          </div>
                          <span className={`text-[11px] font-mono font-bold shrink-0 ${
                            abs.impactLevel === 'CRITICAL' ? 'text-red-400' : 'text-white/60'
                          }`}>
                            {abs.impactLevel}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-white/50 bg-black/25 p-3 rounded-xl border border-white/10">
                      Aucune absence majeure chiffrée.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
