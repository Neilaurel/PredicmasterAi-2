import { AnalysisResult, LogStep, Sport, MetricType, RecentMatch, TotalsOddsLine } from '../types';
import {
  SYSTEM_INSTRUCTION_COLLECTOR,
  SYSTEM_INSTRUCTION_ANALYZER,
  REPORT_FORMATTER_PROMPT,
  GET_SPLIT_COLLECTION_QUERIES,
  RESPONSE_SCHEMA_ANALYZER
} from '../constants';
import { callAiWithRetry, safeJsonParse } from './aiClient';
import { recalculateAnalysisAsync } from '../utils/calculationsWorker';
import { normalizeAndValidateMatch } from '../utils/matchNormalizer';
import {
  checkDataQuality,
  buildTargetedRecoveryQuery,
  mergeRecoveryData,
  sanitizeRecentMatches
} from '../utils/dataQualityValidator';
import { getCachedAnalysis, setCachedAnalysis, deleteAnalysisCacheEntry } from '../utils/analysisCache';
import { groundingCache } from './groundingCache';
import { buildVerifiedSources } from '../utils/sources';
import { auditCompliance } from '../utils/complianceValidator';
import type { EspnVerifiedBundle } from './espnClient';

export interface ExecuteAnalysisOptions {
  home: string;
  away: string;
  sport: Sport;
  metricType?: MetricType;
  isLive?: boolean;
  force?: boolean;
  searchStartDate?: string;
  searchEndDate?: string;
  onLogStep?: (action: string, type: LogStep['type'], details?: string) => void;
}

const isRealPublicUrl = (rawUrl: any): boolean => {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;
  if (trimmed.includes('/search/?q=') || trimmed.includes('/search?q=')) return false;
  return true;
};

const countApiMatches = (apiData: any): { home: number; away: number } => {
  if (!apiData) return { home: 0, away: 0 };
  const esHome = Array.isArray(apiData.verifiedEspn?.recentMatches?.home) ? apiData.verifiedEspn.recentMatches.home.length : 0;
  const esAway = Array.isArray(apiData.verifiedEspn?.recentMatches?.away) ? apiData.verifiedEspn.recentMatches.away.length : 0;
  const afHome = Array.isArray(apiData.apiFootball?.homeLast10Matches) ? apiData.apiFootball.homeLast10Matches.length : 0;
  const afAway = Array.isArray(apiData.apiFootball?.awayLast10Matches) ? apiData.apiFootball.awayLast10Matches.length : 0;
  const fdHome = Array.isArray(apiData.footballDataOrg?.homeMatches) ? apiData.footballDataOrg.homeMatches.length : 0;
  const fdAway = Array.isArray(apiData.footballDataOrg?.awayMatches) ? apiData.footballDataOrg.awayMatches.length : 0;
  const tsHome = Array.isArray(apiData.theSportsDb?.home?.recentEvents) ? apiData.theSportsDb.home.recentEvents.length : 0;
  const tsAway = Array.isArray(apiData.theSportsDb?.away?.recentEvents) ? apiData.theSportsDb.away.recentEvents.length : 0;
  return {
    home: Math.max(esHome, afHome, fdHome, tsHome),
    away: Math.max(esAway, afAway, fdAway, tsAway)
  };
};

const extractValidGoalNumber = (val: any): number | undefined => {
  if (val === undefined || val === null || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const dedupeTotalsOdds = (lines: TotalsOddsLine[]): TotalsOddsLine[] => {
  const seen = new Map<string, TotalsOddsLine>();
  for (const item of lines) {
    if (!item || !(Number(item.overOdd) > 1.01) || !(Number(item.underOdd) > 1.01)) continue;
    const key = `${item.period}_${item.scope}_${item.line}_${String(item.bookmaker || '').toLowerCase()}`;
    if (!seen.has(key)) {
      seen.set(key, item);
    }
  }
  return Array.from(seen.values());
};

const normOppToken = (s?: string): string =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\([de]\)\s*$/i, '')
    .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc)\b/gi, ' ')
    .replace(/[^a-z0-9]/g, '');

const sameMatchIdentity = (a: RecentMatch, b: RecentMatch): boolean => {
  if (!a.date || !b.date || a.date !== b.date) return false;
  const oa = normOppToken(a.opponentTeam || a.opponent);
  const ob = normOppToken(b.opponentTeam || b.opponent);
  if (oa && ob) {
    return oa === ob || oa.includes(ob) || ob.includes(oa);
  }
  return a.isHome === b.isHome;
};

