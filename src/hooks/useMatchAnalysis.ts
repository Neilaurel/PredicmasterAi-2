import { useState, useCallback } from 'react';
import { AnalysisResult, LogStep, Sport } from '../types';
import { executeMatchAnalysis, ExecuteAnalysisOptions } from '../services/analysisEngine';

export interface MatchAnalysisParams {
  home: string;
  away: string;
  sport: Sport;
  isLive?: boolean;
  searchStartDate?: string;
  searchEndDate?: string;
  force?: boolean;
}

export function useMatchAnalysis() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [logs, setLogs] = useState<LogStep[]>([]);

  const addLog = useCallback((action: string, type: LogStep['type'] = 'info', details?: string) => {
    const newStep: LogStep = {
      time: new Date().toLocaleTimeString('fr-FR', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      action,
      type,
      details
    };
    setLogs(prev => [...prev, newStep]);
  }, []);

  const analyze = useCallback(async (params: MatchAnalysisParams) => {
    setIsAnalyzing(true);
    setError(null);
    setLogs([]);
    try {
      const res = await executeMatchAnalysis({
        ...params,
        onLogStep: addLog
      });
      setResult(res);
      return res;
    } catch (err: any) {
      const msg = err.message || "Erreur d'analyse";
      setError(msg);
      addLog("Erreur fatale", 'error', msg);
      throw err;
    } finally {
      setIsAnalyzing(false);
    }
  }, [addLog]);

  return {
    isAnalyzing,
    error,
    result,
    logs,
    analyze,
    setResult,
    setError,
    clearLogs: () => setLogs([])
  };
}
