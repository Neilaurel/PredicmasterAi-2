import { AnalysisResult, Sport } from '../types';
import { COMBO_ANALYSIS_PROMPT } from '../constants';
import { callAiWithRetry, sleep } from './aiClient';
import { executeMatchAnalysis } from './analysisEngine';

export interface BatchMatchQuery {
  home: string;
  away: string;
}

export const runBatchAnalysis = async (
  matches: BatchMatchQuery[],
  sport: Sport,
  onProgress?: (progress: number) => void
): Promise<AnalysisResult[]> => {
  const uniqueMap = new Map<string, BatchMatchQuery>();
  for (const m of matches) {
    if (!m || !m.home || !m.away) continue;
    const hNorm = m.home.toString().trim().toLowerCase();
    const aNorm = m.away.toString().trim().toLowerCase();
    if (!hNorm || !aNorm || hNorm === aNorm) continue;
    const key = `${hNorm}_vs_${aNorm}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, m);
    }
  }

  const cleanMatches = Array.from(uniqueMap.values());
  if (cleanMatches.length === 0) return [];

  const successfulResults: AnalysisResult[] = [];

  for (let i = 0; i < cleanMatches.length; i++) {
    const m = cleanMatches[i];
    try {
      const result = await executeMatchAnalysis({
        home: m.home,
        away: m.away,
        sport,
        force: false
      });

      if (result && result.match?.homeTeam && result.match?.awayTeam) {
        const resKey = `${result.match.homeTeam.trim().toLowerCase()}_vs_${result.match.awayTeam.trim().toLowerCase()}`;
        const isDup = successfulResults.some(
          (r) => `${r.match.homeTeam.trim().toLowerCase()}_vs_${r.match.awayTeam.trim().toLowerCase()}` === resKey
        );
        if (!isDup) {
          successfulResults.push(result);
        }
      }
    } catch (e) {
      console.error(`Erreur d'analyse pour ${m.home} vs ${m.away}:`, e);
    }

    onProgress?.(Math.min(100, Math.round(((i + 1) / cleanMatches.length) * 100)));
    if (i < cleanMatches.length - 1) await sleep(1200);
  }

  return successfulResults;
};

export const analyzeCombinationReport = async (items: any[]): Promise<string> => {
  try {
    const matchesData = items.map((i) => ({
      match: i.match,
      prediction: i.prediction
    }));
    const promptString = `${COMBO_ANALYSIS_PROMPT}\n\nSélections simples Totals à auditer :\n${JSON.stringify(matchesData)}`;
    const response = await callAiWithRetry({
      contents: promptString
    });
    return response.text || 'Audit indisponible.';
  } catch (e) {
    console.error("Erreur lors de l'audit des sélections simples:", e);
    return "Erreur lors de l'audit des sélections simples.";
  }
};