const mergePreferredMatches = (
  verifiedMatches: RecentMatch[],
  aiMatches: RecentMatch[],
  maxCount: number
): RecentMatch[] => {
  if (!verifiedMatches || verifiedMatches.length === 0) {
    return (aiMatches || []).slice(0, maxCount);
  }

  // Verified API records ALWAYS anchor date, score FT, venue, and competition
  const merged: RecentMatch[] = verifiedMatches.map((vm) => {
    const aiMatch = (aiMatches || []).find((am) => sameMatchIdentity(vm, am));
    if (!aiMatch) return vm;

    const vmMissingHt = vm.validationStatus !== 'VALID' || vm.MT1 === 'N/A';
    const aiHasHt = aiMatch.validationStatus === 'VALID' && aiMatch.MT1 !== 'N/A';
    const bestSourceUrl = isRealPublicUrl(vm.sourceUrl)
      ? vm.sourceUrl
      : isRealPublicUrl(aiMatch.sourceUrl)
      ? aiMatch.sourceUrl
      : '';

    return {
      ...vm,
      sourceUrl: bestSourceUrl,
      ...(vmMissingHt && aiHasHt
        ? {
            targetGoalsHT: aiMatch.targetGoalsHT,
            opponentGoalsHT: aiMatch.opponentGoalsHT,
            targetGoals2H: aiMatch.targetGoals2H,
            opponentGoals2H: aiMatch.opponentGoals2H,
            MT1: aiMatch.MT1,
            MT2: aiMatch.MT2,
            validationStatus: 'VALID' as const,
            dataStatus: 'VALID' as const
          }
        : {})
    };
  });

  // Only supplement from AI if verified API returned fewer than maxCount
  if (merged.length < maxCount && Array.isArray(aiMatches)) {
    for (const am of aiMatches) {
      if (merged.length >= maxCount) break;
      if (!merged.some((vm) => sameMatchIdentity(vm, am))) {
        merged.push(am);
      }
    }
  }

  return merged
    .sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0))
    .slice(0, maxCount);
};

