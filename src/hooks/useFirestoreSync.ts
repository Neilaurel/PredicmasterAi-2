import { useEffect } from 'react';
import { 
  User, doc, collection, setDoc, onSnapshot, query as fsQuery, orderBy, limit as fsLimit,
  deleteDoc, handleFirestoreError, OperationType, db
} from '../firebase';
import { 
  syncHistoryToPostgres, deleteHistoryFromPostgres, 
  syncBetToPostgres, syncBankrollToPostgres, updateBetStatusInPostgres 
} from '../utils/dbSync';
import { sanitizeForFirestore, restoreFromFirestore } from '../utils/firestoreSanitizer';
import { AnalysisResult, Bet, Sport } from '../types';
import { groundingCache } from '../services/groundingCache';
import { deleteAnalysisCacheEntry, clearAnalysisCache } from '../utils/analysisCache';
import { setActiveSessionModel } from '../services/aiClient';

interface UseFirestoreSyncParams {
  user: User | null;
  isAuthReady: boolean;
  bankroll: any;
  setBankroll: (b: any) => void;
  primaryModel: string;
  setPrimaryModel: (m: string) => void;
  history: AnalysisResult[];
  setHistory: React.Dispatch<React.SetStateAction<AnalysisResult[]>>;
  bets: Bet[];
  setBets: React.Dispatch<React.SetStateAction<Bet[]>>;
}

