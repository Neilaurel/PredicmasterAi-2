/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense } from 'react';
import { 
  AlertCircle, Loader2, BrainCircuit, Coins
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

// Lazy-loaded Views
const Course = lazy(() => import('./components/Course').then(m => ({ default: m.Course })));
const MathExplainer = lazy(() => import('./components/MathExplainer').then(m => ({ default: m.MathExplainer })));
const LogsView = lazy(() => import('./components/LogsView').then(m => ({ default: m.LogsView })));
const BankrollView = lazy(() => import('./components/BankrollView').then(m => ({ default: m.BankrollView })));
const HistoryView = lazy(() => import('./components/HistoryView').then(m => ({ default: m.HistoryView })));
const CouponView = lazy(() => import('./components/CouponView').then(m => ({ default: m.CouponView })));

import { Header } from './components/layout/Header';
import { ChatbotInterface } from './components/ChatbotInterface';
import { SettingsView } from './components/SettingsView';
import { ExplorerView } from './components/ExplorerView';
import { ValueBetScanner } from './components/ValueBetScanner';
import { AnalyzeView } from './components/dashboard/AnalyzeView';
import { CommunityUpdatesView } from './components/CommunityUpdatesView';
import { SheetEditorModal } from './components/modals/SheetEditorModal';

// Hooks & Contexts
import { useCoupon } from './hooks/useCoupon';
import { useBankroll } from './hooks/useBankroll';
import { useToast } from './context/ToastContext';
import { useFirestoreSync } from './hooks/useFirestoreSync';

// Types & Constants
import { 
  Sport, View, AnalysisResult, Bet, LogStep, AnalysisLog, Prediction, MetricType, RecentMatch, ValueBetScanItem, SPORT_LABELS 
} from './types';

// Services & Utilities
import { executeMatchAnalysis } from './services/analysisEngine';
import { runBatchAnalysis, analyzeCombinationReport } from './services/batchAnalysisService';
import { verifyBetOutcome } from './services/couponService';
import { syncAnalysisToSheets, fetchValuesFromSheets } from './services/sheetsSync';
import { recalculateAnalysis } from './utils/calculations';
import { syncOfflineQueue } from './utils/offlineQueue';

// Firebase
import { 
  auth, googleProvider, signInWithPopup, onAuthStateChanged, User
} from './firebase';

class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    (this as any).state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    const self = this as any;
    if (self.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0F12] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#16191E] border border-white/10 rounded-3xl p-8 text-center">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-6" />
            <h1 className="text-2xl font-black mb-4 uppercase tracking-tight">Une erreur est survenue</h1>
            <p className="text-white/60 mb-6 font-bold">L'application a rencontré un problème inattendu.</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full bg-orange-500 text-black py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-orange-400 transition-all"
            >
              Recharger l'application
            </button>
          </div>
        </div>
      );
    }
    return self.props.children;
  }
}

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const [view, setView] = useState<View>('analyze');
  const [sport, setSport] = useState<Sport>('football');
  const [homeQuery, setHomeQuery] = useState('');
  const [awayQuery, setAwayQuery] = useState('');
  const [batchRows, setBatchRows] = useState([{ home: '', away: '' }]);
  const [isMultiMode, setIsMultiMode] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isVerifying, setIsVerifying] = useState<string | null>(null);
  const [isVerifyingBatch, setIsVerifyingBatch] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metricType, setMetricType] = useState<MetricType>('goals');
  const [liveAlerts, setLiveAlerts] = useState<ValueBetScanItem[]>([]);

  // Auth & Profile
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [primaryModel, setPrimaryModel] = useState('gemini-4-hydrogen');

  useEffect(() => {
    if (sport === 'basketball' || sport === 'rugby') {
      setMetricType('points');
    } else if (sport === 'tennis') {
      setMetricType('games');
    } else {
      setMetricType('goals');
    }
  }, [sport]);

  // Dates for search (Strict YYYY-MM-DD for native HTML5 date input compatibility)
  const [searchStartDate, setSearchStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [searchEndDate, setSearchEndDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));

  // Batch & Explorer State
  const [explorerMatches, setExplorerMatches] = useState<any[]>([]);
  const [selectedMatches, setSelectedMatches] = useState<any[]>([]);
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [comboAnalysis, setComboAnalysis] = useState<string | null>(null);
  const [isAnalyzingCombo, setIsAnalyzingCombo] = useState(false);
  const [isExploring, setIsExploring] = useState(false);

  // History Selection
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<string[]>([]);
  const [isDeletingSelection, setIsDeletingSelection] = useState(false);

  // Balance & Settings
  const [isEditingBalance, setIsEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [exportPassword, setExportPassword] = useState('');
  const [isExportUnlocked, setIsExportUnlocked] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Sheets Sync State
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [showSheetEditor, setShowSheetEditor] = useState(false);

  // Logs
  const [analysisLogs, setAnalysisLogs] = useState<AnalysisLog[]>([]);

  const toasts = useToast();

  const {
    coupon,
    setCoupon,
    addCouponItem,
    removeCouponItem,
    couponStats
  } = useCoupon();

  const {
    history,
    setHistory,
    bets,
    setBets,
    bankroll,
    setBankroll,
  } = useBankroll();

  // Firestore & Postgres Real-time Sync
  const {
    updateBankroll,
    updatePrimaryModel,
    addToHistory,
    updateHistoryItem,
    deleteHistoryItem,
    deleteSelectedHistory: deleteSelectedHistorySync,
    addBet,
    updateBetStatus: updateBetStatusSync
  } = useFirestoreSync({
    user,
    isAuthReady,
    bankroll,
    setBankroll,
    primaryModel,
    setPrimaryModel,
    history,
    setHistory,
    bets,
    setBets
  });

  // Reset selection on view change
  useEffect(() => {
    setConfirmDeleteId(null);
    setSelectedHistoryIds([]);
  }, [view]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Load and save local logs
  useEffect(() => {
    const savedLogs = localStorage.getItem('smartpick_logs');
    if (savedLogs) {
      try { setAnalysisLogs(JSON.parse(savedLogs)); } catch {}
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('smartpick_logs', JSON.stringify(analysisLogs.slice(0, 20)));
    } catch {}
  }, [analysisLogs]);

  // Network sync
  useEffect(() => {
    const handleOnline = async () => {
      toasts.info("Connexion rétablie", "Synchronisation des données...");
      await syncOfflineQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [toasts]);

  // Listener for match loading from Chatbot
  useEffect(() => {
    const handleLoadMatch = (e: any) => {
      const matchName = e.detail?.matchName;
      if (!matchName) return;
      const parts = matchName.split(/\s+(?:vs|contre|-)\s+/i);
      if (parts.length >= 2) {
        setHomeQuery(parts[0].trim());
        setAwayQuery(parts[1].trim());
      } else {
        setHomeQuery(matchName.trim());
      }
      setView('analyze');
      toasts.info("Match sélectionné", matchName);
    };
    window.addEventListener('smartpick-load-match', handleLoadMatch);
    return () => window.removeEventListener('smartpick-load-match', handleLoadMatch);
  }, [toasts]);

  // Login & Logout
  const handleLogin = async () => {
    try {
      const loginRes = await signInWithPopup(auth, googleProvider);
      toasts.success("Connexion réussie !", `Bienvenue, ${loginRes.user.displayName || loginRes.user.email}`);
    } catch (err: any) {
      toasts.error("Échec de connexion", err.message || "Impossible de se connecter.");
    }
  };

  const handleLogout = async () => {
    try {
      await auth.signOut();
      setView('analyze');
      toasts.info("Déconnexion effectuée", "À bientôt sur PredicmasterA !");
    } catch (err: any) {
      toasts.error("Erreur de déconnexion", err.message || "Erreur de déconnexion.");
    }
  };

  const handleDeleteHistory = async (id: string) => {
    await deleteHistoryItem(id, sport);
  };

  const handleDeleteSelectedHistory = async () => {
    if (selectedHistoryIds.length === 0) return;
    setIsDeletingSelection(true);
    try {
      await deleteSelectedHistorySync(selectedHistoryIds, sport);
      setSelectedHistoryIds([]);
    } finally {
      setIsDeletingSelection(false);
    }
  };

  const toggleHistorySelection = (id: string) => {
    setSelectedHistoryIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const selectAllHistory = () => {
    if (selectedHistoryIds.length === history.length) setSelectedHistoryIds([]);
    else setSelectedHistoryIds(history.map(i => i.id));
  };

  // ═══════════════════════════════════════════════════════════════
  // CŒUR DE L'ANALYSE (10 MATCHS CONSÉCUTIFS RÉELS, DIXON-COLES)
  // ═══════════════════════════════════════════════════════════════
  const handleAnalyze = async (isLive = false, force = false) => {
    const queries = isMultiMode
      ? batchRows.filter(r => r.home.trim() || r.away.trim()).map(r => ({
          home: r.home.trim(),
          away: r.away.trim(),
          query: r.away.trim() ? `${r.home.trim()} vs ${r.away.trim()}` : r.home.trim()
        }))
      : [{ home: homeQuery, away: awayQuery, query: awayQuery.trim() ? `${homeQuery} vs ${awayQuery}` : homeQuery }];

    if (queries.length === 0 || (queries.length === 1 && !queries[0].query.trim())) return;

    if (queries.length > 1 || isMultiMode) {
      setSelectedMatches(queries);
      handleBatchAnalyze(queries);
      return;
    }

    const { home, away, query: combinedQuery } = queries[0];
    setIsAnalyzing(true);
    setError(null);
    setResult(null);

    const logId = Math.random().toString(36).substring(2, 11);
    const newLog: AnalysisLog = {
      id: logId,
      timestamp: Date.now(),
      matchName: combinedQuery,
      steps: []
    };

    const addLogStep = (action: string, type: LogStep['type'] = 'info', details?: string) => {
      const step: LogStep = {
        time: new Date().toLocaleTimeString('fr-FR', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        action,
        type,
        details
      };
      setAnalysisLogs(prev => {
        const existing = prev.find(l => l.id === logId);
        if (existing) {
          return prev.map(l => l.id === logId ? { ...l, steps: [...l.steps, step] } : l);
        }
        return [{ ...newLog, steps: [step] }, ...prev].slice(0, 20);
      });
    };

    const notifyValueBetAlerts = (analysisResult: AnalysisResult | null) => {
      if (!analysisResult?.valueBetScans || analysisResult.valueBetScans.length === 0) return;
      const minConf = bankroll.minConfidence || 55;
      const qualified = analysisResult.valueBetScans.filter(
        (v) => v.confidence >= minConf && v.expectedValue >= 2.0
      );
      if (qualified.length === 0) return;
      setLiveAlerts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const fresh = qualified.filter((q) => !existingIds.has(q.id));
        return [...fresh, ...prev].slice(0, 12);
      });
      const best = qualified.slice().sort((a, b) => b.expectedValue - a.expectedValue)[0];
      toasts.success(
        `Alerte Value Bet +${best.expectedValue.toFixed(1)}% EV`,
        `${best.matchName} · ${best.market} @${best.bookmakerOdd.toFixed(2)}`
      );
      try {
        if (
          localStorage.getItem('smartpick_live_alerts_enabled') === '1' &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification(`PredicmasterA Value Bet +${best.expectedValue.toFixed(1)}% EV`, {
            body: `${best.matchName} · ${best.market} @${best.bookmakerOdd.toFixed(2)}`
          });
        }
      } catch {
        // Ignore browser notification exceptions
      }
    };

    try {
      const finalResult = await executeMatchAnalysis({
        home,
        away,
        sport,
        metricType,
        isLive,
        force,
        searchStartDate,
        searchEndDate,
        onLogStep: addLogStep
      });

      setResult(finalResult);
      await addToHistory(finalResult);
      notifyValueBetAlerts(finalResult);
      toasts.success("Analyse terminée !", `${finalResult.match.homeTeam} vs ${finalResult.match.awayTeam}`);
    } catch (err: any) {
      console.error("Analysis Error:", err);
      const errorMsg = err.message || "Erreur inconnue";
      setError(`Erreur d'analyse : ${errorMsg}`);
      addLogStep("Erreur", 'error', errorMsg);
      toasts.error("Échec de l'analyse", errorMsg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Analyse en lot (Batch)
  const handleBatchAnalyze = async (matches: any[] = selectedMatches) => {
    if (matches.length === 0) return;
    setIsBatchAnalyzing(true);
    setBatchProgress(0);

    const successfulResults = await runBatchAnalysis(matches, sport, setBatchProgress);
    setIsBatchAnalyzing(false);
    setBatchProgress(100);

    if (successfulResults.length >= 2) {
      const comboItems = successfulResults.slice(0, 3).map(r => ({
        prediction: r.predictions?.[0] || { id: 'p-' + r.id, matchName: `${r.match.homeTeam} vs ${r.match.awayTeam}`, sport: r.sport, type: 'N/A', odd: 1.0, confidence: 50, reasoning: '' },
        match: r.match
      }));
      const comboReport = await analyzeCombinationReport(comboItems);

      const batchSummary: AnalysisResult = {
        id: 'batch-' + Math.random().toString(36).substring(2, 11),
        timestamp: Date.now(),
        sport: sport as any,
        isBatch: true,
        batchIds: successfulResults.map(r => r.id),
        comboReport,
        match: {
          homeTeam: "ANALYSE GROUPÉE",
          awayTeam: `${successfulResults.length} MATCHS`,
          date: new Date().toLocaleDateString("fr-FR"),
          timestamp: Date.now(),
          competition: "PREDICMASTERA",
          odds: { home: 1.0, away: 1.0 }
        },
        predictions: successfulResults.map(r => r.predictions?.[0]).filter(Boolean) as Prediction[],
        expertOpinions: [],
        formAnalysis: "",
        h2hAnalysis: "",
        absencesAnalysis: "",
        playerAnalysis: "",
        summary: `Audit groupé Totals-Only de ${successfulResults.length} matchs (sélections simples).`
      };
      await addToHistory(batchSummary);
    }

    if (successfulResults.length > 0) {
      const minConf = bankroll.minConfidence || 55;
      const batchQualified = successfulResults.flatMap((r) =>
        (r.valueBetScans || []).filter((v) => v.confidence >= minConf && v.expectedValue >= 2.0)
      );
      if (batchQualified.length > 0) {
        setLiveAlerts((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const fresh = batchQualified.filter((q) => !existingIds.has(q.id));
          return [...fresh, ...prev].slice(0, 12);
        });
        const best = batchQualified.slice().sort((a, b) => b.expectedValue - a.expectedValue)[0];
        toasts.success(
          `${batchQualified.length} Value Bet(s) +EV détecté(s)`,
          `Top: ${best.matchName} (+${best.expectedValue.toFixed(1)}% EV @${best.bookmakerOdd.toFixed(2)})`
        );
        try {
          if (
            localStorage.getItem('smartpick_live_alerts_enabled') === '1' &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification(`PredicmasterA : ${batchQualified.length} Value Bet(s) détecté(s)`, {
              body: `Meilleur edge: ${best.matchName} (+${best.expectedValue.toFixed(1)}% EV)`
            });
          }
        } catch {}
      }
      setResult(successfulResults[0]);
      setView('analyze');
    }
  };

  // Google Sheets Sync
  const handleSheetsSync = async (analysisToSync = result) => {
    if (!analysisToSync || !auth.currentUser) return;
    setIsSyncingSheets(true);
    try {
      const { spreadsheetId, url } = await syncAnalysisToSheets(analysisToSync);
      const updatedResult = { ...analysisToSync, spreadsheetId, spreadsheetUrl: url };
      setResult(updatedResult);
      setShowSheetEditor(true);
      toasts.success("Synchronisé avec Google Sheets", "Votre classeur est prêt.");
    } catch (err: any) {
      setError("Erreur Google Sheets : " + err.message);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSyncFromSheets = async () => {
    if (!result || !result.spreadsheetId || !auth.currentUser) return;
    setIsSyncingSheets(true);
    try {
      const values = await fetchValuesFromSheets(result.spreadsheetId);
      if (values && values.length >= 2) {
        const newQuantData = { ...result.quantitativeData };
        values.slice(1).forEach((row: any[]) => {
          const key = row[0];
          const val = row[1];
          if (key && val !== undefined) {
            try {
              if (val.startsWith('{') || val.startsWith('[')) {
                (newQuantData as any)[key] = JSON.parse(val);
              } else {
                const num = Number(val);
                (newQuantData as any)[key] = isNaN(num) ? val : num;
              }
            } catch {
              (newQuantData as any)[key] = val;
            }
          }
        });
        const updatedResult = { ...result, quantitativeData: newQuantData };
        await updateHistoryItem(updatedResult);
        setResult(updatedResult);
        toasts.success("Données actualisées depuis Google Sheets !");
      }
    } catch (err: any) {
      setError("Erreur lors de la récupération Google Sheets : " + err.message);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  // Live Half-Score editing in Matrix
  const handleHalfGoalChange = (team: 'home' | 'away', index: number, half: 'MT1' | 'MT2', type: 'scored' | 'conceded', value: number) => {
    if (!result || !result.recentMatches) return;
    const updatedMatches = { ...result.recentMatches };
    updatedMatches[team] = [...updatedMatches[team]];
    const match = { ...updatedMatches[team][index] };

    let mt1Scored = typeof match.targetGoalsHT === 'number' ? match.targetGoalsHT : 0;
    let mt1Conceded = typeof match.opponentGoalsHT === 'number' ? match.opponentGoalsHT : 0;
    let mt2Scored = typeof match.targetGoals2H === 'number' ? match.targetGoals2H : 0;
    let mt2Conceded = typeof match.opponentGoals2H === 'number' ? match.opponentGoals2H : 0;

    if (typeof match.targetGoalsHT !== 'number' && match.MT1 && typeof match.MT1 === 'string') {
      const parts = match.MT1.split(/[-:]/);
      if (parts.length === 2) {
        mt1Scored = parseInt(parts[0], 10) || 0;
        mt1Conceded = parseInt(parts[1], 10) || 0;
      }
    }
    if (typeof match.targetGoals2H !== 'number' && match.MT2 && typeof match.MT2 === 'string') {
      const parts = match.MT2.split(/[-:]/);
      if (parts.length === 2) {
        mt2Scored = parseInt(parts[0], 10) || 0;
        mt2Conceded = parseInt(parts[1], 10) || 0;
      }
    }

    const safeVal = Math.max(0, isNaN(value) ? 0 : value);
    if (half === 'MT1') {
      if (type === 'scored') mt1Scored = safeVal;
      else mt1Conceded = safeVal;
    } else {
      if (type === 'scored') mt2Scored = safeVal;
      else mt2Conceded = safeVal;
    }

    match.MT1 = `${mt1Scored}-${mt1Conceded}`;
    match.MT2 = `${mt2Scored}-${mt2Conceded}`;
    match.targetGoalsHT = mt1Scored;
    match.opponentGoalsHT = mt1Conceded;
    match.targetGoals2H = mt2Scored;
    match.opponentGoals2H = mt2Conceded;
    match.goalsScored = mt1Scored + mt2Scored;
    match.goalsConceded = mt1Conceded + mt2Conceded;
    match.targetGoalsFT = match.goalsScored;
    match.opponentGoalsFT = match.goalsConceded;
    match.score = `${match.goalsScored}-${match.goalsConceded}`;
    match.result = match.goalsScored > match.goalsConceded ? 'W' : match.goalsScored === match.goalsConceded ? 'D' : 'L';

    updatedMatches[team][index] = match;
    const newResult = recalculateAnalysis({ ...result, recentMatches: updatedMatches });
    setResult(newResult);
    if (newResult.id) updateHistoryItem(newResult);
  };

  // Live Match field editing (date, opponent, isHome, competition, score)
  const handleMatchUpdate = (team: 'home' | 'away', index: number, updates: Partial<RecentMatch>) => {
    if (!result || !result.recentMatches) return;
    const updatedMatches = { ...result.recentMatches };
    updatedMatches[team] = [...updatedMatches[team]];
    const current = { ...updatedMatches[team][index], ...updates };

    if (updates.isHome !== undefined) {
      current.targetIsHome = updates.isHome;
    }
    if (updates.goalsScored !== undefined) {
      current.targetGoalsFT = updates.goalsScored;
    }
    if (updates.goalsConceded !== undefined) {
      current.opponentGoalsFT = updates.goalsConceded;
    }

    // Automatically recalculate score & V/N/D whenever goals change
    if (current.goalsScored !== undefined && current.goalsConceded !== undefined) {
      current.score = `${current.goalsScored}-${current.goalsConceded}`;
      current.result = current.goalsScored > current.goalsConceded ? 'W' : current.goalsScored === current.goalsConceded ? 'D' : 'L';
    }

    updatedMatches[team][index] = current;
    const newResult = recalculateAnalysis({ ...result, recentMatches: updatedMatches });
    setResult(newResult);
    if (newResult.id) updateHistoryItem(newResult);
  };

  const buildUpdatedBankroll = (newBalance: number) => ({
    ...bankroll,
    balance: newBalance,
    balanceHistory: [
      ...bankroll.balanceHistory.slice(-49),
      { timestamp: Date.now(), balance: newBalance }
    ]
  });

  // Betting & Verification
  const verifyBetResult = async (bet: Bet) => {
    setIsVerifying(bet.id);
    try {
      const outcome = await verifyBetOutcome(bet);
      if (outcome.status !== "pending") {
        const newBalance = outcome.status === "won"
          ? bankroll.balance + bet.stake * bet.odd
          : bankroll.balance;

        await updateBetStatusSync(bet.id, outcome.status, outcome.score, {
          closingOdd: outcome.closingOdd,
          settledAt: Date.now()
        });
        await updateBankroll(buildUpdatedBankroll(newBalance));
        toasts.success("Vérification terminée", `Pari ${outcome.status === 'won' ? 'GAGNÉ' : 'PERDU'} (${outcome.score})`);
      } else {
        toasts.info("Match en attente", "Résultat officiel non encore validé ou match non terminé.");
      }
    } catch (err: any) {
      console.error("VerifyBet Error:", err);
      toasts.error("Erreur de vérification", err.message || "Impossible de vérifier.");
    } finally {
      setIsVerifying(null);
    }
  };

  const verifyAllPendingBets = async () => {
    const pendingBets = bets.filter((b) => b.status === 'pending');
    if (pendingBets.length === 0 || isVerifyingBatch) return;
    setIsVerifyingBatch(true);
    let wonCount = 0;
    let lostCount = 0;
    let runningBalance = bankroll.balance;

    try {
      for (const bet of pendingBets) {
        try {
          const outcome = await verifyBetOutcome(bet);
          if (outcome.status === 'won' || outcome.status === 'lost') {
            if (outcome.status === 'won') {
              wonCount += 1;
              runningBalance += bet.stake * bet.odd;
            } else {
              lostCount += 1;
            }
            await updateBetStatusSync(bet.id, outcome.status, outcome.score, {
              closingOdd: outcome.closingOdd,
              settledAt: Date.now()
            });
          }
        } catch {
          // Continue remaining pending bets
        }
      }

      if (wonCount + lostCount > 0) {
        if (runningBalance !== bankroll.balance) {
          await updateBankroll(buildUpdatedBankroll(runningBalance));
        }
        toasts.success(
          'Vérification groupée terminée',
          `${wonCount} gagné(s), ${lostCount} perdu(s) sur ${pendingBets.length} en attente.`
        );
      } else {
        toasts.info('Aucun match clôturé', 'Aucun nouveau résultat officiel disponible pour le moment.');
      }
    } finally {
      setIsVerifyingBatch(false);
    }
  };

  const handleUpdateClosingOdd = async (betId: string, closingOdd: number) => {
    const existingBet = bets.find((b) => b.id === betId);
    if (!existingBet || !Number.isFinite(closingOdd) || closingOdd <= 1) return;
    await updateBetStatusSync(betId, existingBet.status, existingBet.score, { closingOdd });
  };

  const updateBetStatus = async (betId: string, status: 'won' | 'lost') => {
    const bet = bets.find(b => b.id === betId);
    if (!bet || bet.status !== 'pending') return;
    const newBalance = status === 'won'
      ? bankroll.balance + bet.stake * bet.odd
      : bankroll.balance;

    await updateBetStatusSync(betId, status, bet.score, { settledAt: Date.now() });
    await updateBankroll(buildUpdatedBankroll(newBalance));
  };

  const handleUpdateBalance = () => {
    const newBalance = parseFloat(balanceInput);
    if (isNaN(newBalance)) return;
    updateBankroll(buildUpdatedBankroll(newBalance));
    setIsEditingBalance(false);
  };

  const startEditingBalance = () => {
    setBalanceInput(bankroll.balance.toString());
    setIsEditingBalance(true);
  };

  // Kelly Staking and Performance
  const getRecentPerformance = () => {
    const recentBets = bets.slice(0, 5);
    if (recentBets.length === 0) return 1.0;
    const losses = recentBets.filter(b => b.status === 'lost').length;
    if (losses >= 3) return 0.5;
    if (losses >= 2) return 0.8;
    return 1.0;
  };

  const calculateIdealStake = (confidence: number, odd: number = 1.9) => {
    const p = confidence / 100;
    const b = odd - 1;
    if (b <= 0) return 0;
    const riskFractions = { conservative: 0.1, balanced: 0.25, aggressive: 0.5 };
    const fraction = riskFractions[bankroll.riskProfile] || 0.25;
    const fStar = (p * (b + 1) - 1) / b;
    const safeFraction = Math.max(0, fStar * fraction);
    const availableBalance = Math.max(0, bankroll.balance - bankroll.lockedBalance);
    const kellyStake = Math.round(availableBalance * safeFraction);
    const performanceFactor = getRecentPerformance();
    const adjustedStake = kellyStake * performanceFactor;
    const minStake = Math.min(100, bankroll.balance * 0.01);
    return Math.max(Math.round(minStake), Math.round(adjustedStake));
  };

  const handleManualComboAnalysis = async () => {
    setIsAnalyzingCombo(true);
    const report = await analyzeCombinationReport(coupon);
    setComboAnalysis(report);
    setIsAnalyzingCombo(false);
  };

  const placeCouponBet = async () => {
    if (coupon.length === 0) return;
    const totalStake = coupon.reduce(
      (acc, item) => acc + calculateIdealStake(item.prediction.confidence, item.prediction.odd),
      0
    );
    if (totalStake > bankroll.balance) {
      toasts.error("Solde insuffisant", "Votre capital est insuffisant pour placer ces paris simples.");
      return;
    }

    for (const item of coupon) {
      const stakeValue = calculateIdealStake(item.prediction.confidence, item.prediction.odd);
      const newBet: Bet = {
        id: Math.random().toString(36).substring(2, 11),
        matchId: item.prediction.matchName,
        matchName: item.prediction.matchName,
        prediction: item.prediction.type,
        odd: item.prediction.odd,
        stake: stakeValue,
        status: 'pending',
        timestamp: Date.now(),
        sport: item.prediction.sport,
        isCombined: false,
        userId: user?.uid,
        modelProb: item.prediction.confidence ? item.prediction.confidence / 100 : undefined,
        impliedProb: item.prediction.odd > 0 ? 1 / item.prediction.odd : undefined,
        tier: item.prediction.tier,
        period: item.prediction.period,
        line: item.prediction.line
      };
      await addBet(newBet);
    }

    await updateBankroll(buildUpdatedBankroll(bankroll.balance - totalStake));
    setCoupon([]);
    setView('bankroll');
    toasts.success("Paris simples validés !", `${coupon.length} sélection(s) Totaux enregistrée(s).`);
  };

  const saveCoupon = async () => {
    if (!coupon || coupon.length === 0) return;
    for (const item of coupon) {
      const oddVal = Number((item.prediction?.odd || 0).toFixed(2));
      const newBet: Bet = {
        id: Math.random().toString(36).substring(2, 11),
        matchId: 'ticket-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
        matchName: `${item.match?.homeTeam || "Home"} vs ${item.match?.awayTeam || "Away"}`,
        prediction: item.prediction?.type || "N/A",
        odd: oddVal,
        stake: 0,
        status: 'pending',
        timestamp: Date.now(),
        sport: item.prediction?.sport || sport,
        isCombined: false,
        userId: user?.uid,
        modelProb: item.prediction?.confidence ? item.prediction.confidence / 100 : undefined,
        impliedProb: oddVal > 0 ? 1 / oddVal : undefined,
        tier: item.prediction?.tier,
        period: item.prediction?.period,
        line: item.prediction?.line
      };
      await addBet(newBet);
    }
    toasts.success("Sélections sauvegardées en paris simples !");
  };

  // Explorer — Vrais matchs via /api/sports/upcoming-matches
  const handleExplore = async () => {
    if (isExploring) return;
    setIsExploring(true);
    setView("explorer");
    try {
      const params = new URLSearchParams({
        sport,
        startDate: searchStartDate,
        endDate: searchEndDate,
        force: 'true'
      });
      const res = await fetch(`/api/sports/upcoming-matches?${params.toString()}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Erreur serveur (${res.status})`);
      }
      const data = await res.json();
      const normalized = (data.matches || []).map((m: any) => ({
        ...m,
        home: m.homeTeam || m.home,
        away: m.awayTeam || m.away,
        homeTeam: m.homeTeam || m.home,
        awayTeam: m.awayTeam || m.away
      }));
      const sorted = normalized.sort((a: any, b: any) => {
        const dtA = `${a.date || '9999-12-31'}T${a.time || '00:00'}`;
        const dtB = `${b.date || '9999-12-31'}T${b.time || '00:00'}`;
        return dtA.localeCompare(dtB);
      });
      setExplorerMatches(sorted);
      setSelectedMatches([]);
    } catch (err: any) {
      toasts.error("Erreur d'exploration", err?.message || "Impossible de charger les vrais matchs.");
    } finally {
      setIsExploring(false);
    }
  };

  const toggleMatchSelection = (match: any) => {
    setSelectedMatches(prev => {
      const isSelected = prev.some(m => m.home === match.home && m.away === match.away);
      if (isSelected) return prev.filter(m => !(m.home === match.home && m.away === match.away));
      if (prev.length >= 10) {
        toasts.warning("Limite atteinte", "Maximum 10 matchs par lot d'analyse simultané.");
        return prev;
      }
      return [...prev, match];
    });
  };

  // Code Export (verified server-side via Firebase Auth or EXPORT_PASSCODE)
  const handleExportCode = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      if (!isExportUnlocked) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (auth.currentUser) {
          const token = await auth.currentUser.getIdToken();
          if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        const verifyRes = await fetch('/api/admin/export-verify', {
          method: 'POST',
          headers,
          body: JSON.stringify({ passcode: exportPassword })
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || (!verifyData.authorized && !verifyData.ok)) {
          setExportError(verifyData.error || "Authentification requise pour l'export.");
          return;
        }
        setIsExportUnlocked(true);
      }

      const zip = new JSZip();
      const filesToExport = [
        { path: '/src/App.tsx', name: 'App.tsx' },
        { path: '/src/firebase.ts', name: 'firebase.ts' },
        { path: '/src/index.css', name: 'index.css' },
        { path: '/package.json', name: 'package.json' },
        { path: '/smartpick_colab.py', name: 'smartpick_colab.py' }
      ];

      for (const file of filesToExport) {
        try {
          const res = await fetch(file.path);
          if (res.ok) zip.file(file.name, await res.text());
        } catch {}
      }

      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `predicmastera-source-${Date.now()}.zip`);
    } catch {
      setExportError("Erreur lors de l'exportation du code.");
    } finally {
      setIsExporting(false);
    }
  };

  // Helpers
  const formatLocalTime = (timestamp: number) => {
    if (!timestamp || isNaN(timestamp)) return "--:--";
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit', minute: '2-digit', hour12: false
      }).format(new Date(timestamp));
    } catch {
      return "--:--";
    }
  };

  const getMatchStatus = (timestamp: number) => {
    const now = Date.now();
    const matchDuration = 2 * 60 * 60 * 1000;
    if (now >= timestamp && now <= timestamp + matchDuration) return 'live';
    if (now < timestamp) return 'upcoming';
    return 'past';
  };

  const performanceFactor = getRecentPerformance();
  const showWithdrawSuggestion = bankroll.balance >= bankroll.initialBalance * 2;

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#0D0F12] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin" />
      </div>
    );
  }

  // Bypassed login wall: allow immediate direct access from phone/browser without mandatory login
  // Firebase Auth remains accessible via the login button in Header if the user wants to sign in.

  return (
    <div className="min-h-screen bg-[#0D0F12] text-white font-sans selection:bg-orange-500/30">
      <div className="flex flex-col min-w-0 min-h-screen relative">
        <Header
          user={user}
          handleLogin={handleLogin}
          handleLogout={handleLogout}
          view={view}
          setView={setView}
          couponCount={coupon.length}
        />

        <main className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
          <div className="w-full p-2 lg:p-4">
            {performanceFactor < 1.0 && (
              <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-6 bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-center gap-4">
                <div className="w-9 h-9 bg-red-500/20 border border-red-500/30 rounded-lg flex items-center justify-center shrink-0">
                  <BrainCircuit className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <p className="text-red-400 font-bold uppercase text-xs tracking-wider">Ajustement Prudentiel du Capital</p>
                  <p className="text-white/70 text-xs">Pertes récentes constatées. Réduction automatique des mises conseillées pour préserver la bankroll.</p>
                </div>
              </motion.div>
            )}

            {showWithdrawSuggestion && (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mb-8 bg-green-500 rounded-2xl p-6 text-black flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Coins className="w-8 h-8" />
                  <div>
                    <p className="font-black uppercase text-sm">Suggestion de Retrait</p>
                    <p className="text-black/75 text-sm font-bold">Vous avez doublé votre capital initial !</p>
                  </div>
                </div>
                <button 
                  onClick={() => updateBankroll({ ...bankroll, balance: bankroll.balance - Math.round(bankroll.balance * 0.5) })} 
                  className="bg-black text-white px-6 py-2 rounded-xl font-black uppercase text-xs hover:bg-black/80 transition-all"
                >
                  Retirer 50%
                </button>
              </motion.div>
            )}

            <Suspense fallback={
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                <p className="text-xs text-white/50 uppercase font-bold tracking-widest">Chargement du module...</p>
              </div>
            }>
              <AnimatePresence mode="wait">
                {(view === 'analyze' || view === 'live') && (
                  <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <section className="mb-4 text-center max-w-4xl mx-auto px-4">
                      <h1 className="text-3xl md:text-5xl font-extrabold mb-2 tracking-tight text-white">
                        Predicmaster<span className="text-orange-500">A</span>
                      </h1>
                      <p className="text-xs text-white/60 font-medium mb-5">
                        Analyse quantitative Over/Under · Modélisation Bi-Bases & Edge No-Vig
                      </p>
                      <div className="inline-flex flex-wrap justify-center gap-1.5 p-1 bg-[#16191E] border border-white/10 rounded-2xl">
                        {(Object.keys(SPORT_LABELS) as Sport[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSport(s)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              sport === s
                                ? 'bg-orange-500 text-black font-bold'
                                : 'text-white/65 hover:text-white hover:bg-white/5'
                            }`}
                          >
                            {SPORT_LABELS[s].label}
                          </button>
                        ))}
                      </div>
                    </section>

                    <AnalyzeView
                      sport={sport}
                      view={view}
                      setView={setView}
                      homeQuery={homeQuery}
                      setHomeQuery={setHomeQuery}
                      awayQuery={awayQuery}
                      setAwayQuery={setAwayQuery}
                      isAnalyzing={isAnalyzing}
                      handleAnalyze={handleAnalyze}
                      isBatchMode={isMultiMode}
                      setIsBatchMode={setIsMultiMode}
                      batchRows={batchRows}
                      setBatchRows={setBatchRows}
                      isBatchAnalyzing={isBatchAnalyzing}
                      batchProgress={batchProgress}
                      searchStartDate={searchStartDate}
                      setSearchStartDate={setSearchStartDate}
                      searchEndDate={searchEndDate}
                      setSearchEndDate={setSearchEndDate}
                      onClear={() => {
                        setHomeQuery('');
                        setAwayQuery('');
                        setResult(null);
                        setError(null);
                      }}
                      result={result}
                      error={error}
                      onHalfGoalChange={handleHalfGoalChange}
                      onMatchUpdate={handleMatchUpdate}
                      onAddToCoupon={addCouponItem}
                      currency={bankroll.currency}
                      calculateIdealStake={calculateIdealStake}
                      metricType={metricType}
                      history={history}
                    />
                  </motion.div>
                )}

                {view === 'coupon' && (
                  <motion.div key="coupon" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <CouponView
                      coupon={coupon}
                      bankroll={bankroll}
                      isAnalyzingCombo={isAnalyzingCombo}
                      comboAnalysis={comboAnalysis}
                      removeFromCoupon={removeCouponItem}
                      calculateIdealStake={calculateIdealStake}
                      formatLocalTime={formatLocalTime}
                      handleManualComboAnalysis={handleManualComboAnalysis}
                      placeCouponBet={placeCouponBet}
                      saveCoupon={saveCoupon}
                    />
                  </motion.div>
                )}

                {view === 'valuebets' && (
                  <motion.div key="valuebets" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <ValueBetScanner
                      analyses={history}
                      bankroll={bankroll}
                      liveAlerts={liveAlerts}
                      onClearAlerts={() => setLiveAlerts([])}
                      onAddToCoupon={(item) => {
                        setCoupon(prev => prev.some(p => p.prediction.id === item.prediction.id) ? prev : [...prev, item]);
                        toasts.success("Ajouté au ticket", `${item.match.homeTeam} vs ${item.match.awayTeam}`);
                      }}
                    />
                  </motion.div>
                )}

                {view === 'history' && (
                  <motion.div key="history" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <HistoryView
                      history={history}
                      bets={bets}
                      selectedHistoryIds={selectedHistoryIds}
                      isDeletingSelection={isDeletingSelection}
                      confirmDeleteId={confirmDeleteId}
                      setConfirmDeleteId={setConfirmDeleteId}
                      toggleHistorySelection={toggleHistorySelection}
                      deleteSelectedHistory={handleDeleteSelectedHistory}
                      deleteHistoryItem={handleDeleteHistory}
                      selectAllHistory={selectAllHistory}
                      setResult={setResult}
                      setView={setView}
                      formatLocalTime={formatLocalTime}
                      getMatchStatus={getMatchStatus}
                    />
                  </motion.div>
                )}

                {view === 'bankroll' && (
                  <motion.div key="bankroll" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <BankrollView
                      bankroll={bankroll}
                      bets={bets}
                      isEditingBalance={isEditingBalance}
                      balanceInput={balanceInput}
                      setBalanceInput={setBalanceInput}
                      startEditingBalance={startEditingBalance}
                      handleUpdateBalance={handleUpdateBalance}
                      verifyBetResult={verifyBetResult}
                      verifyAllPendingBets={verifyAllPendingBets}
                      isVerifying={isVerifying}
                      isVerifyingBatch={isVerifyingBatch}
                      updateBetStatus={updateBetStatus}
                      onUpdateClosingOdd={handleUpdateClosingOdd}
                    />
                  </motion.div>
                )}

                {view === 'community' && (
                  <motion.div key="community" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <CommunityUpdatesView />
                  </motion.div>
                )}

                {view === 'logs' && (
                  <motion.div key="logs" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <LogsView analysisLogs={analysisLogs} />
                  </motion.div>
                )}

                {view === 'explorer' && (
                  <ExplorerView
                    explorerMatches={explorerMatches}
                    isExploring={isExploring}
                    sport={sport}
                    setSport={setSport}
                    handleExplore={handleExplore}
                    selectedMatches={selectedMatches}
                    toggleMatchSelection={toggleMatchSelection}
                    handleBatchAnalyze={handleBatchAnalyze}
                    isBatchAnalyzing={isBatchAnalyzing}
                    batchProgress={batchProgress}
                    setHomeQuery={setHomeQuery}
                    setAwayQuery={setAwayQuery}
                    setView={setView}
                    handleAnalyze={handleAnalyze}
                  />
                )}

                {view === 'course' && (
                  <motion.div key="course" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <Course onClose={() => setView('analyze')} />
                  </motion.div>
                )}

                {view === 'assistant' && (
                  <motion.div key="assistant" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <ChatbotInterface embedded={true} />
                  </motion.div>
                )}

                {view === 'settings' && (
                  <motion.div key="settings" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <SettingsView
                      user={user}
                      bankroll={bankroll}
                      updateBankroll={updateBankroll}
                      primaryModel={primaryModel}
                      updatePrimaryModel={updatePrimaryModel}
                      isExportUnlocked={isExportUnlocked}
                      setIsExportUnlocked={setIsExportUnlocked}
                      exportPassword={exportPassword}
                      setExportPassword={setExportPassword}
                      exportError={exportError}
                      setExportError={setExportError}
                      handleExportCode={handleExportCode}
                      isExporting={isExporting}
                      handleLogout={handleLogout}
                      handleLogin={handleLogin}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </Suspense>
          </div>
        </main>
      </div>

      <SheetEditorModal
        show={showSheetEditor}
        result={result}
        isSyncingSheets={isSyncingSheets}
        onSyncFromSheets={handleSyncFromSheets}
        onClose={() => setShowSheetEditor(false)}
      />
    </div>
  );
}