export const executeMatchAnalysis = async ({
  home,
  away,
  sport,
  metricType = 'goals',
  isLive = false,
  force = false,
  onLogStep
}: ExecuteAnalysisOptions): Promise<AnalysisResult> => {
  const combinedQuery = away.trim() ? `${home.trim()} vs ${away.trim()}` : home.trim();
  const cleanHome = home.trim();
  const cleanAway = away.trim();

  const notifyStep = (action: string, type: LogStep['type'] = 'info', details?: string) => {
    onLogStep?.(action, type, details);
    window.dispatchEvent(
      new CustomEvent('smartpick-chatbot-event', {
        detail: {
          type: 'log',
          matchName: combinedQuery,
          action,
          logType: type,
          details,
          time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        }
      })
    );
  };

  window.dispatchEvent(
    new CustomEvent('smartpick-chatbot-event', {
      detail: {
        type: 'start',
        matchName: combinedQuery,
        home: cleanHome,
        away: cleanAway,
        sport,
        metricType,
        timestamp: Date.now()
      }
    })
  );

  try {
    if (!isLive && !force) {
      const cached = getCachedAnalysis(sport, cleanHome, cleanAway);
      const cachedHasSufficientData =
        cached &&
        (cached.recentMatches?.home?.length || 0) >= 5 &&
        (cached.recentMatches?.away?.length || 0) >= 5;
      if (cached && cachedHasSufficientData && (!cached.metricType || cached.metricType === metricType)) {
        notifyStep('Cache utilisé', 'info', `Analyse récente récupérée (${cleanHome} vs ${cleanAway}).`);
        window.dispatchEvent(
          new CustomEvent('smartpick-chatbot-event', {
            detail: {
              type: 'complete',
              matchName: combinedQuery,
              report: cached.report || 'Analyse issue du cache.',
              result: cached
            }
          })
        );
        return cached;
      } else if (cached && !cachedHasSufficientData) {
        deleteAnalysisCacheEntry(sport, cleanHome, cleanAway);
      }
    }

    const today = new Date().toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });

    if (force) {
      groundingCache.deleteForMatch(cleanHome, cleanAway, sport);
      deleteAnalysisCacheEntry(sport, cleanHome, cleanAway);
    }

    notifyStep(
      'Collecte officielle & Web (XHIGH)',
      'info',
      `Collecte multi-sources (ESPN officiel, APIs sportives, Open-Meteo & Google Search XHIGH) pour ${cleanHome} vs ${cleanAway}.`
    );

    let rawDataText = '';
    let searchSources: { name: string; url: string }[] = [];
    let quotaExhausted = false;
    let verifiedEspn: EspnVerifiedBundle | null = null;
    let apiNormalized: {
      homeMatches: RecentMatch[];
      awayMatches: RecentMatch[];
      h2hMatches: any[];
      totalsOdds: TotalsOddsLine[];
      injuries?: { home: Array<{ player?: string; reason?: string }>; away: Array<{ player?: string; reason?: string }> };
    } | null = null;

    const cacheKeyWithMetric = `${combinedQuery}_${metricType}_totals_v2`;
    const collectorInstruction = SYSTEM_INSTRUCTION_COLLECTOR(cleanHome, cleanAway, today, sport);
    const cachedGrounding = !force ? groundingCache.get(cacheKeyWithMetric, sport) : null;

    if (cachedGrounding && typeof cachedGrounding === 'object' && cachedGrounding.text) {
      rawDataText = cachedGrounding.text;
      searchSources = cachedGrounding.sources || [];
      verifiedEspn = cachedGrounding.verifiedEspn || null;
      apiNormalized = cachedGrounding.apiNormalized || null;
    } else {
      let apiExtraData = '';
      let apiCounts = { home: 0, away: 0 };
      const fetchMatchDataLive = (): Promise<any | null> => {
        const qs = `home=${encodeURIComponent(cleanHome)}&away=${encodeURIComponent(cleanAway)}&sport=${encodeURIComponent(sport)}`;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
          return new Promise((resolve) => {
            let settled = false;
            const es = new EventSource(`/api/sports/match-data/stream?${qs}`);
            const timer = setTimeout(() => {
              if (settled) return;
              settled = true;
              es.close();
              resolve(null);
            }, 35000);

            es.addEventListener('progress', (ev: MessageEvent) => {
              try {
                const payload = JSON.parse(ev.data);
                if (payload?.label) {
                  notifyStep(payload.label, 'info', payload.detail || '');
                }
              } catch {
                // ignore malformed SSE progress frame
              }
            });

            es.addEventListener('result', (ev: MessageEvent) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              es.close();
              try {
                resolve(JSON.parse(ev.data));
              } catch {
                resolve(null);
              }
            });

            es.addEventListener('error', () => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              es.close();
              resolve(null);
            });
          });
        }
        return Promise.resolve(null);
      };

      try {
        let apiData = await fetchMatchDataLive();
        if (!apiData) {
          const apiRes = await fetch(
            `/api/sports/match-data?home=${encodeURIComponent(cleanHome)}&away=${encodeURIComponent(cleanAway)}&sport=${encodeURIComponent(sport)}`
          );
          if (apiRes.ok) {
            apiData = await apiRes.json();
          }
        }
        if (apiData) {
          verifiedEspn = apiData.verifiedEspn || null;
          apiNormalized = apiData.normalized || null;
          apiCounts = countApiMatches(apiData);
          if (apiNormalized) {
            apiCounts = {
              home: Math.max(apiCounts.home, apiNormalized.homeMatches?.length || 0),
              away: Math.max(apiCounts.away, apiNormalized.awayMatches?.length || 0)
            };
          }

          if (verifiedEspn) {
            searchSources.push(...(verifiedEspn.sources || []));
            notifyStep(
              'Données officielles ESPN',
              'info',
              `${verifiedEspn.recentMatches.home.length}+${verifiedEspn.recentMatches.away.length} matchs consécutifs vérifiés, ${verifiedEspn.h2hMatches.length} H2H, ${verifiedEspn.totalsOdds.length} ligne(s) O/U, météo & heures de repos extraits.`
            );
          }

          if (apiData.verifiedEspn || apiData.apiFootball || apiData.footballDataOrg || apiData.theOddsApi || apiData.theSportsDb || apiData.normalized) {
            apiExtraData =
              `\n\n--- FLUX OFFICIELS VÉRIFIÉS (ESPN + APIS SPORTIVES + OPEN-METEO) ---\n` +
              JSON.stringify(
                {
                  competition: verifiedEspn?.competition,
                  matchDateIso: verifiedEspn?.matchDateIso,
                  standings: verifiedEspn?.standings,
                  quantifiedContext: verifiedEspn?.quantifiedContext,
                  normalized: apiData.normalized,
                  theOddsApi: apiData.theOddsApi,
                  apiFootball: apiData.apiFootball ? { injuries: apiData.apiFootball.injuries } : undefined
                },
                null,
                2
              );
            if (apiData.theOddsApi) searchSources.push({ name: 'The Odds API', url: 'https://the-odds-api.com' });
            if (apiData.apiFootball) searchSources.push({ name: 'API-Football', url: 'https://www.api-football.com' });
            if (apiData.footballDataOrg) searchSources.push({ name: 'Football-Data.org', url: 'https://www.football-data.org' });
            if (apiData.theSportsDb) searchSources.push({ name: 'TheSportsDB', url: 'https://www.thesportsdb.com' });
          }
        }
      } catch (apiErr) {
        console.warn('[Sports API integration notice]', apiErr);
      }

      const postGroundedQuery = async (
        label: string,
        queryPrompt: string
      ): Promise<{ text: string; isQuota: boolean }> => {
        notifyStep(`Collecte web — ${label}`, 'info', `Recherche Google Search + réflexion XHIGH en cours...`);
        let chatErrorMsg = '';
        let text = '';
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 180000);

        // Keep search queries clean and unpolluted by raw JSON dumps so Google Search targets real web facts
        const cleanQueryMessage = queryPrompt;

        try {
          const res = await fetch('/api/gemini/chat', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: cleanQueryMessage,
              history: [],
              systemInstruction: collectorInstruction,
              useSearch: true,
              forceRefresh: force,
              model: 'gemini-4-hydrogen',
              thinkingLevel: 'XHIGH',
              noLiteFallback: true,
              usageTag: 'collecte_search'
            })
          });
          if (res.ok) {
            const d = await res.json();
            if (d?.reply) {
              text = d.reply;
              if (d.groundingMetadata) {
                searchSources.push(...buildVerifiedSources(d.groundingMetadata, null, cleanHome, cleanAway, sport));
              }
              if (Array.isArray(d.sources)) {
                for (const s of d.sources) {
                  if (s?.url && isRealPublicUrl(s.url)) {
                    searchSources.push({ name: s.title || s.name || 'Source Google Search', url: s.url });
                  }
                }
              }
            }
          } else {
            const errBody = await res.json().catch(() => ({}));
            chatErrorMsg = errBody?.error || `Erreur collecte (${res.status})`;
          }
        } catch (e: any) {
          chatErrorMsg = e?.name === 'AbortError' ? 'Timeout de collecte (180s)' : e?.message || '';
          console.warn(`[Query fetch warning: ${label}]`, e);
        } finally {
          clearTimeout(timer);
        }

        const isQuota =
          chatErrorMsg.includes('429') ||
          chatErrorMsg.toLowerCase().includes('quota') ||
          chatErrorMsg.toLowerCase().includes('exhausted');

        if (!text && !isQuota) {
          try {
            const fallbackRes = await callAiWithRetry({
              contents: cleanQueryMessage,
              forceRefresh: force,
              usageTag: 'collecte_search',
              config: {
                systemInstruction: collectorInstruction,
                tools: [{ googleSearch: {} }],
                thinkingConfig: { thinkingLevel: 'XHIGH' }
              }
            });
            if (fallbackRes.text && fallbackRes.text.trim().length > 40) {
              text = fallbackRes.text;
              const groundingMeta = (fallbackRes.response as { groundingMetadata?: unknown } | undefined)?.groundingMetadata;
              if (groundingMeta) {
                searchSources.push(...buildVerifiedSources(groundingMeta, null, cleanHome, cleanAway, sport));
              }
            }
          } catch (fallbackErr: any) {
            const msg = String(fallbackErr?.message || '').toLowerCase();
            if (msg.includes('429') || msg.includes('quota') || msg.includes('exhausted')) {
              return { text: '', isQuota: true };
            }
          }
        }

        return { text, isQuota };
      };

      const { homeQuery, awayQuery, marketAndContextQuery } = GET_SPLIT_COLLECTION_QUERIES(
        cleanHome,
        cleanAway,
        today,
        sport
      );

      // Skip redundant history web searches when APIs already verified 10/10 matches with >=80% HT splits
      const normHomeList = apiNormalized?.homeMatches || verifiedEspn?.recentMatches?.home || [];
      const normAwayList = apiNormalized?.awayMatches || verifiedEspn?.recentMatches?.away || [];
      const homeApiReady =
        normHomeList.length >= 10 &&
        normHomeList.filter((m) => m.validationStatus === 'VALID').length >= 8;
      const awayApiReady =
        normAwayList.length >= 10 &&
        normAwayList.filter((m) => m.validationStatus === 'VALID').length >= 8;

      let homeRes = { text: '', isQuota: false };
      if (homeApiReady) {
        notifyStep(
          `Historique certifié — ${cleanHome}`,
          'info',
          `10/10 matchs officiels et mi-temps déjà certifiés par API (économie de quota Search).`
        );
      } else {
        homeRes = await postGroundedQuery(cleanHome, homeQuery);
      }

      let awayRes = { text: '', isQuota: homeRes.isQuota };
      if (!homeRes.isQuota) {
        if (awayApiReady) {
          notifyStep(
            `Historique certifié — ${cleanAway}`,
            'info',
            `10/10 matchs officiels et mi-temps déjà certifiés par API (économie de quota Search).`
          );
        } else {
          awayRes = await postGroundedQuery(cleanAway, awayQuery);
        }
      }

      let contextRes = { text: '', isQuota: homeRes.isQuota || awayRes.isQuota };
      if (!homeRes.isQuota && !awayRes.isQuota) {
        contextRes = await postGroundedQuery('H2H, Cotes & Contexte', marketAndContextQuery);
      }

      quotaExhausted = homeRes.isQuota || awayRes.isQuota || contextRes.isQuota;

      const collectedSections: string[] = [];
      if (homeRes.text.trim().length > 30) {
        collectedSections.push(`=== DONNÉES COLLECTÉES DOMICILE (${cleanHome}) ===\n${homeRes.text}`);
      }
      if (awayRes.text.trim().length > 30) {
        collectedSections.push(`=== DONNÉES COLLECTÉES EXTÉRIEUR (${cleanAway}) ===\n${awayRes.text}`);
      }
      if (contextRes.text.trim().length > 30) {
        collectedSections.push(`=== H2H, COTES OVER/UNDER & CONTEXTE CHIFFRÉ ===\n${contextRes.text}`);
      }

      if (collectedSections.length > 0) {
        rawDataText = collectedSections.join('\n\n') + apiExtraData;
      } else if (apiCounts.home >= 5 && apiCounts.away >= 5 && apiExtraData.trim().length > 100) {
        notifyStep(
          'Repli certifié ESPN / APIs',
          'info',
          quotaExhausted
            ? `Quota Google Search Grounding (429) — utilisation directe des données officielles vérifiées (${apiCounts.home}+${apiCounts.away} matchs).`
            : `Utilisation directe des données officielles vérifiées (${apiCounts.home}+${apiCounts.away} matchs).`
        );
        rawDataText = apiExtraData;
      } else if (quotaExhausted) {
        throw new Error(
          `Quota Google Search Grounding (429) saturé pour la clé Gemini actuelle et données APIs insuffisantes (${apiCounts.home} / ${apiCounts.away} matchs vérifiés, minimum 5 requis). Aucune donnée inventée.`
        );
      } else {
        throw new Error(
          `Collecte insuffisante pour ${cleanHome} vs ${cleanAway} (${apiCounts.home} / ${apiCounts.away} matchs). Aucune donnée non vérifiée générée.`
        );
      }

      const candidateCheerioUrls = Array.from(
        new Set(
          searchSources
            .map((s) => s.url)
            .filter(
              (u) =>
                isRealPublicUrl(u) &&
                !u.includes('google.com') &&
                !u.includes('the-odds-api.com') &&
                !u.includes('api-football.com') &&
                !u.includes('football-data.org') &&
                !u.includes('thesportsdb.com') &&
                !u.includes('open-meteo.com')
            )
        )
      ).slice(0, 3);

      if (candidateCheerioUrls.length > 0 && rawDataText) {
        try {
          const cheerioBlocks = await Promise.allSettled(
            candidateCheerioUrls.map(async (targetUrl) => {
              const ctrl = new AbortController();
              const timer = setTimeout(() => ctrl.abort(), 5000);
              try {
                const mcpRes = await fetch('/api/mcp/cheerio/call', {
                  method: 'POST',
                  signal: ctrl.signal,
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: 'cheerio_scrape_tables',
                    arguments: { url: targetUrl }
                  })
                });
                if (!mcpRes.ok) return null;
                const payload = await mcpRes.json();
                return payload?.ok &&
                  (payload?.result?.tablesCount > 0 || payload?.result?.jsonLdCount > 0)
                  ? payload.result
                  : null;
              } finally {
                clearTimeout(timer);
              }
            })
          );
          const validTables = cheerioBlocks
            .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && Boolean(r.value))
            .map((r) => r.value);
          if (validTables.length > 0) {
            rawDataText += `\n\n--- TABLEAUX VERIFIES CHEERIO MCP ---\n${JSON.stringify(validTables).slice(0, 9000)}`;
            notifyStep('Cheerio MCP', 'info', `${validTables.length} page(s) HTML structurée(s) vérifiée(s).`);
          }
        } catch {
          // Optional Cheerio table enrichment
        }
      }

      if (rawDataText && rawDataText.trim().length > 0) {
        groundingCache.set(cacheKeyWithMetric, sport, {
          text: rawDataText,
          sources: searchSources,
          verifiedEspn,
          apiNormalized
        });
      }
    }

    // ─── ÉTAPE 2 : EXTRACTION JSON STRICT (HIGH THINKING, ZÉRO CALCUL IA) ───
    notifyStep('Structuration JSON (HIGH)', 'decision', 'Vérification croisée des 10 matchs, 6 matchs lieu, H2H, cotes O/U et métriques chiffrées.');

    let rawDataToUse: any = {};
    try {
      const analysePrompt = `DONNÉES COLLECTÉES VÉRIFIÉES :
---
${rawDataText}
---

STRUCTURE STRICTEMENT DANS LE SCHÉMA JSON (${sport.toUpperCase()} | ${combinedQuery} | ${today}) :
- recentMatches.home & .away : conserve TOUS les matchs officiels vérifiés présents ci-dessus (jusqu'à 10 par équipe, hors amicaux et coupes >= 2 div / U21). Ne réduis jamais la liste à 1 match quand 10 sont fournis ! Format score [Cible]-[Adversaire], repère (D)/(E) dans opponent, sourceUrl réelle. Si mi-temps absente, mets MT1: "N/A", MT2: "N/A", targetGoalsHT: null, opponentGoalsHT: null.
- venueMatches.home (jusqu'à 6 à domicile / même surface) & .away (jusqu'à 6 à l'extérieur / même surface).
- h2hMatches : H2H officiels vérifiés présents dans les sources avec ageMonths, scores vérifiés et sourceUrl.
- totalsOdds : UNIQUEMENT des paires appariées overOdd & underOdd présentes dans les sources chez un même bookmaker (TR, 1MT, 2MT ou P1 / S1, S2, S12 ; commun et individuel ; .5 et .0).
- quantifiedContext : vrais chiffres vérifiés (xG/xGA, absences % G+A + gardien, heures de repos, matchs 14j/30j, km, météo/surface) ou null / "NC".`;

      const analyseResponse = await callAiWithRetry({
        contents: analysePrompt,
        forceRefresh: force,
        usageTag: 'structuration_json',
        config: {
          systemInstruction: SYSTEM_INSTRUCTION_ANALYZER(today, sport),
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA_ANALYZER,
          thinkingConfig: { thinkingLevel: 'HIGH' }
        }
      });
      if (analyseResponse.text) {
        rawDataToUse = safeJsonParse(analyseResponse.text);
      }
    } catch (structErr) {
      if (!verifiedEspn) throw structErr;
      console.warn('[Analyzer fallback to verifiedEspn bundle]', structErr);
    }

    // ─── ÉTAPE 2.5 : ANCRAGE DÉTERMINISTE ESPN + CONTRÔLE QUALITÉ & RATTRAPAGE ───
    const attachSource = (m: any, teamName: string) => {
      if (isRealPublicUrl(m.sourceUrl)) return String(m.sourceUrl).trim();
      const oppClean = (m.opponent || '').replace(/\s*\([DE]\)/i, '').trim().toLowerCase();
      const found = searchSources.find(
        (s) =>
          isRealPublicUrl(s.url) &&
          !s.url.includes('google.com') &&
          (s.url.toLowerCase().includes(teamName.toLowerCase()) || (oppClean && s.url.toLowerCase().includes(oppClean)))
      );
      return found ? found.url : '';
    };

    const normalizeVerifiedList = (list: any[], targetTeamName: string, defaultHome: boolean) => {
      const normalized = (list || []).map((m: any, idx: number) =>
        normalizeAndValidateMatch({ ...m, sourceUrl: attachSource(m, targetTeamName) }, targetTeamName, idx, defaultHome)
      );
      const validOnly = normalized.filter((m) => m.validationStatus !== 'NEEDS_VERIFICATION' && m.score !== 'N/A');
      return sanitizeRecentMatches(validOnly).sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
    };

    const targetHomeName = verifiedEspn?.homeTeamRef?.name || rawDataToUse?.match?.homeTeam || cleanHome;
    const targetAwayName = verifiedEspn?.awayTeamRef?.name || rawDataToUse?.match?.awayTeam || cleanAway;

    const verifiedApiHome = normalizeVerifiedList(apiNormalized?.homeMatches || verifiedEspn?.recentMatches?.home || [], targetHomeName, true);
    const verifiedApiAway = normalizeVerifiedList(apiNormalized?.awayMatches || verifiedEspn?.recentMatches?.away || [], targetAwayName, false);

    let homeMatches = normalizeVerifiedList(rawDataToUse.recentMatches?.home || [], targetHomeName, true);
    let awayMatches = normalizeVerifiedList(rawDataToUse.recentMatches?.away || [], targetAwayName, false);

    // Verified API records always take precedence over AI-parsed transcripts
    if (verifiedApiHome.length > 0) {
      homeMatches = mergePreferredMatches(verifiedApiHome, homeMatches, 10);
    }
    if (verifiedApiAway.length > 0) {
      awayMatches = mergePreferredMatches(verifiedApiAway, awayMatches, 10);
    }

    const qualityReport = checkDataQuality({
      ...rawDataToUse,
      recentMatches: { home: homeMatches, away: awayMatches },
      totalsOdds: dedupeTotalsOdds([
        ...(apiNormalized?.totalsOdds || []),
        ...(verifiedEspn?.totalsOdds || []),
        ...(Array.isArray(rawDataToUse.totalsOdds) ? rawDataToUse.totalsOdds : [])
      ]),
      standings: {
        home:
          Number(rawDataToUse?.standings?.home?.rank || 0) > 0
            ? rawDataToUse.standings.home
            : verifiedEspn?.standings?.home,
        away:
          Number(rawDataToUse?.standings?.away?.rank || 0) > 0
            ? rawDataToUse.standings.away
            : verifiedEspn?.standings?.away
      }
    });

    if (qualityReport.needsRecovery && !quotaExhausted) {
      notifyStep('Rattrapage ciblé (XHIGH)', 'info', qualityReport.summary);
      try {
        const recoveryQuery = buildTargetedRecoveryQuery(
          targetHomeName,
          targetAwayName,
          sport,
          today,
          qualityReport
        );
        const recoverySearch = await callAiWithRetry(
          {
            contents: recoveryQuery,
            forceRefresh: force,
            usageTag: 'rattrapage',
            config: {
              systemInstruction: collectorInstruction,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: 'XHIGH' }
            }
          },
          2,
          2500
        );

        if (recoverySearch.text && recoverySearch.text.trim().length > 40) {
          const recMeta = (recoverySearch.response as { groundingMetadata?: unknown } | undefined)?.groundingMetadata;
          if (recMeta) {
            searchSources.push(...buildVerifiedSources(recMeta, null, cleanHome, cleanAway, sport));
          }

          const recoveryStructured = await callAiWithRetry({
            contents: `DONNÉES DE RATTRAPAGE VÉRIFIÉES :\n${recoverySearch.text}\n\nExtrais uniquement les données complémentaires vérifiées au format JSON strict (zéro invention, omets les matchs sans score FT clair, MT1="N/A" si absente).`,
            forceRefresh: force,
            usageTag: 'rattrapage',
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_ANALYZER(today, sport),
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA_ANALYZER,
              thinkingConfig: { thinkingLevel: 'HIGH' }
            }
          });

          if (recoveryStructured.text) {
            const parsedRecovery = safeJsonParse(recoveryStructured.text);
            const recHome = normalizeVerifiedList(parsedRecovery.recentMatches?.home || [], targetHomeName, true);
            const recAway = normalizeVerifiedList(parsedRecovery.recentMatches?.away || [], targetAwayName, false);

            const merged = mergeRecoveryData(
              { ...rawDataToUse, recentMatches: { home: homeMatches, away: awayMatches } },
              { ...parsedRecovery, recentMatches: { home: recHome, away: recAway } }
            );
            rawDataToUse = merged;
            homeMatches = sanitizeRecentMatches(merged.recentMatches?.home || []).sort(
              (a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)
            );
            awayMatches = sanitizeRecentMatches(merged.recentMatches?.away || []).sort(
              (a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)
            );
          }
        }
      } catch (recoveryErr: any) {
        console.warn('[Recovery pass notice]', recoveryErr?.message || recoveryErr);
      }
    }

    if (homeMatches.length < 5 || awayMatches.length < 5) {
      throw new Error(
        `Échantillon officiel insuffisant (${homeMatches.length} matchs pour ${targetHomeName}, ${awayMatches.length} pour ${targetAwayName} — minimum 5 requis pour éviter tout calcul biaisé).`
      );
    }

    // ─── ÉTAPE 3 : NORMALISATION + CALCULS TOTALS-ONLY LOCAUX ───
    notifyStep('Calculs Totals-Only', 'decision', 'Exécution locale des modèles FCD/Convolution/NegBin/Normale et Edge No-Vig.');

    let venueHome = normalizeVerifiedList(rawDataToUse.venueMatches?.home || [], targetHomeName, true);
    let venueAway = normalizeVerifiedList(rawDataToUse.venueMatches?.away || [], targetAwayName, false);
    const verifiedVenueHome = verifiedEspn?.venueMatches?.home?.length
      ? verifiedEspn.venueMatches.home
      : verifiedApiHome.filter((m) => m.isHome);
    const verifiedVenueAway = verifiedEspn?.venueMatches?.away?.length
      ? verifiedEspn.venueMatches.away
      : verifiedApiAway.filter((m) => !m.isHome);
    if (verifiedVenueHome.length > 0) {
      venueHome = mergePreferredMatches(verifiedVenueHome, venueHome, 6);
    }
    if (verifiedVenueAway.length > 0) {
      venueAway = mergePreferredMatches(verifiedVenueAway, venueAway, 6);
    }

    const normalizeH2HRecord = (m: any) => {
      const gh = extractValidGoalNumber(m.goalsHome);
      const ga = extractValidGoalNumber(m.goalsAway);
      const scoreParts =
        gh !== undefined && ga !== undefined
          ? [gh, ga]
          : String(m.score || '')
              .trim()
              .split(/\s*[-:]\s*/)
              .map((v: string) => parseInt(v, 10));
      if (scoreParts.length !== 2 || isNaN(scoreParts[0]) || isNaN(scoreParts[1])) return null;
      const homeLabel = m.homeTeam || m.home || targetHomeName;
      const awayLabel = m.awayTeam || m.away || targetAwayName;
      const mt1Val = m.MT1 || m.mt1;
      const mt2Val = m.MT2 || m.mt2;
      return {
        ...m,
        home: homeLabel,
        away: awayLabel,
        homeTeam: homeLabel,
        awayTeam: awayLabel,
        score: m.score || `${scoreParts[0]}-${scoreParts[1]}`,
        goalsHome: scoreParts[0],
        goalsAway: scoreParts[1],
        ...(mt1Val ? { mt1: mt1Val, MT1: mt1Val } : {}),
        ...(mt2Val ? { mt2: mt2Val, MT2: mt2Val } : {}),
        ageMonths: typeof m.ageMonths === 'number' ? m.ageMonths : undefined,
        sourceUrl: isRealPublicUrl(m.sourceUrl) ? String(m.sourceUrl).trim() : ''
      };
    };

    const rawAiH2h = (rawDataToUse.h2hMatches || []).map(normalizeH2HRecord).filter(Boolean);
    const rawApiH2h = ((apiNormalized?.h2hMatches || verifiedEspn?.h2hMatches || []) as any[])
      .map(normalizeH2HRecord)
      .filter(Boolean);
    const h2hDedup = new Map<string, any>();
    for (const h of [...rawApiH2h, ...rawAiH2h]) {
      const key = `${h.date || ''}__${normOppToken(h.homeTeam)}__${normOppToken(h.awayTeam)}`;
      if (!h2hDedup.has(key)) h2hDedup.set(key, h);
    }
    const verifiedH2h = Array.from(h2hDedup.values());

    const mergedTotalsOdds = dedupeTotalsOdds([
      ...(apiNormalized?.totalsOdds || []),
      ...(verifiedEspn?.totalsOdds || []),
      ...(Array.isArray(rawDataToUse.totalsOdds) ? rawDataToUse.totalsOdds : [])
    ]);

    const mergedStandings = {
      home:
        Number(rawDataToUse?.standings?.home?.rank || 0) > 0
          ? rawDataToUse.standings.home
          : verifiedEspn?.standings?.home,
      away:
        Number(rawDataToUse?.standings?.away?.rank || 0) > 0
          ? rawDataToUse.standings.away
          : verifiedEspn?.standings?.away
    };

    const aiQ = rawDataToUse.quantifiedContext || {};
    const espnQ = verifiedEspn?.quantifiedContext || {};
    const apiInjuries = apiNormalized?.injuries;
    const formatApiInjuries = (list?: Array<{ player?: string; reason?: string }>) =>
      Array.isArray(list) && list.length > 0
        ? list.map((x) => `${x.player || 'Joueur'} (${x.reason || 'Absent'})`).join(', ')
        : undefined;
    const fallbackInjuriesSummary =
      apiInjuries && (apiInjuries.home?.length || apiInjuries.away?.length)
        ? `Dom: ${formatApiInjuries(apiInjuries.home) || 'RAS'} | Ext: ${formatApiInjuries(apiInjuries.away) || 'RAS'}`
        : undefined;

    const mergedQuantifiedContext = {
      ...espnQ,
      ...Object.fromEntries(
        Object.entries(aiQ).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== 'NC')
      ),
      restHoursHome: aiQ.restHoursHome ?? espnQ.restHoursHome ?? null,
      restHoursAway: aiQ.restHoursAway ?? espnQ.restHoursAway ?? null,
      games14dHome: aiQ.games14dHome ?? espnQ.games14dHome ?? null,
      games14dAway: aiQ.games14dAway ?? espnQ.games14dAway ?? null,
      games30dHome: aiQ.games30dHome ?? espnQ.games30dHome ?? null,
      games30dAway: aiQ.games30dAway ?? espnQ.games30dAway ?? null,
      distanceKmAway: aiQ.distanceKmAway ?? espnQ.distanceKmAway ?? null,
      rankHome: aiQ.rankHome ?? espnQ.rankHome ?? null,
      rankAway: aiQ.rankAway ?? espnQ.rankAway ?? null,
      ppgHome: aiQ.ppgHome ?? espnQ.ppgHome ?? null,
      ppgAway: aiQ.ppgAway ?? espnQ.ppgAway ?? null,
      weatherTemp: aiQ.weatherTemp && aiQ.weatherTemp !== 'NC' ? aiQ.weatherTemp : espnQ.weatherTemp,
      weatherWind: aiQ.weatherWind && aiQ.weatherWind !== 'NC' ? aiQ.weatherWind : espnQ.weatherWind,
      ...(fallbackInjuriesSummary && (!aiQ.injuriesSummary || aiQ.injuriesSummary === 'NC')
        ? { injuriesSummary: fallbackInjuriesSummary }
        : {}),
      q2Checks: Array.isArray(aiQ.q2Checks) ? aiQ.q2Checks : [],
      q2Passed: Number(aiQ.q2Passed) || 0,
      q2Total: Number(aiQ.q2Total) || 0
    };

    const intermediateResult: AnalysisResult = {
      id: Math.random().toString(36).substring(2, 11),
      timestamp: Date.now(),
      sport,
      metricType,
      sources: buildVerifiedSources(null, { ...rawDataToUse, recentMatches: { home: homeMatches, away: awayMatches } }, cleanHome, cleanAway, sport).concat(
        searchSources.filter((s) => isRealPublicUrl(s.url) && !s.url.includes('google.com'))
      ),
      match: {
        homeTeam: targetHomeName,
        awayTeam: targetAwayName,
        competition: verifiedEspn?.competition || rawDataToUse?.match?.competition || 'Compétition Officielle',
        date: verifiedEspn?.matchDateIso || rawDataToUse?.match?.date || today,
        timestamp: Date.now(),
        odds: {
          totalsLines: mergedTotalsOdds
        }
      },
      totalsOdds: mergedTotalsOdds,
      recentMatches: { home: homeMatches, away: awayMatches },
      venueMatches: { home: venueHome, away: venueAway },
      h2hMatches: verifiedH2h,
      standings: mergedStandings,
      quantifiedContext: mergedQuantifiedContext,
      predictions: [],
      expertOpinions: [],
      formAnalysis: '',
      h2hAnalysis: '',
      absencesAnalysis: '',
      playerAnalysis: '',
      summary: ''
    };

    const finalResult = await recalculateAnalysisAsync(intermediateResult);
    finalResult.complianceAudit = auditCompliance(finalResult);

    notifyStep(
      finalResult.complianceAudit.isCompliant ? 'Conformité Totals-Only validée' : 'Audit Totals-Only complété',
      'info',
      finalResult.complianceAudit.summary
    );

    // ─── ÉTAPE 4 : RAPPORT TEXTUEL FINAL SUR DONNÉES RECALCULÉES ───
    notifyStep('Rédaction du rapport', 'info', 'Génération du rapport chiffré à partir du JSON certifié.');

    const compactReportInput = {
      match: finalResult.match,
      sport: finalResult.sport,
      base10Stats: finalResult.base10Stats,
      base6VenueStats: finalResult.base6VenueStats,
      quantifiedContext: finalResult.quantifiedContext,
      h2hRecentCount: finalResult.h2hRecentCount,
      h2hObsolescenceNote: finalResult.h2hObsolescenceNote,
      predictions: finalResult.predictions,
      noBetReason: finalResult.noBetReason,
      totalsEvaluation: (finalResult.totalsEvaluation || []).slice(0, 20),
      sources: finalResult.sources
    };

    const reportResponse = await callAiWithRetry({
      contents: `Données mathématiques recalculées (Totals-Only) :\n${JSON.stringify(compactReportInput)}\n\nRédige le rapport strict sans texte qualitatif non chiffré.`,
      forceRefresh: force,
      usageTag: 'rapport_final',
      config: {
        systemInstruction: REPORT_FORMATTER_PROMPT(`${finalResult.match.homeTeam} vs ${finalResult.match.awayTeam}`, today, sport),
        thinkingConfig: { thinkingLevel: 'MEDIUM' }
      }
    });

    finalResult.report = reportResponse.text ?? 'Rapport Totals-Only généré avec succès.';
    finalResult.summary =
      finalResult.predictions.length > 0
        ? `Sélections Totals validées : ${finalResult.predictions.map((p) => `${p.type} @${p.odd}`).join(' | ')}`
        : finalResult.noBetReason || 'NO BET — Critères Totals/Value non réunis.';

    setCachedAnalysis(sport, finalResult.match.homeTeam, finalResult.match.awayTeam, finalResult);

    notifyStep('Analyse terminée', 'info', `${finalResult.match.homeTeam} vs ${finalResult.match.awayTeam} finalisé.`);

    window.dispatchEvent(
      new CustomEvent('smartpick-chatbot-event', {
        detail: {
          type: 'complete',
          matchName: `${finalResult.match.homeTeam} vs ${finalResult.match.awayTeam}`,
          report: finalResult.report,
          result: finalResult
        }
      })
    );

    return finalResult;
  } catch (err: any) {
    const errMsg = err?.message || "Erreur lors de l'analyse.";
    notifyStep("Erreur d'analyse", 'error', errMsg);
    window.dispatchEvent(
      new CustomEvent('smartpick-chatbot-event', {
        detail: { type: 'error', matchName: combinedQuery, error: errMsg }
      })
    );
    throw err;
  }
};
