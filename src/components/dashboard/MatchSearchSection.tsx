import React, { useEffect, useState, useCallback } from 'react';
import {
  Home, Shield, Zap, Table, Plus, Trash2,
  Loader2, Calendar, RefreshCw, Radio,
  Play, ExternalLink, Clock
} from 'lucide-react';
import { Sport, View, MetricType, METRIC_LABELS, SPORT_LABELS, UpcomingRealMatch } from '../../types';
import { TeamAutoCompleteInput } from '../TeamAutoCompleteInput';

interface BatchRow {
  home: string;
  away: string;
}

interface MatchSearchSectionProps {
  sport: Sport;
  view: View;
  setView?: (view: View) => void;
  homeQuery: string;
  setHomeQuery: (val: string) => void;
  awayQuery: string;
  setAwayQuery: (val: string) => void;
  isAnalyzing: boolean;
  handleAnalyze: (isLive?: boolean, force?: boolean) => void;
  isBatchMode: boolean;
  setIsBatchMode: (val: boolean) => void;
  batchRows: BatchRow[];
  setBatchRows: (rows: BatchRow[]) => void;
  isBatchAnalyzing: boolean;
  batchProgress: number;
  searchStartDate: string;
  setSearchStartDate: (val: string) => void;
  searchEndDate: string;
  setSearchEndDate: (val: string) => void;
  onClear: () => void;
  metricType?: MetricType;
  history?: any[];
}

