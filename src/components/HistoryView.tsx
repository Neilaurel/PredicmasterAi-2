import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { 
  Clock, Trash2, Loader2, Check, Activity, ChevronRight, Target, 
  HelpCircle, BarChart3, TrendingUp, Award, Search, Filter, Flame, Zap, Shield, Globe, ExternalLink 
} from 'lucide-react';
import { AnalysisResult, View, Sport, SPORT_LABELS } from '../types';
import { calculateValidationStats } from '../utils/calculations';

interface HistoryViewProps {
  history: AnalysisResult[];
  bets?: any[];
  selectedHistoryIds: string[];
  isDeletingSelection: boolean;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  toggleHistorySelection: (id: string) => void;
  deleteSelectedHistory: () => void;
  deleteHistoryItem: (id: string) => void;
  selectAllHistory: () => void;
  setResult: (res: AnalysisResult) => void;
  setView: (view: View) => void;
  formatLocalTime: (timestamp: number) => string;
  getMatchStatus: (timestamp: number) => 'live' | 'upcoming' | 'past';
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  bets = [],
  selectedHistoryIds,
  isDeletingSelection,
  confirmDeleteId,
  setConfirmDeleteId,
  toggleHistorySelection,
  deleteSelectedHistory,
  deleteHistoryItem,
  selectAllHistory,
  setResult,
  setView,
  formatLocalTime,
  getMatchStatus,
}) => {
  const [showValidation, setShowValidation] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState<'all' | Sport>('all');
  const [marketFilter, setMarketFilter] = useState<'all' | 'value' | 'high_confidence' | 'rematch'>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'confidence_desc' | 'ev_desc'>('date_desc');

  const stats = useMemo(() => calculateValidationStats(bets, history), [bets, history]);

  // Filtered and sorted history list
  const filteredHistory = useMemo(() => {
    // 0. Déduplication stricte par ID pour garantir des clés React 100% uniques
    const seenIds = new Set<string>();
    const uniqueHistory: AnalysisResult[] = [];
    for (const item of history) {
      if (!item || !item.id) continue;
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        uniqueHistory.push(item);
      }
    }

    return uniqueHistory.filter((item) => {
      // 1. Search Query (Home, Away, Competition)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const homeMatch = item.match?.homeTeam?.toLowerCase().includes(q);
        const awayMatch = item.match?.awayTeam?.toLowerCase().includes(q);
        const compMatch = item.match?.competition?.toLowerCase().includes(q);
        if (!homeMatch && !awayMatch && !compMatch) return false;
      }

      // 2. Sport Filter
      if (sportFilter !== 'all') {
        const itemSport = item.sport || (item.match as any)?.sport || 'football';
        if (itemSport !== sportFilter) return false;
      }

      // 3. Market / Signal Filter
      if (marketFilter === 'value') {
        const hasValuePred = Array.isArray(item.predictions) && item.predictions.some(p => (p.edgeNoVig ?? p.edge ?? 0) > 0);
        const isVal = hasValuePred || !!item.qualitative?.analystVerdict?.valueBet;
        if (!isVal) return false;
      } else if (marketFilter === 'high_confidence') {
        const topConf = item.predictions?.[0]?.confidence ?? 0;
        const confRating = item.qualitative?.analystVerdict?.confidenceRating ?? 0;
        if (topConf < 65 && confRating < 8) return false;
      } else if (marketFilter === 'rematch') {
        const isRematch = item.contextualSignals?.isImmediateRematch || item.contextualSignals?.isTwoLeggedTie;
        if (!isRematch) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'confidence_desc') {
        const confA = a.predictions?.[0]?.confidence ?? (a.qualitative?.analystVerdict?.confidenceRating ?? 0) * 10;
        const confB = b.predictions?.[0]?.confidence ?? (b.qualitative?.analystVerdict?.confidenceRating ?? 0) * 10;
        return confB - confA;
      }
      if (sortBy === 'ev_desc') {
        const evA = a.predictions?.[0]?.edgeNoVig ?? a.predictions?.[0]?.edge ?? 0;
        const evB = b.predictions?.[0]?.edgeNoVig ?? b.predictions?.[0]?.edge ?? 0;
        return evB - evA;
      }
      // default date_desc
      const tA = a.match?.timestamp || a.timestamp || 0;
      const tB = b.match?.timestamp || b.timestamp || 0;
      return tB - tA;
    });
  }, [history, searchQuery, sportFilter, marketFilter, sortBy]);

  return (
    <motion.div 
      key="history" 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      className="space-y-6"
      id="history-view-container"
    >
      {/* Header View */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4" id="history-view-header">
        <div>
          <h2 className="text-2xl font-black uppercase tracking-tight text-white flex items-center gap-2.5">
            Historique & Archives des Analyses
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
              {filteredHistory.length} / {history.length}
            </span>
          </h2>
          <p className="text-xs text-white/40 font-medium mt-0.5">
            Consultez, filtrez et ré-inspectez vos fiches de modélisation mathématique antérieures.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" id="history-header-actions">
            <button 
              onClick={selectAllHistory}
              className="text-[10px] font-black uppercase px-3 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-white/70 hover:text-white transition-all"
              id="select-all-history-btn"
            >
              {selectedHistoryIds.length === history.length ? 'Tout désélectionner' : 'Tout sélectionner'}
            </button>
            {selectedHistoryIds.length > 0 && (
              <button 
                onClick={deleteSelectedHistory}
                disabled={isDeletingSelection}
                className="text-[10px] font-black uppercase px-3.5 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-lg shadow-red-500/20"
                id="delete-selected-history-btn"
              >
                {isDeletingSelection ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Supprimer ({selectedHistoryIds.length})
              </button>
            )}
            <button
              onClick={() => setShowValidation(!showValidation)}
              className={`text-[10px] font-black uppercase px-3.5 py-2 rounded-xl border transition-all flex items-center gap-1.5 ${
                showValidation 
                  ? 'bg-orange-500 text-black border-orange-500 font-black shadow-lg shadow-orange-500/20' 
                  : 'bg-white/5 border-white/10 text-white hover:bg-white/10 font-bold'
              }`}
              id="toggle-validation-stats-btn"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {showValidation ? 'Masquer Métriques' : 'Validation Statistique'}
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      {history.length > 0 && (
        <div className="bg-[#111827] border border-white/10 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
            {/* Search Input */}
            <div className="flex-1 flex items-center bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 w-full focus-within:border-orange-500/50">
              <Search className="w-4 h-4 text-white/30 mr-2 shrink-0" />
              <input
                type="text"
                placeholder="Filtrer par équipe ou compétition..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-xs text-white placeholder:text-white/30 w-full"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="text-white/40 hover:text-white text-xs px-1">
                  ✕
                </button>
              )}
            </div>

            {/* Sport Selector (6 sports) */}
            <div className="flex flex-wrap bg-black/50 p-1 rounded-xl border border-white/10 shrink-0 gap-1">
              <button
                onClick={() => setSportFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  sportFilter === 'all' ? 'bg-orange-500 text-black' : 'text-white/40 hover:text-white'
                }`}
              >
                Tous
              </button>
              {(Object.keys(SPORT_LABELS) as Sport[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSportFilter(s)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                    sportFilter === s ? 'bg-orange-500 text-black' : 'text-white/40 hover:text-white'
                  }`}
                >
                  {SPORT_LABELS[s].shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Filter Tags & Sorting */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-white/40 font-bold uppercase text-[9px] mr-1">Filtre :</span>
              {[
                { id: 'all', label: 'Toutes les fiches' },
                { id: 'value', label: '⚡ Value Bets' },
                { id: 'high_confidence', label: '🔥 Confiance ≥ 65%' },
                { id: 'rematch', label: '🛡️ Revanches & A/R' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setMarketFilter(f.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                    marketFilter === f.id
                      ? 'bg-white/15 text-white border-white/30'
                      : 'bg-white/5 text-white/50 border-white/5 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-white/40 font-bold uppercase text-[9px]">Trier par :</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-black/60 border border-white/10 text-white text-[10px] font-bold rounded-lg px-2 py-1 outline-none focus:border-orange-500/50"
              >
                <option value="date_desc">Plus récents</option>
                <option value="confidence_desc">Probabilité Top Total</option>
                <option value="ev_desc">Meilleur Edge (+EV)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Validation Panel */}
      {history.length > 0 && showValidation && (
        <motion.div 
          initial={{ opacity: 0, height: 0 }} 
          animate={{ opacity: 1, height: 'auto' }} 
          exit={{ opacity: 0, height: 0 }}
          className="bg-[#111827] border border-white/10 rounded-2xl p-6 space-y-6 overflow-hidden shadow-xl"
          id="validation-stats-panel"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-4">
            <div>
              <h3 className="text-base font-black uppercase tracking-wider flex items-center gap-2 text-white">
                <Target className="w-5 h-5 text-orange-500" />
                Double-Validation Statistique Globale (Brier Score & RMSE)
              </h3>
              <p className="text-xs text-white/40 font-medium">Évaluation de la calibration probabiliste et de la précision mathématique du modèle Dixon-Coles.</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-white/60">
              <span className="px-2.5 py-1 bg-white/5 rounded-lg border border-white/10">{stats.matchedCount} Matchs validés</span>
              <span className="text-white/20">/</span>
              <span>{stats.predictionsCount} Prédictions totales</span>
            </div>
          </div>

          {stats.matchedCount === 0 ? (
            <div className="p-5 bg-orange-500/5 rounded-xl border border-orange-500/10 flex items-start gap-3" id="stats-unmatched-warning">
              <HelpCircle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs">
                <h4 className="font-black uppercase tracking-wider text-orange-400">Données de validation en attente</h4>
                <p className="text-white/60 leading-relaxed">
                  Pour calculer le Brier Score et l'erreur quadratique moyenne (RMSE), renseignez le score réel dans l'onglet <strong>Bankroll</strong> pour vos paris terminés.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="stats-dashboard-grid">
              {/* Card 1: Brier Score */}
              <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-2">
                <p className="text-[9px] text-white/40 uppercase font-black tracking-wider flex items-center justify-between">
                  <span>Brier Score (Calibrage)</span>
                  <Award className="w-4 h-4 text-orange-400" />
                </p>
                <div className="text-2xl font-black font-mono text-white">{stats.brierScoreWin}</div>
                <p className="text-[10px] text-white/40">
                  {stats.brierScoreWin < 0.15 ? '🟢 Excellent calibrage probabiliste' : '🟠 Calibrage satisfaisant'}
                </p>
              </div>

              {/* Card 2: RMSE goals error */}
              <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-2">
                <p className="text-[9px] text-white/40 uppercase font-black tracking-wider flex items-center justify-between">
                  <span>Écart Moyen Buts (RMSE)</span>
                  <Target className="w-4 h-4 text-orange-400" />
                </p>
                <div className="text-2xl font-black font-mono text-white">{stats.rmseTotal} <span className="text-xs text-white/40">buts</span></div>
                <p className="text-[10px] text-white/40">
                  Dom: <strong className="text-white">{stats.rmseHome}</strong> | Ext: <strong className="text-white">{stats.rmseAway}</strong>
                </p>
              </div>

              {/* Card 3: Value Bet ROI */}
              <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-2">
                <p className="text-[9px] text-white/40 uppercase font-black tracking-wider flex items-center justify-between">
                  <span>ROI Value Bets</span>
                  <TrendingUp className="w-4 h-4 text-green-400" />
                </p>
                <div className={`text-2xl font-black font-mono ${stats.valueBetsROI >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {stats.valueBetsROI >= 0 ? '+' : ''}{stats.valueBetsROI}%
                </div>
                <p className="text-[10px] text-white/40">
                  {stats.valueBetsCount} ticket(s) Value Bet investis
                </p>
              </div>
            </div>
          )}
        </motion.div>
      )}
      
      {/* History Grid */}
      {filteredHistory.length === 0 ? (
        <div className="text-center py-16 bg-[#111827] rounded-2xl border border-dashed border-white/10" id="no-history-fallback">
          <Clock className="w-10 h-10 text-white/10 mx-auto mb-3" />
          <p className="text-white/40 font-bold text-sm" id="no-history-text">
            {history.length === 0 ? "Aucune analyse récente enregistrée." : "Aucun match ne correspond à vos filtres de recherche."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="history-grid">
          {filteredHistory.map((res, index) => {
            const lambdaTotal =
              res.base10Stats?.TR?.lambdaTotal ??
              res.base10Stats?.S12?.lambdaTotal ??
              ((res.quantitativeData?.homeLambdaFinal ?? 0) + (res.quantitativeData?.awayLambdaFinal ?? 0));
            const topPred = res.predictions?.[0];
            const q2Passed = res.quantifiedContext?.q2Passed ?? res.quantitativeData?.qualScore?.home ?? 0;
            const q2Total = res.quantifiedContext?.q2Total ?? res.quantitativeData?.qualScore?.away ?? 6;
            const conf = topPred?.confidence;
            const edgeVal = topPred?.edgeNoVig ?? topPred?.edge;
            const sportTag = SPORT_LABELS[res.sport || 'football']?.shortLabel || res.sport || 'Foot';

            return (
              <div 
                key={`${res.id}_${index}`} 
                onClick={() => { setResult(res); setView('analyze'); }} 
                className={`bg-[#111827] border rounded-2xl p-5 transition-all cursor-pointer group relative ${
                  selectedHistoryIds.includes(res.id) 
                    ? 'border-orange-500 ring-2 ring-orange-500/20 bg-[#161d2f]' 
                    : 'border-white/10 hover:border-orange-500/50 hover:bg-[#131b2c]'
                }`}
                id={`history-card-${res.id}`}
              >
                {/* Header */}
                <div className="flex justify-between items-start mb-3" id={`history-card-header-${res.id}`}>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleHistorySelection(res.id);
                      }}
                      className={`w-5 h-5 rounded flex items-center justify-center border transition-all ${
                        selectedHistoryIds.includes(res.id) 
                          ? 'bg-orange-500 border-orange-500 text-black' 
                          : 'bg-white/5 border-white/10 hover:border-white/30 text-transparent'
                      }`}
                      id={`history-select-btn-${res.id}`}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <div className="px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-orange-500/10 text-orange-400 border border-orange-500/20">
                      {sportTag} · {res.isBatch ? "Audit Groupé" : (res.match?.competition || "Compétition")}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-white/40 font-mono" id={`timestamp-${res.id}`}>
                      {res.timestamp ? new Date(res.timestamp).toLocaleDateString() : "--/--/----"}
                    </span>
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      {confirmDeleteId === res.id ? (
                        <div className="flex items-center gap-1.5 bg-red-500 rounded-lg p-1 animate-in fade-in duration-150">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteHistoryItem(res.id);
                              setConfirmDeleteId(null);
                            }}
                            className="text-[8px] font-black uppercase px-2 py-0.5 bg-white text-red-500 rounded"
                          >
                            Confirmer
                          </button>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="text-[8px] font-black uppercase px-2 py-0.5 text-white"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(res.id);
                          }}
                          className="p-1 hover:bg-red-500/20 text-white/30 hover:text-red-400 rounded-lg transition-colors"
                          title="Supprimer cette analyse"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Match Title */}
                <h4 className="font-black text-base text-white mb-3" id={`teams-${res.id}`}>
                  {(res.match?.homeTeam || "Match")} vs {(res.match?.awayTeam || "Inconnu")}
                </h4>

                {/* Quantitative Totals Summary */}
                <div className="grid grid-cols-3 gap-2 bg-black/40 p-2.5 rounded-xl border border-white/5 mb-3 text-center">
                  <div>
                    <span className="text-[8px] text-white/40 block">λ Total (10m)</span>
                    <span className="text-xs font-mono font-bold text-white">{lambdaTotal.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[8px] text-white/40 block">Top Total</span>
                    <span className="text-[11px] font-mono font-black text-orange-400 truncate block px-1">
                      {topPred ? topPred.type : 'NO BET'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[8px] text-white/40 block">Grille Q²</span>
                    <span className="text-xs font-mono font-bold text-white">{q2Passed}/{q2Total}</span>
                  </div>
                </div>

                {/* Verified Sources Pill & Footer Tags */}
                {res.sources && res.sources.length > 0 && (
                  <div className="mb-3 pt-2 border-t border-white/5 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[9px] font-black uppercase text-blue-400/80 flex items-center gap-1 mr-1">
                      <Globe className="w-2.5 h-2.5" /> Sources Vérifiées ({res.sources.length}) :
                    </span>
                    {res.sources.slice(0, 3).map((src, idx) => {
                      const fullUrl = src.url?.startsWith('http') ? src.url : `https://${src.url || 'www.sofascore.com'}`;
                      return (
                        <a
                          key={idx}
                          href={fullUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/20 text-[9px] text-blue-300 font-bold hover:bg-blue-500/20 hover:text-white transition-all flex items-center gap-1"
                          title={src.name}
                        >
                          <span className="truncate max-w-[110px]">{src.name}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                        </a>
                      );
                    })}
                  </div>
                )}

                {/* Footer Tags */}
                <div className="flex items-center justify-between pt-1 text-[10px]" id={`history-card-footer-${res.id}`}>
                  <div className="flex items-center gap-2">
                    {conf !== undefined && (
                      <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-400 font-mono font-bold">
                        {conf}% @{topPred?.odd?.toFixed(2)}
                      </span>
                    )}
                    {edgeVal !== undefined && edgeVal > 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-bold flex items-center gap-0.5">
                        <Zap className="w-2.5 h-2.5" /> +{edgeVal.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div className="text-orange-400 group-hover:translate-x-1 transition-transform flex items-center gap-1 font-bold">
                    <span>Inspecter</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
