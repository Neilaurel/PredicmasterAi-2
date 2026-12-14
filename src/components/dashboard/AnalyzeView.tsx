import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Radio, Clock, CheckCircle2, AlertTriangle, Loader2,
  Target, Cpu, Activity, Globe
} from 'lucide-react';
import { AnalysisResult, Sport, View, Prediction, MatchInfo, MetricType, RecentMatch } from '../../types';
import { MatchSearchSection } from './MatchSearchSection';
import { MatchHeroSection } from './MatchHeroSection';
import { MathPillar } from './MathPillar';
import { MonteCarloCard } from './MonteCarloCard';
import { RecentMatchesTable } from './RecentMatchesTable';
import { QualitativePillar } from './QualitativePillar';
import { MatchDeepDetails } from './MatchDeepDetails';
import { GeminiErrorCard } from '../GeminiErrorCard';

interface LiveLogEntry {
  time: string;
  action: string;
  logType: string;
  details?: string;
}

const PROGRESS_MILESTONES = [
  { key: 'espn', label: 'ESPN & Flux', keywords: ['espn', 'flux', 'initial', 'collecte'] },
  { key: 'odds', label: 'Cotes O/U', keywords: ['cote', 'odds', 'the-odds', 'normalis'] },
  { key: 'search', label: 'Web Search', keywords: ['search', 'web', 'rattrapage', 'extraction'] },
  { key: 'math', label: 'Calculs Poisson', keywords: ['calcul', 'dixon', 'poisson', 'calibr', 'math'] },
  { key: 'report', label: 'Rapport IA', keywords: ['rapport', 'final', 'synth'] }
];

type ResultTab = 'picks' | 'math' | 'context' | 'sources';

interface BatchRow {
  home: string;
  away: string;
}

interface AnalyzeViewProps {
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
  
  result: AnalysisResult | null;
  error: string | null;
  
  // Handlers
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
  onAddToCoupon?: (pred: Prediction, match: MatchInfo) => void;
  currency?: string;
  calculateIdealStake?: (conf: number, odd?: number) => number;
}