export const MatchSearchSection: React.FC<MatchSearchSectionProps> = ({
  sport,
  view,
  setView,
  homeQuery,
  setHomeQuery,
  awayQuery,
  setAwayQuery,
  isAnalyzing,
  handleAnalyze,
  isBatchMode,
  setIsBatchMode,
  batchRows,
  setBatchRows,
  isBatchAnalyzing,
  batchProgress,
  searchStartDate,
  setSearchStartDate,
  searchEndDate,
  setSearchEndDate,
  onClear,
  metricType = 'goals',
  history = []
}) => {
  const isLive = view === 'live';
  const sportMeta = SPORT_LABELS[sport] || SPORT_LABELS.football;
  const unitLabel = METRIC_LABELS[metricType]?.label || sportMeta.unitLabel;

  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingRealMatch[]>([]);
  const [isLoadingUpcoming, setIsLoadingUpcoming] = useState(false);
  const [upcomingError, setUpcomingError] = useState<string | null>(null);

  const fetchUpcomingMatches = useCallback(async (forceRefresh = false) => {
    setIsLoadingUpcoming(true);
    setUpcomingError(null);
    try {
      const params = new URLSearchParams({ sport });
      if (searchStartDate) params.set('startDate', searchStartDate.slice(0, 10));
      if (searchEndDate) params.set('endDate', searchEndDate.slice(0, 10));
      if (forceRefresh) params.set('force', 'true');

      const resp = await fetch(`/api/sports/upcoming-matches?${params.toString()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      setUpcomingMatches(Array.isArray(data.matches) ? data.matches : []);
    } catch (err: any) {
      setUpcomingMatches([]);
      setUpcomingError(err?.message || 'Impossible de charger les prochains matchs réels.');
    } finally {
      setIsLoadingUpcoming(false);
    }
  }, [sport, searchStartDate, searchEndDate]);

  useEffect(() => {
    fetchUpcomingMatches(false);
  }, [fetchUpcomingMatches]);

  const handleSelectUpcoming = (m: UpcomingRealMatch) => {
    setHomeQuery(m.homeTeam);
    setAwayQuery(m.awayTeam);
  };

  return (
    <div className="w-full max-w-4xl mx-auto mb-8 space-y-5">
      {/* Main Search Card */}
      <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs text-white/75 flex-wrap">
            <span className="font-bold text-white">{sportMeta.label}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="font-mono text-white/60">{sportMeta.periodLabels.join(' / ')}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="text-orange-400 font-semibold">Totaux {unitLabel}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {setView && (
              <div className="flex items-center p-1 bg-black/50 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setView('analyze')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    !isLive ? 'bg-orange-500 text-black font-bold' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Avant-match
                </button>
                <button
                  type="button"
                  onClick={() => setView('live')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isLive ? 'bg-red-500 text-white font-bold' : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  <span>En direct</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsBatchMode(!isBatchMode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isBatchMode
                  ? 'bg-orange-500 text-black border-orange-500 font-bold'
                  : 'bg-white/5 text-white/70 hover:text-white border-white/10'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>{isBatchMode ? 'Mode Unitaire' : 'Mode Lot'}</span>
            </button>
          </div>
        </div>

        {isBatchMode ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white/80">
                Liste des rencontres à analyser (Totaux {unitLabel})
              </span>
              <button
                type="button"
                onClick={() => setBatchRows([...batchRows, { home: '', away: '' }])}
                className="flex items-center gap-1 bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 px-3 py-1.5 rounded-lg text-xs font-semibold border border-orange-500/30 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
              {batchRows.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2 bg-black/30 p-2.5 rounded-xl border border-white/10">
                  <span className="w-6 text-center text-xs font-mono tabular-nums text-white/40">{idx + 1}</span>
                  <TeamAutoCompleteInput
                    value={row.home}
                    onChange={(val) => {
                      const updated = [...batchRows];
                      updated[idx] = { ...updated[idx], home: val };
                      setBatchRows(updated);
                    }}
                    placeholder={sport === 'tennis' ? 'Joueur 1' : 'Équipe Domicile'}
                    sport={sport}
                    history={history}
                    inputClassName="w-full bg-black/50 border border-white/10 rounded-lg py-2 px-3 text-xs font-semibold text-white focus:outline-none focus:border-orange-500/50"
                  />
                  <span className="text-xs font-mono text-white/30">VS</span>
                  <TeamAutoCompleteInput
                    value={row.away}
                    onChange={(val) => {
                      const updated = [...batchRows];
                      updated[idx] = { ...updated[idx], away: val };
                      setBatchRows(updated);
                    }}
                    placeholder={sport === 'tennis' ? 'Joueur 2' : 'Équipe Extérieur'}
                    sport={sport}
                    history={history}
                    inputClassName="w-full bg-black/50 border border-white/10 rounded-lg py-2 px-3 text-xs font-semibold text-white focus:outline-none focus:border-orange-500/50"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = batchRows.filter((_, i) => i !== idx);
                      setBatchRows(updated.length > 0 ? updated : [{ home: '', away: '' }]);
                    }}
                    className="p-2 text-white/40 hover:text-red-400 cursor-pointer"
                    aria-label="Retirer la ligne"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => handleAnalyze(isLive)}
                disabled={isBatchAnalyzing || batchRows.every((r) => !r.home.trim())}
                className="w-full py-3.5 bg-orange-500 hover:bg-orange-400 text-black font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                {isBatchAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-black" />}
                <span>Analyser {batchRows.filter((r) => r.home.trim()).length} matchs</span>
              </button>
              {isBatchAnalyzing && (
                <div className="w-full bg-white/5 h-2 rounded overflow-hidden border border-white/10">
                  <div className="h-full bg-orange-500 transition-all" style={{ width: `${batchProgress}%` }} />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row items-stretch gap-3">
              <div className="flex-1 relative">
                <TeamAutoCompleteInput
                  value={homeQuery}
                  onChange={setHomeQuery}
                  onKeyDown={(e) => e.key === 'Enter' && handleAnalyze(isLive)}
                  placeholder={sport === 'tennis' ? 'Joueur 1 (ex: Sinner, Alcaraz...)' : 'Équipe Domicile (ex: Arsenal, Lakers...)'}
                  sport={sport}
                  history={history}
                  leftIcon={<Home className="w-4 h-4 text-white/40" />}
                  inputClassName="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 focus:outline-none focus:border-orange-500/60 text-sm font-semibold text-white transition-colors placeholder:text-white/35"
                />
              </div>

              <div className="flex items-center justify-center px-1">
                <span className="text-white/35 font-mono font-bold text-xs">VS</span>
              </div>

              <div className="flex-1 relative">
                <TeamAutoCompleteInput
                  value={awayQuery}
                  onChange={setAwayQuery}
                  onKeyDown={(e) => e.key === 'Enter' && handleAnalyze(isLive)}
                  placeholder={sport === 'tennis' ? 'Joueur 2 (ex: Djokovic, Medvedev...)' : 'Équipe Extérieur (ex: Chelsea, Celtics...)'}
                  sport={sport}
                  history={history}
                  leftIcon={<Shield className="w-4 h-4 text-white/40" />}
                  inputClassName="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 focus:outline-none focus:border-orange-500/60 text-sm font-semibold text-white transition-colors placeholder:text-white/35"
                />
              </div>

              <button
                type="button"
                onClick={() => handleAnalyze(isLive)}
                disabled={isAnalyzing || !homeQuery.trim()}
                className={`px-6 py-3.5 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2 min-w-[165px] cursor-pointer whitespace-nowrap shrink-0 ${
                  isLive ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-orange-500 hover:bg-orange-400 text-black'
                } disabled:bg-white/5 disabled:text-white/30 disabled:cursor-not-allowed`}
              >
                {isAnalyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>{isLive ? 'Analyser Direct' : 'Analyser'}</span>
                  </>
                )}
              </button>
            </div>

            {(homeQuery || awayQuery) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClear}
                  className="text-xs font-medium text-white/55 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Effacer la saisie</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Prochains Matchs Réels (avec fenêtre de dates directement liée) */}
      <div className="bg-[#12151B] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-orange-400 shrink-0" />
            <h4 className="text-sm font-bold text-white">
              Affiches à venir ({sportMeta.label})
            </h4>
            {upcomingMatches.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-white/50">
                · {upcomingMatches.length} trouvées
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={searchStartDate ? searchStartDate.slice(0, 10) : ''}
              onChange={(e) => setSearchStartDate(e.target.value)}
              aria-label="Date de début"
              className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-white/85 font-mono text-xs focus:outline-none focus:border-orange-500/50"
            />
            <span className="text-white/40">à</span>
            <input
              type="date"
              value={searchEndDate ? searchEndDate.slice(0, 10) : ''}
              onChange={(e) => setSearchEndDate(e.target.value)}
              aria-label="Date de fin"
              className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-white/85 font-mono text-xs focus:outline-none focus:border-orange-500/50"
            />
            <button
              type="button"
              onClick={() => fetchUpcomingMatches(true)}
              disabled={isLoadingUpcoming}
              className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUpcoming ? 'animate-spin text-orange-400' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {isLoadingUpcoming ? (
          <div className="flex items-center justify-center py-6 gap-2 text-xs text-white/60 font-mono">
            <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
            <span>Chargement des rencontres officielles...</span>
          </div>
        ) : upcomingError ? (
          <div className="py-4 text-center text-xs text-rose-400 font-mono">
            {upcomingError}
          </div>
        ) : upcomingMatches.length === 0 ? (
          <div className="py-4 text-center text-xs text-white/55">
            Aucun match vérifié sur cette fenêtre — saisissez directement deux équipes ci-dessus.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcomingMatches.slice(0, 6).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectUpcoming(m)}
                className="text-left bg-black/30 hover:bg-white/[0.04] border border-white/10 hover:border-orange-500/40 rounded-xl p-3.5 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-white/55">
                  <span className="truncate font-semibold text-orange-400">{m.competition}</span>
                  <span className="shrink-0 flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {m.date}{m.time ? ` · ${m.time}` : ''}
                  </span>
                </div>

                <div className="text-xs font-bold text-white leading-snug">
                  <span className="group-hover:text-orange-300 transition-colors">{m.homeTeam}</span>
                  <span className="text-white/35 mx-1.5 font-mono">vs</span>
                  <span className="group-hover:text-orange-300 transition-colors">{m.awayTeam}</span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] font-mono tabular-nums">
                  {m.totalsLine ? (
                    <span className="text-emerald-400 font-semibold">
                      O/U {m.totalsLine} · @{m.overOdd?.toFixed(2) || '—'} / @{m.underOdd?.toFixed(2) || '—'}
                    </span>
                  ) : (
                    <span className="text-white/45 font-sans">Pré-remplir la rencontre</span>
                  )}
                  {m.sourceUrl && /^https?:\/\//i.test(m.sourceUrl) && (
                    <a
                      href={m.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-blue-400 hover:text-blue-300 inline-flex items-center"
                      title="Source officielle"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
