import * as React from "react";
import { Bankroll, Bet, AnalysisResult } from "../types";
import { 
  syncBankrollToPostgres, 
  syncBetToPostgres, 
  updateBetStatusInPostgres, 
  deleteBetFromPostgres,
  syncHistoryToPostgres,
  deleteHistoryFromPostgres
} from "../utils/dbSync";

export function useBankroll() {
  const [history, setHistory] = React.useState<AnalysisResult[]>(() => {
    try {
      const saved = localStorage.getItem('smartpick_history');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });

  const [bets, setBets] = React.useState<Bet[]>(() => {
    try {
      const saved = localStorage.getItem('smartpick_bets');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });

  const [bankroll, setBankroll] = React.useState<Bankroll>(() => {
    const defaultBankroll: Bankroll = {
      balance: 1000,
      initialBalance: 1000,
      lockedBalance: 200,
      currency: 'CFA',
      savingsGoal: 5000,
      dailyTargetOdd: 5.0,
      maxTicketsPerDay: 4,
      maxEventsPerCoupon: 4,
      minConfidence: 70,
      riskProfile: 'balanced',
      adaptiveMode: true,
      balanceHistory: [{ timestamp: Date.now(), balance: 1000 }]
    };
    try {
      const saved = localStorage.getItem('smartpick_bankroll');
      if (!saved) return defaultBankroll;
      return JSON.parse(saved);
    } catch (e) { return defaultBankroll; }
  });

  // Automated offline-first local storage persistence side effects
  React.useEffect(() => {
    try {
      localStorage.setItem('smartpick_history', JSON.stringify(history));
    } catch (e) {
      console.error('[Offline Storage] Failed to save history:', e);
    }
  }, [history]);

  React.useEffect(() => {
    try {
      localStorage.setItem('smartpick_bets', JSON.stringify(bets));
    } catch (e) {
      console.error('[Offline Storage] Failed to save bets:', e);
    }
  }, [bets]);

  React.useEffect(() => {
    try {
      localStorage.setItem('smartpick_bankroll', JSON.stringify(bankroll));
    } catch (e) {
      console.error('[Offline Storage] Failed to save bankroll:', e);
    }
  }, [bankroll]);

  // ROI calculation
  const stats = React.useMemo(() => {
    const totalInvested = bets.reduce((sum, b) => sum + b.stake, 0);
    const totalReturned = bets.reduce((sum, b) => {
      if (b.status === 'won') return sum + (b.stake * b.odd);
      return sum;
    }, 0);
    const netProfit = totalReturned - totalInvested;
    const roi = totalInvested > 0 ? (netProfit / totalInvested) * 100 : 0;
    const winRate = bets.length > 0 
      ? (bets.filter(b => b.status === 'won').length / bets.length) * 100 
      : 0;

    return {
      totalInvested,
      totalReturned,
      netProfit,
      roi: Math.round(roi * 100) / 100,
      winRate: Math.round(winRate * 10) / 10
    };
  }, [bets]);

  const updateBankrollConfig = React.useCallback((updates: Partial<Bankroll>) => {
    setBankroll(prev => {
      const next = { ...prev, ...updates };
      syncBankrollToPostgres(next);
      return next;
    });
  }, []);

  const adjustBalance = React.useCallback((amount: number) => {
    setBankroll(prev => {
      const nextBalance = Math.max(0, prev.balance + amount);
      const nextHistory = [
        ...prev.balanceHistory,
        { timestamp: Date.now(), balance: nextBalance }
      ].slice(-50); // keep last 50 entries
      const next = { ...prev, balance: nextBalance, balanceHistory: nextHistory };
      syncBankrollToPostgres(next);
      return next;
    });
  }, []);

  const addBet = React.useCallback((bet: Bet) => {
    setBets(prev => [bet, ...prev.filter(b => b.id !== bet.id)]);
    syncBetToPostgres(bet);
    adjustBalance(-bet.stake);
  }, [adjustBalance]);

  const updateBetStatus = React.useCallback((betId: string, status: 'won' | 'lost' | 'pending') => {
    setBets(prev => prev.map(b => {
      if (b.id !== betId) return b;
      
      const oldStatus = b.status;
      if (oldStatus === status) return b;

      // Handle balance updates dynamically
      let balanceDiff = 0;
      if (oldStatus === 'pending' && status === 'won') {
        balanceDiff = b.stake * b.odd;
      } else if (oldStatus === 'won' && status === 'lost') {
        balanceDiff = -(b.stake * b.odd);
      } else if (oldStatus === 'won' && status === 'pending') {
        balanceDiff = -(b.stake * b.odd);
      } else if (oldStatus === 'lost' && status === 'won') {
        balanceDiff = b.stake * b.odd;
      }
      
      if (balanceDiff !== 0) {
        adjustBalance(balanceDiff);
      }

      return { ...b, status };
    }));
    updateBetStatusInPostgres(betId, status);
  }, [adjustBalance]);

  const deleteBet = React.useCallback((betId: string) => {
    setBets(prev => {
      const target = prev.find(b => b.id === betId);
      if (target && target.status === 'won') {
        adjustBalance(-(target.stake * target.odd));
      } else if (target && target.status === 'pending') {
        adjustBalance(target.stake); // Refund stake
      }
      return prev.filter(b => b.id !== betId);
    });
    deleteBetFromPostgres(betId);
  }, [adjustBalance]);

  const addHistoryItem = React.useCallback((item: AnalysisResult) => {
    setHistory(prev => [item, ...prev.filter(p => p.id !== item.id)]);
    syncHistoryToPostgres(item);
  }, []);

  const deleteHistoryItem = React.useCallback((id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
    deleteHistoryFromPostgres(id);
  }, []);

  return {
    history,
    setHistory,
    bets,
    setBets,
    bankroll,
    setBankroll,
    stats,
    updateBankrollConfig,
    adjustBalance,
    addBet,
    updateBetStatus,
    deleteBet,
    addHistoryItem,
    deleteHistoryItem
  };
}