export const AnalyzeView: React.FC<AnalyzeViewProps> = ({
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
  history = [],
  result,
  error,
  onHalfGoalChange,
  onMatchUpdate,
  onAddToCoupon,
  currency = '€',
  calculateIdealStake
}) => {
  const [liveMatchLabel, setLiveMatchLabel] = useState<string>('');
  const [liveLogs, setLiveLogs] = useState<LiveLogEntry[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [activeResultTab, setActiveResultTab] = useState<ResultTab>('picks');

  useEffect(() => {
    setActiveResultTab('picks');
  }, [result?.id]);

  useEffect(() => {
    const handleStreamEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      if (detail.type === 'start') {
        setLiveMatchLabel(detail.matchName || '');
        setLiveLogs([]);
        setElapsedSeconds(0);
      } else if (detail.type === 'log') {
        setLiveLogs((prev) => [
          ...prev.slice(-11),
          {
            time: detail.time || new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            action: detail.action || 'Progression',
            logType: detail.logType || 'info',
            details: detail.details
          }
        ]);
      }
    };
    window.addEventListener('smartpick-chatbot-event', handleStreamEvent);
    return () => window.removeEventListener('smartpick-chatbot-event', handleStreamEvent);
  }, []);

  useEffect(() => {
    if (!isAnalyzing) return;
    const startTs = Date.now();
    setElapsedSeconds(0);
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTs) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isAnalyzing]);

  const latestLog = liveLogs.length > 0 ? liveLogs[liveLogs.length - 1] : null;
  const activeMilestoneIndex = React.useMemo(() => {
    if (liveLogs.length === 0) return 0;
    let highest = 0;
    for (const log of liveLogs) {
      const text = `${log.action} ${log.details || ''}`.toLowerCase();
      PROGRESS_MILESTONES.forEach((m, idx) => {
        if (m.keywords.some((kw) => text.includes(kw))) {
          if (idx > highest) highest = idx;
        }
      });
    }
    return highest;
  }, [liveLogs]);

  const formatElapsed = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const resultTabs: { id: ResultTab; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'picks', label: 'Synthèse & Picks', icon: Target },
    { id: 'math', label: 'Maths & Matrices', icon: Cpu },
    { id: 'context', label: 'Forme & Contexte', icon: Activity },
    { id: 'sources', label: 'Sources & Audit', icon: Globe }
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4">
      {/* 1. Zone de Recherche / Saisie des Équipes */}
      <MatchSearchSection 
        sport={sport}
        view={view}
        setView={setView}
        homeQuery={homeQuery}
        setHomeQuery={setHomeQuery}
        awayQuery={awayQuery}
        setAwayQuery={setAwayQuery}
        isAnalyzing={isAnalyzing}
        handleAnalyze={handleAnalyze}
        isBatchMode={isBatchMode}
        setIsBatchMode={setIsBatchMode}
        batchRows={batchRows}
        setBatchRows={setBatchRows}
        isBatchAnalyzing={isBatchAnalyzing}
        batchProgress={batchProgress}
        searchStartDate={searchStartDate}
        setSearchStartDate={setSearchStartDate}
        searchEndDate={searchEndDate}
        setSearchEndDate={setSearchEndDate}
        onClear={onClear}
        metricType={metricType}
        history={history}
      />

      {/* 1B. Live SSE & Analysis Progress Banner */}
      {isAnalyzing && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-4xl mx-auto mb-8 bg-[#111827] border border-orange-500/30 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 shrink-0">
                <Radio className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
                  Collecte & Audit Temps Réel
                </p>
                <p className="text-sm font-bold text-white truncate">
                  {liveMatchLabel || `${homeQuery || 'Équipe Dom.'} vs ${awayQuery || 'Équipe Ext.'}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 font-mono text-xs font-bold text-white/85 tabular-nums whitespace-nowrap shrink-0">
              <Clock className="w-3.5 h-3.5 text-orange-400" />
              <span>{formatElapsed(elapsedSeconds)}</span>
            </div>
          </div>

          {/* Stepper Milestones */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PROGRESS_MILESTONES.map((milestone, idx) => {
              const isDone = idx < activeMilestoneIndex;
              const isCurrent = idx === activeMilestoneIndex;
              return (
                <div
                  key={milestone.key}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                    isDone
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : isCurrent
                      ? 'bg-orange-500/15 border-orange-500/40 text-orange-300'
                      : 'bg-white/[0.02] border-white/10 text-white/45'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-current shrink-0 opacity-40" />
                  )}
                  <span className="truncate">{milestone.label}</span>
                </div>
              );
            })}
          </div>

          {/* Latest Action + Recent Log Tail */}
          <div className="bg-black/40 border border-white/10 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white truncate">
                {latestLog ? latestLog.action : 'Connexion au flux ESPN et calcul des probabilités...'}
              </span>
              {latestLog?.time && (
                <span className="font-mono text-[11px] text-white/50 tabular-nums shrink-0">{latestLog.time}</span>
              )}
            </div>
            {latestLog?.details && (
              <p className="text-xs text-white/65 leading-snug">{latestLog.details}</p>
            )}
            {liveLogs.length > 1 && (
              <div className="pt-2 mt-2 border-t border-white/10 space-y-1 max-h-24 overflow-y-auto">
                {liveLogs.slice(-4, -1).reverse().map((log, i) => (
                  <div key={i} className="flex items-center gap-2 text-[11px] text-white/55 font-mono">
                    <span className="tabular-nums shrink-0">{log.time}</span>
                    {log.logType === 'warning' || log.logType === 'error' ? (
                      <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                    ) : null}
                    <span className="truncate">{log.action}{log.details ? ` — ${log.details}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* 2. Message d'erreur */}
      {error && (
        <div className="max-w-4xl mx-auto mb-8">
          <GeminiErrorCard 
            error={error} 
            onRetry={() => handleAnalyze(view === 'live', true)} 
          />
        </div>
      )}

      {/* 3. Résultat structuré en 4 onglets propres */}
      {result && (
        <motion.div 
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          <MatchHeroSection result={result} />

          {/* Result Navigation Tabs */}
          {!result.isBatch && (
            <div className="flex items-center gap-1.5 p-1.5 bg-[#16191E] border border-white/10 rounded-2xl overflow-x-auto no-scrollbar">
              {resultTabs.map((tab) => {
                const isActive = activeResultTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveResultTab(tab.id)}
                    className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-orange-500 text-black'
                        : 'text-white/65 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <tab.icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeResultTab === 'picks' && (
            <MatchDeepDetails
              result={result}
              section="picks"
              onAddToCoupon={onAddToCoupon}
              currency={currency}
              calculateIdealStake={calculateIdealStake}
            />
          )}

          {activeResultTab === 'math' && (
            <div className="space-y-6">
              <MathPillar result={result} sport={sport} />
              <MonteCarloCard result={result} />
            </div>
          )}

          {activeResultTab === 'context' && (
            <div className="space-y-6">
              <RecentMatchesTable
                result={result}
                onHalfGoalChange={onHalfGoalChange}
                onMatchUpdate={onMatchUpdate}
              />
              <QualitativePillar result={result} />
              <MatchDeepDetails
                result={result}
                section="context"
                onAddToCoupon={onAddToCoupon}
                currency={currency}
                calculateIdealStake={calculateIdealStake}
              />
            </div>
          )}

          {activeResultTab === 'sources' && (
            <MatchDeepDetails
              result={result}
              section="sources"
              onAddToCoupon={onAddToCoupon}
              currency={currency}
              calculateIdealStake={calculateIdealStake}
            />
          )}
        </motion.div>
      )}
    </div>
  );
};
