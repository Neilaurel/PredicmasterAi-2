import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Search, Trophy, Calendar, Clock, Check, Flame, RefreshCw, BrainCircuit,
  Loader2, CheckSquare, Square, ExternalLink
} from 'lucide-react';
import { Sport, View, SPORT_LABELS } from '../types';

interface ExplorerViewProps {
  explorerMatches: any[];
  isExploring: boolean;
  sport: Sport;
  setSport: (sport: Sport) => void;
  handleExplore: () => void;
  selectedMatches: any[];
  toggleMatchSelection: (match: any) => void;
  handleBatchAnalyze: () => void;
  isBatchAnalyzing: boolean;
  batchProgress: number;
  setHomeQuery: (q: string) => void;
  setAwayQuery: (q: string) => void;
  setView: (view: View) => void;
  handleAnalyze: (isLive?: boolean) => void;
}

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  explorerMatches,
  isExploring,
  sport,
  setSport,
  handleExplore,
  selectedMatches,
  toggleMatchSelection,
  handleBatchAnalyze,
  isBatchAnalyzing,
  batchProgress,
  setHomeQuery,
  setAwayQuery,
  setView,
  handleAnalyze
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'time' | 'competition' | 'odds'>('time');
  const [hasOddsOnly, setHasOddsOnly] = useState<boolean>(false);

  useEffect(() => {
    if ((!explorerMatches || explorerMatches.length === 0) && !isExploring) {
      handleExplore();
    }
  }, [sport]);

  const availableLeagues = useMemo(() => {
    if (!explorerMatches || !Array.isArray(explorerMatches)) return [];
    const leagues = new Set<string>();
    explorerMatches.forEach(m => {
      if (m.competition) leagues.add(m.competition);
    });
    return Array.from(leagues);
  }, [explorerMatches]);

  const hasPairedOdds = (m: any) =>
    typeof m.overOdd === 'number' &&
    m.overOdd > 1 &&
    typeof m.underOdd === 'number' &&
    m.underOdd > 1;

  const pairedOddsCount = useMemo(() => {
    if (!explorerMatches || !Array.isArray(explorerMatches)) return 0;
    return explorerMatches.filter(hasPairedOdds).length;
  }, [explorerMatches]);

  const filteredMatches = useMemo(() => {
    if (!explorerMatches || !Array.isArray(explorerMatches)) return [];
    return explorerMatches
      .filter(m => {
        if (hasOddsOnly && !hasPairedOdds(m)) return false;
        const home = (m.homeTeam || m.home || '').toLowerCase();
        const away = (m.awayTeam || m.away || '').toLowerCase();
        const comp = (m.competition || '').toLowerCase();
        const q = searchTerm.toLowerCase();
        const matchesSearch = !q || home.includes(q) || away.includes(q) || comp.includes(q);
        const matchesLeague = selectedLeague === 'all' || m.competition === selectedLeague;
        return matchesSearch && matchesLeague;
      })
      .sort((a, b) => {
        if (sortBy === 'competition') return (a.competition || '').localeCompare(b.competition || '');
        if (sortBy === 'odds') {
          const oddA = a.overOdd || a.totalsLine || 0;
          const oddB = b.overOdd || b.totalsLine || 0;
          return oddB - oddA;
        }
        return `${a.date || ''}T${a.time || ''}`.localeCompare(`${b.date || ''}T${b.time || ''}`);
      });
  }, [explorerMatches, searchTerm, selectedLeague, sortBy, hasOddsOnly]);

  const areAllFilteredSelected = filteredMatches.length > 0 &&
    filteredMatches.every(fm => {
      const h = fm.homeTeam || fm.home;
      const a = fm.awayTeam || fm.away;
      return selectedMatches.some(sm => (sm.homeTeam || sm.home) === h && (sm.awayTeam || sm.away) === a);
    });

  const handleToggleSelectAll = () => {
    if (areAllFilteredSelected) {
      filteredMatches.forEach(fm => {
        const h = fm.homeTeam || fm.home;
        const a = fm.awayTeam || fm.away;
        if (selectedMatches.some(sm => (sm.homeTeam || sm.home) === h && (sm.awayTeam || sm.away) === a)) {
          toggleMatchSelection(fm);
        }
      });
    } else {
      filteredMatches.forEach(fm => {
        const h = fm.homeTeam || fm.home;
        const a = fm.awayTeam || fm.away;
        if (!selectedMatches.some(sm => (sm.homeTeam || sm.home) === h && (sm.awayTeam || sm.away) === a)) {
          toggleMatchSelection(fm);
        }
      });
    }
  };

  const handleSelectQuotedMatches = () => {
    const quoted = filteredMatches.filter(hasPairedOdds);
    quoted.slice(0, 10).forEach(fm => {
      const h = fm.homeTeam || fm.home;
      const a = fm.awayTeam || fm.away;
      if (!selectedMatches.some(sm => (sm.homeTeam || sm.home) === h && (sm.awayTeam || sm.away) === a)) {
        toggleMatchSelection(fm);
      }
    });
  };

  return (
    <motion.div key="explorer" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black uppercase italic tracking-tighter">
            Match <span className="text-orange-500">Explorer</span>
          </h2>
          <p className="text-white/40 text-xs font-bold uppercase tracking-widest mt-2">
            Vrais matchs à venir · Cotes appariées Over/Under ({pairedOddsCount} cotés)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedMatches.length > 0 && (
            <button
              onClick={() => handleBatchAnalyze()}
              disabled={isBatchAnalyzing}
              className="flex items-center gap-2 bg-orange-500 text-black px-5 py-2 rounded-full font-black uppercase text-xs tracking-widest hover:bg-orange-400 transition-all shadow-[0_0_15px_rgba(249,115,22,0.3)]"
            >
              {isBatchAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flame className="w-4 h-4" />}
              Analyser la sélection ({selectedMatches.length})
            </button>
          )}
          {(Object.keys(SPORT_LABELS) as Sport[]).map((s) => (
            <button
              key={s}
              onClick={() => setSport(s)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
                sport === s
                  ? 'bg-orange-500 border-orange-500 text-black'
                  : 'border-white/10 text-white/50 hover:border-white/30'
              }`}
            >
              {SPORT_LABELS[s].shortLabel}
            </button>
          ))}
          <button
            onClick={handleExplore}
            disabled={isExploring}
            className="p-2.5 bg-white/5 border border-white/10 rounded-full hover:bg-white/10 transition-all text-white/80"
            title="Actualiser les matchs réels"
          >
            <RefreshCw className={`w-4 h-4 ${isExploring ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="bg-[#16191E] border border-white/10 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
          <input
            type="text"
            placeholder="Rechercher une équipe ou une ligue..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-orange-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <button
            onClick={() => setHasOddsOnly((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap shrink-0 tabular-nums ${
              hasOddsOnly
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
            }`}
          >
            Cotes O/U ({pairedOddsCount})
          </button>

          {pairedOddsCount > 0 && (
            <button
              onClick={handleSelectQuotedMatches}
              className="px-3 py-2 rounded-xl text-xs font-bold border bg-white/5 border-white/10 text-orange-400 hover:border-orange-500/40 transition-all whitespace-nowrap shrink-0"
              title="Sélectionner jusqu'à 10 matchs disposant déjà de cotes Over/Under appariées"
            >
              +EV Cotés
            </button>
          )}

          {availableLeagues.length > 0 && (
            <select
              value={selectedLeague}
              onChange={(e) => setSelectedLeague(e.target.value)}
              className="bg-white/5 border border-white/10 text-white/80 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500/50"
            >
              <option value="all" className="bg-[#16191E] text-white">Toutes les ligues ({explorerMatches?.length || 0})</option>
              {availableLeagues.map(l => (
                <option key={l} value={l} className="bg-[#16191E] text-white">{l}</option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-white/5 border border-white/10 text-white/80 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500/50"
          >
            <option value="time" className="bg-[#16191E] text-white">Trier par Heure</option>
            <option value="competition" className="bg-[#16191E] text-white">Trier par Compétition</option>
            <option value="odds" className="bg-[#16191E] text-white">Trier par Cotes Over</option>
          </select>

          {filteredMatches.length > 0 && (
            <button
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 px-3 py-2 bg-white/5 border border-white/10 hover:bg-white/10 text-white/70 text-xs rounded-xl transition-all font-bold whitespace-nowrap shrink-0"
            >
              {areAllFilteredSelected ? <CheckSquare className="w-3.5 h-3.5 text-orange-500" /> : <Square className="w-3.5 h-3.5" />}
              <span>{areAllFilteredSelected ? "Tout désélectionner" : "Tout sélectionner"}</span>
            </button>
          )}
        </div>
      </div>

      {isBatchAnalyzing && (
        <div className="bg-white/5 border border-orange-500/30 rounded-3xl p-6 mb-8">
          <div className="flex justify-between items-center mb-2">
            <p className="text-xs font-black uppercase tracking-widest text-orange-500">Audit groupé Totals-Only en cours...</p>
            <p className="text-xs font-mono text-white/40">{Math.round(batchProgress)}%</p>
          </div>
          <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
            <div className="bg-orange-500 h-full transition-all duration-500" style={{ width: `${batchProgress}%` }} />
          </div>
        </div>
      )}

      {isExploring ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="bg-[#16191E] border border-white/10 rounded-3xl p-6">
              <div className="h-4 bg-white/5 rounded w-1/3 mb-4" />
              <div className="flex justify-between items-center mb-6">
                <div className="w-12 h-12 bg-white/5 rounded-full" />
                <div className="h-4 bg-white/5 rounded w-1/4" />
                <div className="w-12 h-12 bg-white/5 rounded-full" />
              </div>
              <div className="h-10 bg-white/5 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="bg-[#16191E] border border-white/10 rounded-3xl p-12 text-center">
          <Trophy className="w-12 h-12 text-white/20 mx-auto mb-4" />
          <h3 className="text-lg font-black uppercase tracking-wide mb-2">Aucun match réel trouvé</h3>
          <p className="text-xs text-white/40 max-w-sm mx-auto mb-6">
            Modifiez votre filtre ou actualisez pour récupérer le calendrier officiel en temps réel.
          </p>
          <button
            onClick={handleExplore}
            className="px-6 py-2.5 bg-orange-500 text-black font-black text-xs uppercase tracking-widest rounded-full hover:bg-orange-400 transition-all"
          >
            Actualiser les matchs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMatches.map((match, idx) => {
            const homeName = match.homeTeam || match.home || 'Domicile';
            const awayName = match.awayTeam || match.away || 'Extérieur';
            const isSelected = selectedMatches.some(
              m => (m.homeTeam || m.home) === homeName && (m.awayTeam || m.away) === awayName
            );
            return (
              <motion.div
                key={`${homeName}_${awayName}_${idx}`}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(idx * 0.03, 0.3) }}
                onClick={() => toggleMatchSelection(match)}
                className={`bg-[#16191E] border rounded-3xl p-6 transition-all group cursor-pointer relative ${
                  isSelected
                    ? 'border-orange-500 ring-2 ring-orange-500/20'
                    : 'border-white/10 hover:border-orange-500/30'
                }`}
              >
                <div className="absolute top-4 right-4 z-10">
                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                    isSelected
                      ? 'bg-orange-500 border-orange-500 text-black'
                      : 'bg-white/5 border-white/10 text-transparent'
                  }`}>
                    <Check className="w-4 h-4" />
                  </div>
                </div>

                <div className="flex justify-between items-center mb-4 pr-8">
                  <span className="text-[10px] font-black uppercase text-orange-500 bg-orange-500/10 px-2 py-1 rounded max-w-[140px] truncate">
                    {match.competition}
                  </span>
                  <div className="flex items-center gap-1.5 text-white/40">
                    <Calendar className="w-3 h-3" />
                    <span className="text-[10px] font-bold">
                      {match?.date && !isNaN(new Date(match.date).getTime())
                        ? new Date(match.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
                        : match.date || '--/--'}
                    </span>
                    {match.time && (
                      <>
                        <Clock className="w-3 h-3 ml-1" />
                        <span className="text-[10px] font-bold">{match.time}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center mb-5">
                  <div className="text-center flex-1 min-w-0">
                    <div className="w-11 h-11 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-2 text-lg font-black group-hover:bg-orange-500 group-hover:text-black transition-colors">
                      {homeName[0]}
                    </div>
                    <p className="text-xs font-black uppercase truncate px-1">{homeName}</p>
                  </div>
                  <div className="px-3 text-white/20 font-black italic">VS</div>
                  <div className="text-center flex-1 min-w-0">
                    <div className="w-11 h-11 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-2 text-lg font-black group-hover:bg-orange-500 group-hover:text-black transition-colors">
                      {awayName[0]}
                    </div>
                    <p className="text-xs font-black uppercase truncate px-1">{awayName}</p>
                  </div>
                </div>

                {/* Cotes Appariées Total Over/Under */}
                <div className="grid grid-cols-3 gap-2 mb-5">
                  <div className="bg-white/5 border border-white/5 rounded-xl p-2 text-center">
                    <p className="text-[8px] font-black text-white/40 uppercase mb-0.5">Ligne Total</p>
                    <p className="text-xs font-bold text-white">{match.totalsLine ?? 'N/A'}</p>
                  </div>
                  <div className="bg-white/5 border border-white/5 rounded-xl p-2 text-center">
                    <p className="text-[8px] font-black text-white/40 uppercase mb-0.5">Over</p>
                    <p className="text-xs font-bold text-emerald-400">
                      {match.overOdd ? `@${Number(match.overOdd).toFixed(2)}` : 'NC'}
                    </p>
                  </div>
                  <div className="bg-white/5 border border-white/5 rounded-xl p-2 text-center">
                    <p className="text-[8px] font-black text-white/40 uppercase mb-0.5">Under</p>
                    <p className="text-xs font-bold text-orange-400">
                      {match.underOdd ? `@${Number(match.underOdd).toFixed(2)}` : 'NC'}
                    </p>
                  </div>
                </div>

                {(match.bookmaker || match.sourceUrl) && (
                  <div className="flex items-center justify-between text-[10px] text-white/40 mb-3 px-1">
                    <span>{match.bookmaker || 'Source officielle'}</span>
                    {match.sourceUrl && (
                      <a
                        href={match.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-blue-400 hover:underline inline-flex items-center gap-1"
                      >
                        Source <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setHomeQuery(homeName);
                    setAwayQuery(awayName);
                    setView('analyze');
                    setTimeout(() => handleAnalyze(), 100);
                  }}
                  className="w-full bg-white/5 hover:bg-orange-500 border border-white/10 hover:border-orange-500 text-white hover:text-black py-3 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all flex items-center justify-center gap-2"
                >
                  <BrainCircuit className="w-4 h-4" />
                  Auditer les Totaux
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
