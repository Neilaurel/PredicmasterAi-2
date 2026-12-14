import { AnalysisResult, Sport } from '../types';

const CACHE_PREFIX = 'smartpick_cache_';
const CACHE_TTL_UPCOMING_24H_MS = 24 * 60 * 60 * 1000; // 24 heures pour les matchs à venir dans les 24h

interface CachedItem {
  result: AnalysisResult;
  timestamp: number;
}

/**
 * Règle de cache conditionnelle :
 * Valide jusqu'à 24h UNIQUEMENT pour les matchs à venir dans les 24H.
 * Pour les matchs en direct, passés ou requêtes lointaines/inconnues, le cache est invalidé
 * pour garantir une recherche web fraîche et intègre.
 */
function isUpcomingWithin24h(result: AnalysisResult): boolean {
  if (!result?.match) return false;
  const now = Date.now();
  
  // 1. Vérification par timestamp
  if (result.match.timestamp && typeof result.match.timestamp === 'number') {
    const diff = result.match.timestamp - now;
    // Match débutant entre maintenant et +24h (marge de 10 min après coup d'envoi)
    return diff >= -10 * 60 * 1000 && diff <= 24 * 60 * 60 * 1000;
  }

  // 2. Vérification par date textuelle
  if (result.match.date) {
    const parsed = Date.parse(result.match.date);
    if (!isNaN(parsed)) {
      const diff = parsed - now;
      return diff >= -10 * 60 * 1000 && diff <= 24 * 60 * 60 * 1000;
    }
    // Si la date mentionne "Aujourd'hui" ou "Demain"
    const lowerDate = result.match.date.toLowerCase();
    if (lowerDate.includes("aujourd'hui") || lowerDate.includes("ce soir") || lowerDate.includes("demain")) {
      return true;
    }
  }

  return false;
}

export function getCachedAnalysis(
  sport: Sport,
  homeTeam: string,
  awayTeam: string
): AnalysisResult | null {
  try {
    const key = `${CACHE_PREFIX}${sport}_${homeTeam.trim().toLowerCase()}_${awayTeam.trim().toLowerCase()}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const item: CachedItem = JSON.parse(raw);
    const age = Date.now() - item.timestamp;

    // Condition 4 : Valide uniquement si le match est à venir dans les 24H
    if (!isUpcomingWithin24h(item.result)) {
      // Pour les matchs en direct ou autres types de requêtes : pas de cache, requérir le web grounding frais
      localStorage.removeItem(key);
      return null;
    }

    if (age > CACHE_TTL_UPCOMING_24H_MS) {
      localStorage.removeItem(key);
      return null;
    }

    return item.result;
  } catch (e) {
    console.warn('[Cache] Erreur lors de la lecture du cache:', e);
    return null;
  }
}

export function setCachedAnalysis(
  sport: Sport,
  homeTeam: string,
  awayTeam: string,
  result: AnalysisResult
): void {
  try {
    const key = `${CACHE_PREFIX}${sport}_${homeTeam.trim().toLowerCase()}_${awayTeam.trim().toLowerCase()}`;
    const item: CachedItem = {
      result,
      timestamp: Date.now()
    };
    localStorage.setItem(key, JSON.stringify(item));
  } catch (e) {
    console.warn('[Cache] Erreur lors de l\'enregistrement dans le cache:', e);
  }
}

export function deleteAnalysisCacheEntry(
  sport: Sport,
  homeTeam: string,
  awayTeam: string
): void {
  try {
    const key = `${CACHE_PREFIX}${sport}_${homeTeam.trim().toLowerCase()}_${awayTeam.trim().toLowerCase()}`;
    localStorage.removeItem(key);
  } catch (e) {
    console.warn('[Cache] Erreur lors de la suppression de l\'entrée du cache:', e);
  }
}

export function clearAnalysisCache(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {
    console.warn('[Cache] Erreur lors du nettoyage du cache:', e);
  }
}
