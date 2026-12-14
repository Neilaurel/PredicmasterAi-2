/**
 * Grounding & Search Deterministic Cache Service
 * Provides in-memory and LocalStorage caching with configurable TTL
 * to optimize Gemini API quota and accelerate repeat analyses.
 */

export interface CachedTeamData {
  teamName: string;
  sport: string;
  timestamp: number;
  data: any;
}

const CACHE_PREFIX = "smartpick_grounding_cache_";
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000; // 6 heures

class GroundingCacheService {
  private memoryCache: Map<string, { data: any; expiry: number }> = new Map();
  private cacheHits: number = 0;
  private cacheMisses: number = 0;

  private getCacheKey(team: string, sport: string): string {
    const cleanTeam = team.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
    return `${CACHE_PREFIX}${sport.toLowerCase()}_${cleanTeam}`;
  }

  /**
   * Retrieves cached match data for a team if not expired
   */
  public get(team: string, sport: string): any | null {
    const key = this.getCacheKey(team, sport);
    const now = Date.now();

    // 1. Check memory cache
    const memItem = this.memoryCache.get(key);
    if (memItem) {
      if (memItem.expiry > now) {
        this.cacheHits++;
        return memItem.data;
      }
      this.memoryCache.delete(key);
    }

    // 2. Check local storage
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed: CachedTeamData = JSON.parse(stored);
        if (now - parsed.timestamp < DEFAULT_TTL_MS) {
          // Repopulate memory cache
          this.memoryCache.set(key, { data: parsed.data, expiry: parsed.timestamp + DEFAULT_TTL_MS });
          this.cacheHits++;
          return parsed.data;
        } else {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {
      console.warn("[CacheService] Error reading localStorage:", e);
    }

    this.cacheMisses++;
    return null;
  }

  /**
   * Stores team match data in cache
   */
  public set(team: string, sport: string, data: any, ttlMs: number = DEFAULT_TTL_MS): void {
    if (!team || !data) return;
    const key = this.getCacheKey(team, sport);
    const now = Date.now();

    // Store in memory
    this.memoryCache.set(key, { data, expiry: now + ttlMs });

    // Store in localStorage
    try {
      const payload: CachedTeamData = {
        teamName: team,
        sport,
        timestamp: now,
        data
      };
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (e) {
      console.warn("[CacheService] Error writing to localStorage (quota exceeded?):", e);
    }
  }

  /**
   * Removes cached grounding data for a team or combined match query
   */
  public delete(teamOrQuery: string, sport: string = "football"): void {
    if (!teamOrQuery) return;
    const key = this.getCacheKey(teamOrQuery, sport);
    this.memoryCache.delete(key);
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn("[CacheService] Error removing item from localStorage:", e);
    }
  }

  /**
   * Removes cached grounding data for a match (home vs away)
   */
  public deleteForMatch(homeTeam: string, awayTeam: string, sport: string = "football"): void {
    if (!homeTeam) return;
    const cleanStr = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "").trim();
    const cleanHome = cleanStr(homeTeam);
    const cleanAway = cleanStr(awayTeam);
    const combined = cleanAway ? `${cleanHome} vs ${cleanAway}` : cleanHome;

    this.delete(homeTeam, sport);
    if (awayTeam) this.delete(awayTeam, sport);
    this.delete(combined, sport);
    this.delete(`${homeTeam} vs ${awayTeam}`, sport);
  }

  /**
   * Clears expired or all items in cache
   */
  public clearAll(): void {
    this.memoryCache.clear();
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
      console.warn("[CacheService] Error clearing localStorage cache:", e);
    }
  }

  /**
   * Cache telemetry statistics
   */
  public getStats() {
    const total = this.cacheHits + this.cacheMisses;
    const hitRate = total > 0 ? (this.cacheHits / total) * 100 : 0;
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      hitRate: Math.round(hitRate * 10) / 10,
      memoryEntriesCount: this.memoryCache.size
    };
  }
}

export const groundingCache = new GroundingCacheService();