export function useFirestoreSync({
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
}: UseFirestoreSyncParams) {
  // Sync bankroll, history, and bets with Firestore
  useEffect(() => {
    if (!user || !isAuthReady) return;

    const userDocRef = doc(db, 'users', user.uid);
    const unsubBankroll = onSnapshot(userDocRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.bankroll) setBankroll(data.bankroll);
        if (data.primaryModel) {
          setPrimaryModel(data.primaryModel);
          setActiveSessionModel(data.primaryModel);
        }
      } else {
        setDoc(userDocRef, {
          uid: user.uid,
          email: user.email,
          bankroll,
          primaryModel
        }).catch(err => handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`));
      }
    }, (err) => console.warn(`[Firestore Bankroll Sync Notice users/${user.uid}]`, err));

    const historyRef = collection(db, 'users', user.uid, 'history');
    const qHistory = fsQuery(historyRef, orderBy('timestamp', 'desc'), fsLimit(500));
    const unsubHistory = onSnapshot(qHistory, (snapshot) => {
      const dbDocs = snapshot.docs.map(d => restoreFromFirestore(d.data()) as AnalysisResult);
      setHistory(prev => {
        const cloudIds = new Set(dbDocs.map(d => d.id));
        const localOnly = prev.filter(p => !cloudIds.has(p.id));
        if (localOnly.length > 0) {
          localOnly.forEach(item => {
            const sanitizedData = sanitizeForFirestore(item);
            setDoc(doc(db, 'users', user.uid, 'history', item.id), sanitizedData).catch(() => {});
          });
        }
        // Déduplication absolue par ID
        const seen = new Set<string>();
        const uniqueList: AnalysisResult[] = [];
        for (const item of [...dbDocs, ...localOnly]) {
          if (item && item.id && !seen.has(item.id)) {
            seen.add(item.id);
            uniqueList.push(item);
          }
        }
        return uniqueList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 500);
      });
    }, (err) => console.warn(`[Firestore History Sync Notice users/${user.uid}/history]`, err));

    const betsRef = collection(db, 'users', user.uid, 'bets');
    const qBets = fsQuery(betsRef, orderBy('timestamp', 'desc'), fsLimit(500));
    const unsubBets = onSnapshot(qBets, (snapshot) => {
      const dbBets = snapshot.docs.map(d => d.data() as Bet);
      setBets(prev => {
        const cloudIds = new Set(dbBets.map(b => b.id));
        const localOnly = prev.filter(p => !cloudIds.has(p.id));
        if (localOnly.length > 0) {
          localOnly.forEach(bet => {
            setDoc(doc(db, 'users', user.uid, 'bets', bet.id), bet).catch(() => {});
          });
        }
        // Déduplication absolue par ID
        const seen = new Set<string>();
        const uniqueBets: Bet[] = [];
        for (const item of [...dbBets, ...localOnly]) {
          if (item && item.id && !seen.has(item.id)) {
            seen.add(item.id);
            uniqueBets.push(item);
          }
        }
        return uniqueBets.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 500);
      });
    }, (err) => console.warn(`[Firestore Bets Sync Notice users/${user.uid}/bets]`, err));

    return () => {
      unsubBankroll();
      unsubHistory();
      unsubBets();
    };
  }, [user, isAuthReady]);

  // Action dispatchers with Firestore & Postgres dual-write
  const updateBankroll = async (newBankroll: any) => {
    setBankroll(newBankroll);
    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid), { bankroll: newBankroll }, { merge: true });
        syncBankrollToPostgres(newBankroll);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    }
  };

  const updatePrimaryModel = async (model: string) => {
    setPrimaryModel(model);
    setActiveSessionModel(model);
    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid), { primaryModel: model }, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    }
  };

  const addToHistory = async (newResult: AnalysisResult) => {
    setHistory(prev => {
      const filtered = prev.filter(item => item.id !== newResult.id);
      return [newResult, ...filtered];
    });
    if (user) {
      try {
        const sanitized = sanitizeForFirestore(newResult);
        await setDoc(doc(db, 'users', user.uid, 'history', newResult.id), sanitized);
        syncHistoryToPostgres(newResult);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/history/${newResult.id}`);
      }
    }
  };

  const updateHistoryItem = async (updatedResult: AnalysisResult) => {
    setHistory(prev => prev.map(item => item.id === updatedResult.id ? updatedResult : item));
    if (user) {
      try {
        const sanitized = sanitizeForFirestore(updatedResult);
        await setDoc(doc(db, 'users', user.uid, 'history', updatedResult.id), sanitized);
        syncHistoryToPostgres(updatedResult);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/history/${updatedResult.id}`);
      }
    }
  };

  const deleteHistoryItem = async (id: string, sport: Sport) => {
    const item = history.find(i => i.id === id);
    if (item?.match) {
      groundingCache.deleteForMatch(item.match.homeTeam, item.match.awayTeam, item.sport || sport);
      deleteAnalysisCacheEntry(item.sport || sport, item.match.homeTeam, item.match.awayTeam);
    }
    setHistory(prev => prev.filter(i => i.id !== id));
    if (user) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'history', id));
        deleteHistoryFromPostgres(id);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/history/${id}`);
      }
    }
  };

  const deleteSelectedHistory = async (selectedIds: string[], sport: Sport) => {
    if (selectedIds.length === 0) return;
    selectedIds.forEach(id => {
      const item = history.find(i => i.id === id);
      if (item?.match) {
        groundingCache.deleteForMatch(item.match.homeTeam, item.match.awayTeam, item.sport || sport);
        deleteAnalysisCacheEntry(item.sport || sport, item.match.homeTeam, item.match.awayTeam);
      }
    });
    if (selectedIds.length === history.length) {
      groundingCache.clearAll();
      clearAnalysisCache();
    }
    if (user) {
      for (const id of selectedIds) {
        await deleteDoc(doc(db, 'users', user.uid, 'history', id));
        deleteHistoryFromPostgres(id);
      }
    }
    setHistory(prev => prev.filter(item => !selectedIds.includes(item.id)));
  };

  const addBet = async (bet: Bet) => {
    setBets(prev => [bet, ...prev]);
    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'bets', bet.id), bet);
        syncBetToPostgres(bet);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bets/${bet.id}`);
      }
    }
  };

  const updateBetStatus = async (
    betId: string,
    status: 'won' | 'lost' | 'pending',
    score?: string,
    extras?: { closingOdd?: number; settledAt?: number }
  ) => {
    const patch = {
      status,
      ...(score ? { score } : {}),
      ...(extras?.closingOdd ? { closingOdd: extras.closingOdd } : {}),
      ...(extras?.settledAt ? { settledAt: extras.settledAt } : status !== 'pending' ? { settledAt: Date.now() } : {})
    };
    setBets(prev => prev.map(b => b.id === betId ? { ...b, ...patch } : b));
    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'bets', betId), patch, { merge: true });
        updateBetStatusInPostgres(betId, status);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bets/${betId}`);
      }
    }
  };

  return {
    updateBankroll,
    updatePrimaryModel,
    addToHistory,
    updateHistoryItem,
    deleteHistoryItem,
    deleteSelectedHistory,
    addBet,
    updateBetStatus
  };
}
