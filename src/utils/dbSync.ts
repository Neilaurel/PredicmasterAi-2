import { auth } from '../firebase';
import { apiClient } from './apiClient';
import { enqueueOfflineTask } from './offlineQueue';
import { AnalysisResult, Bet, Bankroll } from '../types';

export async function syncHistoryToPostgres(result: AnalysisResult) {
  const url = '/api/history';
  const data = {
    id: result.id,
    sport: result.sport,
    homeTeam: result.match.homeTeam,
    awayTeam: result.match.awayTeam,
    predictionData: result,
  };
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.post(url, data);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'POST', data);
    }
  }
}

export async function deleteHistoryFromPostgres(id: string) {
  const url = `/api/history/${id}`;
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.delete(url);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'DELETE');
    }
  }
}

export async function syncBetToPostgres(bet: Bet) {
  const url = '/api/bets';
  const data = {
    id: bet.id,
    matchName: bet.matchName,
    sport: bet.sport,
    odds: bet.odd,
    stake: bet.stake,
    betType: bet.prediction,
    prediction: bet.prediction,
    status: bet.status,
  };
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.post(url, data);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'POST', data);
    }
  }
}

export async function updateBetStatusInPostgres(betId: string, status: 'won' | 'lost' | 'pending') {
  const url = `/api/bets/${betId}`;
  const data = { status };
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.put(url, data);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'PUT', data);
    }
  }
}

export async function deleteBetFromPostgres(betId: string) {
  const url = `/api/bets/${betId}`;
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.delete(url);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'DELETE');
    }
  }
}

export async function syncBankrollToPostgres(bankroll: Bankroll) {
  const url = '/api/bankroll';
  const data = {
    initialBalance: bankroll.initialBalance,
    currentBalance: bankroll.balance,
    currency: bankroll.currency,
  };
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.post(url, data);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'POST', data);
    }
  }
}

export async function syncLogsToPostgres(id: string, matchName: string, steps: any[]) {
  const url = '/api/logs';
  const data = {
    id,
    matchName,
    logContent: steps,
  };
  try {
    const user = auth.currentUser;
    if (!user) return;
    await apiClient.post(url, data);
  } catch (err: any) {
    if (err?.status === 0 || err?.code === 'ERR_NETWORK') {
      enqueueOfflineTask(url, 'POST', data);
    }
  }
}

export type { AnalysisResult, Bet, Bankroll };
