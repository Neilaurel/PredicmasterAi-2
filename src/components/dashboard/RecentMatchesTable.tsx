import React, { useState } from 'react';
import { History, ExternalLink } from 'lucide-react';
import { AnalysisResult, RecentMatch, SPORT_LABELS } from '../../types';
import { formatIsoDate, parseHalfScores } from '../../utils/matchNormalizer';

interface RecentMatchesTableProps {
  result: AnalysisResult;
  onHalfGoalChange: (
    team: 'home' | 'away',
    matchIdx: number,
    half: 'MT1' | 'MT2',
    type: 'scored' | 'conceded',
    value: number
  ) => void;
  onMatchUpdate?: (
    team: 'home' | 'away',
    matchIdx: number,
    updates: Partial<RecentMatch>
  ) => void;
}

export const RecentMatchesTable: React.FC<RecentMatchesTableProps> = ({
  result,
  onHalfGoalChange,
  onMatchUpdate
}) => {
  const [activeTab, setActiveTab] = useState<'home' | 'away'>('home');
  const [sampleMode, setSampleMode] = useState<'10m' | '6m'>('10m');

  if (result.isBatch || !result.recentMatches) return null;

  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;
  const isHockey = result.sport === 'hockey';
  const isTennis = result.sport === 'tennis';
  const p1ColLabel = isTennis ? 'Set 1' : isHockey ? 'P1' : '1MT';
  const p2ColLabel = isTennis ? 'Set 2' : isHockey ? 'P2+P3' : '2MT';
  const ftColLabel = isTennis ? 'S1+S2' : 'TR';

  const homeList =
    sampleMode === '6m'
      ? (result.venueMatches?.home && result.venueMatches.home.length > 0
          ? result.venueMatches.home
          : result.recentMatches.home.filter((m) => m.isHome).slice(0, 6))
      : result.recentMatches.home || [];

  const awayList =
    sampleMode === '6m'
      ? (result.venueMatches?.away && result.venueMatches.away.length > 0
          ? result.venueMatches.away
          : result.recentMatches.away.filter((m) => !m.isHome).slice(0, 6))
      : result.recentMatches.away || [];

  const renderMatchRow = (m: RecentMatch, i: number, teamType: 'home' | 'away') => {
    const scores = parseHalfScores(m);
    const isoDate = formatIsoDate(m.date, i, m.timestamp);
    const cleanOpp = (m.opponent || m.opponentTeam || `Adversaire M${i + 1}`).replace(/\s*\((D|E|DOM|EXT)\)\s*$/i, '').trim();
    const isMissingHT = scores.mt1Scored === 'N/A' || scores.mt1Conceded === 'N/A';

    const updateOpponentName = (newName: string) => {
      if (!onMatchUpdate || sampleMode === '6m') return;
      const venueTag = m.isHome ? '(D)' : '(E)';
      const stripped = newName.replace(/\s*\((D|E|DOM|EXT)\)\s*$/i, '').trim();
      onMatchUpdate(teamType, i, {
        opponent: `${stripped} ${venueTag}`,
        opponentTeam: stripped
      });
    };

    const toggleVenue = () => {
      if (!onMatchUpdate || sampleMode === '6m') return;
      const nextIsHome = !m.isHome;
      const nextTag = nextIsHome ? '(D)' : '(E)';
      onMatchUpdate(teamType, i, {
        isHome: nextIsHome,
        targetIsHome: nextIsHome,
        opponent: `${cleanOpp} ${nextTag}`
      });
    };

    const handleDirectFTChange = (field: 'scored' | 'conceded', raw: string) => {
      if (!onMatchUpdate || sampleMode === '6m') return;
      const parsed = Math.max(0, parseInt(raw, 10) || 0);
      const nextScored = field === 'scored' ? parsed : (m.goalsScored ?? 0);
      const nextConceded = field === 'conceded' ? parsed : (m.goalsConceded ?? 0);
      onMatchUpdate(teamType, i, {
        goalsScored: nextScored,
        goalsConceded: nextConceded,
        targetGoalsFT: nextScored,
        opponentGoalsFT: nextConceded,
        score: `${nextScored}-${nextConceded}`
      });
    };

    const outcomeLabel = m.result === 'W' ? 'W' : m.result === 'D' ? 'D' : 'L';
    const outcomeClass =
      m.result === 'W'
        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
        : m.result === 'D'
        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
        : 'bg-rose-500/20 text-rose-400 border border-rose-500/30';

    const editable = sampleMode === '10m';

    return (
      <tr key={i} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
        <td className="py-2 px-1.5 text-white/40 font-mono tabular-nums text-[10px]">{i + 1}</td>

        <td className="py-2 px-1.5 whitespace-nowrap">
          {editable ? (
            <input
              type="date"
              value={isoDate}
              onChange={(e) => {
                if (!onMatchUpdate || !e.target.value) return;
                const ts = Date.parse(e.target.value);
                onMatchUpdate(teamType, i, {
                  date: e.target.value,
                  timestamp: isNaN(ts) ? m.timestamp : ts
                });
              }}
              className="bg-black/30 border border-white/10 rounded px-1.5 py-0.5 text-white/75 font-mono tabular-nums text-[10px] focus:outline-none focus:border-orange-500/50"
              aria-label={`Date match ${i + 1}`}
            />
          ) : (
            <span className="text-[10px] font-mono text-white/70">{isoDate}</span>
          )}
        </td>

        <td className="py-2 px-1.5">
          <span className="text-[11px] font-medium text-white/65 truncate max-w-[100px] inline-block" title={m.competition || 'Officiel'}>
            {m.surface ? `${m.competition || 'ATP/WTA'} (${m.surface})` : (m.competition || 'Officiel')}
          </span>
        </td>

        <td className="py-2 px-1.5">
          <div className="flex items-center gap-1.5">
            <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded shrink-0 ${outcomeClass}`} title="Win (W) · Draw (D) · Lost (L)">
              {outcomeLabel}
            </span>
            {editable ? (
              <input
                type="text"
                value={cleanOpp}
                onChange={(e) => updateOpponentName(e.target.value)}
                className="bg-transparent border-b border-transparent hover:border-white/20 focus:border-orange-500/60 focus:outline-none text-[11px] font-semibold text-white min-w-[90px] max-w-[140px] truncate"
                aria-label={`Adversaire match ${i + 1}`}
              />
            ) : (
              <span className="text-[11px] font-semibold text-white truncate max-w-[140px]">{cleanOpp}</span>
            )}
            <button
              type="button"
              onClick={toggleVenue}
              disabled={!editable}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border shrink-0 transition-colors ${
                editable ? 'cursor-pointer' : 'cursor-default opacity-80'
              } ${
                m.isHome
                  ? 'bg-orange-500/15 text-orange-400 border-orange-500/30'
                  : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
              }`}
            >
              {m.isHome ? 'DOM' : 'EXT'}
            </button>
          </div>
        </td>

        {/* Period 1 */}
        <td className="py-2 px-1.5 text-center font-mono tabular-nums text-[11px]">
          {isMissingHT ? (
            <button
              type="button"
              disabled={!editable}
              onClick={() => editable && onHalfGoalChange(teamType, i, 'MT1', 'scored', 0)}
              className="text-amber-400/80 hover:text-amber-300 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 cursor-pointer disabled:cursor-default"
              title="Période absente de la source officielle (N/A) — exclue des moyennes MT"
            >
              N/A
            </button>
          ) : editable ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={200}
                value={scores.mt1Scored}
                onChange={(e) => onHalfGoalChange(teamType, i, 'MT1', 'scored', Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-9 text-center bg-black/40 border border-white/10 rounded text-white font-bold py-0.5 focus:outline-none focus:border-orange-500"
              />
              <span className="text-white/30">/</span>
              <input
                type="number"
                min={0}
                max={200}
                value={scores.mt1Conceded}
                onChange={(e) => onHalfGoalChange(teamType, i, 'MT1', 'conceded', Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-9 text-center bg-black/40 border border-white/10 rounded text-white font-bold py-0.5 focus:outline-none focus:border-orange-500"
              />
            </div>
          ) : (
            <span className="text-white font-bold">{scores.mt1Scored}/{scores.mt1Conceded}</span>
          )}
        </td>

        {/* Period 2 */}
        <td className="py-2 px-1.5 text-center font-mono tabular-nums text-[11px]">
          {isMissingHT || scores.mt2Scored === 'N/A' ? (
            <span className="text-white/35 text-[10px]">N/A</span>
          ) : editable ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={200}
                value={scores.mt2Scored}
                onChange={(e) => onHalfGoalChange(teamType, i, 'MT2', 'scored', Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-9 text-center bg-black/40 border border-white/10 rounded text-white font-bold py-0.5 focus:outline-none focus:border-orange-500"
              />
              <span className="text-white/30">/</span>
              <input
                type="number"
                min={0}
                max={200}
                value={scores.mt2Conceded}
                onChange={(e) => onHalfGoalChange(teamType, i, 'MT2', 'conceded', Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-9 text-center bg-black/40 border border-white/10 rounded text-white font-bold py-0.5 focus:outline-none focus:border-orange-500"
              />
            </div>
          ) : (
            <span className="text-white font-bold">{scores.mt2Scored}/{scores.mt2Conceded}</span>
          )}
        </td>

        {/* Full Time */}
        <td className="py-2 px-1.5 text-center font-mono tabular-nums text-[11px]">
          {editable ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={300}
                value={m.goalsScored ?? 0}
                onChange={(e) => handleDirectFTChange('scored', e.target.value)}
                className="w-9 text-center bg-black/50 border border-white/15 rounded text-orange-400 font-black py-0.5 focus:outline-none focus:border-orange-500"
              />
              <span className="text-white/30">/</span>
              <input
                type="number"
                min={0}
                max={300}
                value={m.goalsConceded ?? 0}
                onChange={(e) => handleDirectFTChange('conceded', e.target.value)}
                className="w-9 text-center bg-black/50 border border-white/15 rounded text-white font-black py-0.5 focus:outline-none focus:border-orange-500"
              />
            </div>
          ) : (
            <span className="text-orange-400 font-black">{m.goalsScored ?? 0}/{m.goalsConceded ?? 0}</span>
          )}
        </td>

        <td className="py-2 px-1.5 text-right">
          {m.sourceUrl && /^https?:\/\//i.test(m.sourceUrl) ? (
            <a
              href={m.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-400/80 hover:text-orange-300 inline-flex items-center gap-1 text-[10px] underline decoration-orange-500/30 underline-offset-2 transition-colors"
              title={`Source vérifiable : ${m.sourceUrl}`}
            >
              <span>Lien</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          ) : (
            <span className="text-white/30 text-[10px] font-mono">Non vérifié</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="bg-[#12151B] border border-white/10 rounded-2xl p-5 mb-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 mb-5 border-b border-white/5">
        <div className="flex items-center gap-2 text-white">
          <History className="w-4 h-4 text-orange-400" />
          <h3 className="font-bold uppercase tracking-wide text-sm text-white">
            {sampleMode === '10m'
              ? `Base 10m Consécutifs (${sportMeta.unitLabel} Marqués / Encaissés)`
              : `Base 6m ${isTennis ? 'Même Surface' : 'Domicile / Extérieur'} (${sportMeta.label})`}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-black/50 p-0.5 rounded-xl border border-white/10 text-[10px] font-mono">
            <button
              type="button"
              onClick={() => setSampleMode('10m')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                sampleMode === '10m' ? 'bg-orange-500 text-black font-black' : 'text-white/50 hover:text-white'
              }`}
            >
              Base 10m Éditable
            </button>
            <button
              type="button"
              onClick={() => setSampleMode('6m')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                sampleMode === '6m' ? 'bg-cyan-500 text-black font-black' : 'text-white/50 hover:text-white'
              }`}
            >
              Base 6m {isTennis ? 'Surface' : 'Lieu'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="flex md:hidden gap-2 mb-4">
        <button
          onClick={() => setActiveTab('home')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold uppercase transition-all border ${
            activeTab === 'home' ? 'bg-orange-500 text-black border-orange-500 font-black' : 'bg-white/5 text-white/60 border-white/10'
          }`}
        >
          {result.match.homeTeam}
        </button>
        <button
          onClick={() => setActiveTab('away')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold uppercase transition-all border ${
            activeTab === 'away' ? 'bg-orange-500 text-black border-orange-500 font-black' : 'bg-white/5 text-white/60 border-white/10'
          }`}
        >
          {result.match.awayTeam}
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className={`space-y-3 ${activeTab === 'away' ? 'hidden md:block' : 'block'}`}>
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
              {result.match.homeTeam} ({isTennis ? 'J1' : 'DOM'})
            </span>
            <span className="text-[10px] font-mono tabular-nums text-white/40">
              {homeList.length}/{sampleMode === '10m' ? 10 : 6} matchs
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[9px] font-mono uppercase text-white/40 bg-white/[0.02]">
                  <th className="py-2 px-1.5">#</th>
                  <th className="py-2 px-1.5">Date</th>
                  <th className="py-2 px-1.5">Comp.</th>
                  <th className="py-2 px-1.5">Adversaire · Lieu</th>
                  <th className="py-2 px-1.5 text-center">{p1ColLabel}</th>
                  <th className="py-2 px-1.5 text-center">{p2ColLabel}</th>
                  <th className="py-2 px-1.5 text-center">{ftColLabel}</th>
                  <th className="py-2 px-1.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody>{homeList.map((m, i) => renderMatchRow(m, i, 'home'))}</tbody>
            </table>
          </div>
        </div>

        <div className={`space-y-3 ${activeTab === 'home' ? 'hidden md:block' : 'block'}`}>
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              {result.match.awayTeam} ({isTennis ? 'J2' : 'EXT'})
            </span>
            <span className="text-[10px] font-mono tabular-nums text-white/40">
              {awayList.length}/{sampleMode === '10m' ? 10 : 6} matchs
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[9px] font-mono uppercase text-white/40 bg-white/[0.02]">
                  <th className="py-2 px-1.5">#</th>
                  <th className="py-2 px-1.5">Date</th>
                  <th className="py-2 px-1.5">Comp.</th>
                  <th className="py-2 px-1.5">Adversaire · Lieu</th>
                  <th className="py-2 px-1.5 text-center">{p1ColLabel}</th>
                  <th className="py-2 px-1.5 text-center">{p2ColLabel}</th>
                  <th className="py-2 px-1.5 text-center">{ftColLabel}</th>
                  <th className="py-2 px-1.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody>{awayList.map((m, i) => renderMatchRow(m, i, 'away'))}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
