import React from 'react';
import { Calendar, Activity, Trophy, AlertCircle } from 'lucide-react';
import { AnalysisResult, SPORT_LABELS } from '../../types';

interface MatchHeroSectionProps {
  result: AnalysisResult;
}

export const MatchHeroSection: React.FC<MatchHeroSectionProps> = ({ result }) => {
  const getMatchStatus = (timestamp?: number) => {
    if (!timestamp) return 'upcoming';
    const now = Date.now();
    const diff = timestamp - now;
    if (diff < -7200000) return 'past';
    if (diff <= 0 && diff >= -7200000) return 'live';
    return 'upcoming';
  };

  const formatLocalTime = (timestamp?: number) => {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (result.isBatch) return null;

  const status = getMatchStatus(result.match.timestamp);
  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;
  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6Main = result.base6VenueStats?.TR || result.base6VenueStats?.S12;
  const lambdaTotal10 = base10Main
    ? base10Main.lambdaTotal
    : (result.quantitativeData?.homeLambdaFinal || 0) + (result.quantitativeData?.awayLambdaFinal || 0);
  const lambdaTotal6 = base6Main?.lambdaTotal;
  const totalsLines = result.totalsOdds || result.match?.odds?.totalsLines || [];
  const topPrediction = result.predictions?.[0];

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6 mb-6 space-y-5">
      {/* Header Metadata Row (unboxed typographic separators) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10 text-xs text-white/70">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-bold text-orange-400">
            {sportMeta.label} · Totaux
          </span>
          <span aria-hidden="true" className="text-white/25">·</span>
          <span className="inline-flex items-center gap-1.5 text-white font-semibold">
            <Trophy className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span>{result.match.competition || 'Compétition Officielle'}</span>
          </span>
          <span aria-hidden="true" className="text-white/25">·</span>
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-white/70">
            <Calendar className="w-3.5 h-3.5 text-white/50 shrink-0" />
            <span>{result.match.date}</span>
          </span>
          {result.match.timestamp ? (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-white/80">
                <Activity className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>{formatLocalTime(result.match.timestamp)}</span>
              </span>
            </>
          ) : null}
        </div>

        <span
          className={`text-xs font-semibold ${
            status === 'live' ? 'text-rose-400' : status === 'upcoming' ? 'text-white/70' : 'text-white/50'
          }`}
        >
          {status === 'live' ? 'En Direct' : status === 'upcoming' ? 'À venir' : 'Terminé'}
        </span>
      </div>

      {/* NO BET or Missing Odds Notice */}
      {result.noBetReason && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{result.noBetReason}</span>
        </div>
      )}

      {/* Main Fixture Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Teams */}
        <div className="md:col-span-7 flex items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-mono text-white/55 block mb-1">
              {result.sport === 'tennis' ? 'Joueur 1' : 'Domicile'}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
              {result.match?.homeTeam || 'Équipe Domicile'}
            </h2>
            <span className="text-xs font-mono tabular-nums text-orange-400 font-semibold block mt-1">
              λ Att : {(base10Main?.lambdaHome ?? result.quantitativeData?.homeLambdaFinal ?? 0).toFixed(2)} {sportMeta.unitLabel.toLowerCase()}
            </span>
          </div>

          <div className="text-center px-2 shrink-0">
            <span className="text-xs font-mono text-white/35 font-bold">VS</span>
          </div>

          <div className="flex-1 text-right min-w-0">
            <span className="text-[11px] font-mono text-white/55 block mb-1">
              {result.sport === 'tennis' ? 'Joueur 2' : 'Extérieur'}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
              {result.match?.awayTeam || 'Équipe Extérieur'}
            </h2>
            <span className="text-xs font-mono tabular-nums text-blue-400 font-semibold block mt-1">
              λ Att : {(base10Main?.lambdaAway ?? result.quantitativeData?.awayLambdaFinal ?? 0).toFixed(2)} {sportMeta.unitLabel.toLowerCase()}
            </span>
          </div>
        </div>

        {/* Projected Totals Stat (Bi-Bases) */}
        <div className="md:col-span-5 md:border-l md:border-white/10 md:pl-6 flex flex-col items-start md:items-center justify-center">
          <span className="text-[11px] font-mono text-white/60 mb-1.5">
            Projection Bi-Bases ({sportMeta.unitLabel})
          </span>
          <div className="flex items-baseline gap-5">
            <div>
              <span className="text-[11px] font-mono text-white/50 block">10 matchs</span>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-white">
                {lambdaTotal10.toFixed(2)}
              </span>
            </div>
            {lambdaTotal6 !== undefined && (
              <>
                <span className="text-white/20">|</span>
                <div>
                  <span className="text-[11px] font-mono text-white/50 block">6m lieu</span>
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-cyan-400">
                    {lambdaTotal6.toFixed(2)}
                  </span>
                </div>
              </>
            )}
          </div>
          {topPrediction ? (
            <span className="text-xs font-mono tabular-nums text-emerald-400 font-semibold mt-2">
              Top : {topPrediction.type} @{topPrediction.odd.toFixed(2)}
            </span>
          ) : (
            <span className="text-xs font-mono text-amber-400 font-semibold mt-2">
              NO BET — Seuil Value non atteint
            </span>
          )}
        </div>
      </div>

      {/* Paired Market Lines Footer */}
      {totalsLines.length > 0 && (
        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono tabular-nums">
          <span className="text-white/55 font-sans font-semibold">Cotes O/U :</span>
          {totalsLines.slice(0, 6).map((l, i) => (
            <span key={i} className="text-white/85">
              <strong className="text-orange-400">{l.period}</strong>{' '}
              {l.scope === 'common' ? '' : l.scope === 'home' ? 'Dom ' : 'Ext '}
              {l.line} (O @{l.overOdd.toFixed(2)} / U @{l.underOdd.toFixed(2)})
              {i < Math.min(totalsLines.length, 6) - 1 && (
                <span className="text-white/25 ml-4" aria-hidden="true">·</span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
