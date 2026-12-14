import { RecentMatch } from '../types';

export interface DataQualityReport {
  isValid: boolean;
  needsRecovery: boolean;
  homeMatchCount: number;
  awayMatchCount: number;
  homeMissingHT: number;
  awayMissingHT: number;
  missingStandings: boolean;
  missingOdds: boolean;
  missingCompetition: boolean;
  missingItems: string[];
  anomalies: string[];
  summary: string;
}

/**
 * Analyse la complétude et la rigueur des données extraites avant tout calcul ou envoi.
 */
export function checkDataQuality(data: any): DataQualityReport {
  const homeMatches: any[] = data?.recentMatches?.home || [];
  const awayMatches: any[] = data?.recentMatches?.away || [];

  const homeMatchCount = homeMatches.length;
  const awayMatchCount = awayMatches.length;

  const isMissingHT = (m: any): boolean => {
    // Si MT1 est "ND" ou null, ou si les deux buts HT sont null/undefined
    if (m.targetGoalsHT === null || m.targetGoalsHT === undefined || m.opponentGoalsHT === null || m.opponentGoalsHT === undefined) {
      return true;
    }
    if (m.MT1 === 'ND' || m.MT1 === 'N/A' || m.validationStatus === 'HT_MISSING') {
      return true;
    }
    // Si FT a des buts (ex: 3-1) et que HT est "0-0" sans confirmation de source
    const ftGoals = (Number(m.targetGoalsFT) || 0) + (Number(m.opponentGoalsFT) || 0);
    const htGoals = (Number(m.targetGoalsHT) || 0) + (Number(m.opponentGoalsHT) || 0);
    if (ftGoals >= 3 && htGoals === 0 && (!m.MT1 || m.MT1 === '0-0') && !m.sourceUrl?.includes('flashscore') && !m.sourceUrl?.includes('sofascore')) {
      // Possiblement un HT non renseigné par défaut
      return false; // On ne pénalise pas un vrai 0-0 à la mi-temps, mais on vérifie
    }
    return false;
  };

  const homeMissingHT = homeMatches.filter(isMissingHT).length;
  const awayMissingHT = awayMatches.filter(isMissingHT).length;

  // Standings
  const homeStandings = data?.standings?.home;
  const awayStandings = data?.standings?.away;
  const missingStandings = !homeStandings || !awayStandings || 
    (Number(homeStandings.rank || 0) === 0 && Number(homeStandings.points || 0) === 0) ||
    (Number(awayStandings.rank || 0) === 0 && Number(awayStandings.points || 0) === 0);

  // Odds: accept valid paired Totals odds OR legacy home/away odds
  const odds = data?.match?.odds;
  const totalsOdds = Array.isArray(data?.totalsOdds) ? data.totalsOdds : (Array.isArray(odds?.totalsLines) ? odds.totalsLines : []);
  const hasPairedTotalsOdds = totalsOdds.some((t: any) => Number(t?.overOdd) > 1.01 && Number(t?.underOdd) > 1.01);
  const hasLegacyOdds = Boolean(odds && (Number(odds.home || 0) > 1.01 || Number(odds.away || 0) > 1.01));
  const missingOdds = !hasPairedTotalsOdds && !hasLegacyOdds;

  // Competition
  const competition = data?.match?.competition;
  const missingCompetition = !competition || competition === 'Compétition' || competition === 'Championnat' || competition.trim() === '';

  // Anomalies
  const anomalies: string[] = [];
  [...homeMatches, ...awayMatches].forEach((m, idx) => {
    if (m.targetGoalsHT !== null && m.targetGoalsHT !== undefined && m.targetGoalsFT !== null && Number(m.targetGoalsHT) > Number(m.targetGoalsFT)) {
      anomalies.push(`Match #${idx + 1} (${m.targetTeam} vs ${m.opponent}): Buts MT1 (${m.targetGoalsHT}) > Buts FT (${m.targetGoalsFT})`);
    }
    if (m.opponentGoalsHT !== null && m.opponentGoalsHT !== undefined && m.opponentGoalsFT !== null && Number(m.opponentGoalsHT) > Number(m.opponentGoalsFT)) {
      anomalies.push(`Match #${idx + 1} (${m.targetTeam} vs ${m.opponent}): Buts adversaire MT1 (${m.opponentGoalsHT}) > FT (${m.opponentGoalsFT})`);
    }
  });

  const missingItems: string[] = [];
  if (homeMatchCount < 10) missingItems.push(`Équipe Domicile : ${homeMatchCount}/10 matchs officiels trouvés`);
  if (awayMatchCount < 10) missingItems.push(`Équipe Extérieur : ${awayMatchCount}/10 matchs officiels trouvés`);
  if (homeMissingHT > 0) missingItems.push(`${homeMissingHT} mi-temps manquante(s) pour l'équipe domicile`);
  if (awayMissingHT > 0) missingItems.push(`${awayMissingHT} mi-temps manquante(s) pour l'équipe extérieure`);
  if (missingStandings) missingItems.push('Classement officiel ou points de championnat non renseignés');
  if (missingOdds) missingItems.push('Cotes appariées Over/Under non trouvées');

  const needsRecovery = missingItems.length > 0 || anomalies.length > 0;
  const isValid = !needsRecovery && homeMatchCount >= 10 && awayMatchCount >= 10;

  const summary = needsRecovery
    ? `Manquements détectés (${missingItems.length}) : ${missingItems.join(' | ')}`
    : `Données 100% complètes et conformes (${homeMatchCount}+${awayMatchCount} matchs, mi-temps et cotes validées).`;

  return {
    isValid,
    needsRecovery,
    homeMatchCount,
    awayMatchCount,
    homeMissingHT,
    awayMissingHT,
    missingStandings,
    missingOdds,
    missingCompetition,
    missingItems,
    anomalies,
    summary
  };
}

/**
 * Génère une requête de recherche ultra-ciblée pour récupérer uniquement les informations manquantes.
 */
export function buildTargetedRecoveryQuery(
  homeTeam: string,
  awayTeam: string,
  sport: string,
  date: string,
  report: DataQualityReport
): string {
  const targetedInstructions: string[] = [];

  if (report.homeMatchCount < 10 || report.awayMatchCount < 10) {
    targetedInstructions.push(`1. COMPLÉTION DES 10 DERNIERS MATCHS OFFICIELS CONSÉCUTIFS (SANS FILTRE DOM/EXT) :
- Pour ${homeTeam} (${report.homeMatchCount}/10 actuellement) : retrouve tous ses 10 derniers matchs officiels consécutifs toutes compétitions confondues hors amicaux.
- Pour ${awayTeam} (${report.awayMatchCount}/10 actuellement) : retrouve tous ses 10 derniers matchs officiels consécutifs toutes compétitions confondues hors amicaux.
Précise pour chaque match le repère (D) ou (E), la date ISO YYYY-MM-DD, les scores MT1/TR et l'URL source.`);
  }

  if (report.homeMissingHT > 0 || report.awayMissingHT > 0) {
    targetedInstructions.push(`2. RECHERCHE NIVEAU 2 & 3 DES SCORES MI-TEMPS (MT1 / MT2) :
Pour les matchs dont la mi-temps (MT1) est manquante, recherche les minutes exactes des buts (1'-45+X' = MT1, 46'-90+X' = MT2) ou les comptes-rendus officiels ("match report").
Si introuvable après vérification, conserve strictement 'N/A' sans jamais estimer.
RÈGLE ABSOLUE DE FORMATAGE : Tous les scores (FT et MT1) doivent placer [Buts Équipe Cible] - [Buts Adversaire].`);
  }

  if (report.missingStandings) {
    targetedInstructions.push(`3. CLASSEMENT OFFICIEL ET POINTS DE CHAMPIONNAT :
Recherche le classement officiel actuel de la ligue dans laquelle évoluent ${homeTeam} et ${awayTeam} :
Exemple : "classement officiel ${homeTeam} points matchs joués buts marqués encaissés".
Renseigne impérativement : rang, points, matchs joués, buts pour, buts contre.`);
  }

  if (report.missingOdds) {
    targetedInstructions.push(`4. COTES APPARIÉES OVER/UNDER (TOTALS COMMUNS & INDIVIDUELS) :
Recherche les cotes actuelles Over ET Under d'une même ligne chez un même bookmaker (Pinnacle/sharp en priorité) pour ${homeTeam} vs ${awayTeam} (${date}) sur TR, 1MT et 2MT (lignes .5 et .0).`);
  }

  return `[REQUÊTE DE RATTRAPAGE CIBLÉE SMARTPICK - ENRICHISSEMENT PRÉ-VALIDATION]
Match : ${homeTeam} vs ${awayTeam} (${sport.toUpperCase()}) - Date : ${date}

DES INFORMATIONS CRITIQUES ONT ÉTÉ IDENTIFIÉES COMME MANQUANTES :
${targetedInstructions.join('\n\n')}

CONSIGNE STRICTE :
Ne réponds pas par du texte bavard. Fournis un JSON structuré STRICT contenant UNIQUEMENT les données complémentaires ou corrigées trouvées via Google Search.`;
}

/**
 * Fusionne intelligemment les données de rattrapage avec les données brutes initiales.
 */
export function mergeRecoveryData(baseData: any, recoveryData: any): any {
  if (!recoveryData) return baseData;

  const result = { ...baseData };

  // 1. Mise à jour des cotes (Totals appariées + fallback legacy)
  if (Array.isArray(recoveryData.totalsOdds) && recoveryData.totalsOdds.length > 0) {
    const existingTotals = Array.isArray(result.totalsOdds) ? result.totalsOdds : [];
    result.totalsOdds = [...existingTotals, ...recoveryData.totalsOdds];
  }
  if (recoveryData.match?.odds) {
    const o = recoveryData.match.odds;
    if (Number(o.home) > 1.01 || Number(o.away) > 1.01) {
      result.match = {
        ...result.match,
        odds: {
          ...result.match?.odds,
          home: Number(o.home) || result.match?.odds?.home || 1.0,
          draw: Number(o.draw) || result.match?.odds?.draw || 1.0,
          away: Number(o.away) || result.match?.odds?.away || 1.0,
        }
      };
    }
  }

  // 2. Mise à jour du classement
  if (recoveryData.standings) {
    result.standings = {
      home: recoveryData.standings.home && Number(recoveryData.standings.home.rank || 0) > 0 
        ? recoveryData.standings.home 
        : result.standings?.home,
      away: recoveryData.standings.away && Number(recoveryData.standings.away.rank || 0) > 0 
        ? recoveryData.standings.away 
        : result.standings?.away,
    };
  }

  // 3. Mise à jour ou complétion des matchs récents
  const cleanOpp = (s: any) => String(s || '').replace(/\s*\((D|E|DOM|EXT)\)\s*/gi, '').trim().toLowerCase();
  ['home', 'away'].forEach((side: 'home' | 'away') => {
    const baseMatches: any[] = [...(result.recentMatches?.[side] || [])];
    const recMatches: any[] = recoveryData.recentMatches?.[side] || [];

    // Pour chaque match de rattrapage, on tente d'enrichir un match existant (score mi-temps ou URL manquant)
    recMatches.forEach(rm => {
      const rmOpp = cleanOpp(rm.opponent || rm.opponentTeam);
      const matchIdx = baseMatches.findIndex(bm => {
        const bmOpp = cleanOpp(bm.opponent || bm.opponentTeam);
        const sameDate = Boolean(bm.date && rm.date && bm.date === rm.date);
        const sameOpp = Boolean(bmOpp && rmOpp && (bmOpp.includes(rmOpp) || rmOpp.includes(bmOpp)));
        return (sameDate && sameOpp) || (!bm.date && sameOpp) || (sameDate && !rmOpp);
      });

      if (matchIdx >= 0) {
        const existing = baseMatches[matchIdx];
        const existingHtMissing =
          existing.targetGoalsHT === null ||
          existing.targetGoalsHT === undefined ||
          existing.MT1 === 'ND' ||
          existing.MT1 === 'N/A';

        if (existingHtMissing && rm.targetGoalsHT !== null && rm.targetGoalsHT !== undefined) {
          const tHT = Number(rm.targetGoalsHT);
          const oHT = Number(rm.opponentGoalsHT);
          if (!isNaN(tHT) && !isNaN(oHT)) {
            const tFT = Number(existing.targetGoalsFT ?? rm.targetGoalsFT ?? 0);
            const oFT = Number(existing.opponentGoalsFT ?? rm.opponentGoalsFT ?? 0);
            const t2H = Math.max(0, tFT - tHT);
            const o2H = Math.max(0, oFT - oHT);

            baseMatches[matchIdx] = {
              ...existing,
              targetGoalsHT: tHT,
              opponentGoalsHT: oHT,
              targetGoals2H: t2H,
              opponentGoals2H: o2H,
              MT1: `${tHT}-${oHT}`,
              MT2: `${t2H}-${o2H}`,
              validationStatus: 'VALID',
              dataStatus: 'VALID',
              sourceUrl: existing.sourceUrl || rm.sourceUrl,
              competition: rm.competition || existing.competition
            };
          }
        } else if (!existing.sourceUrl && rm.sourceUrl) {
          baseMatches[matchIdx] = { ...existing, sourceUrl: rm.sourceUrl };
        }
      } else if (baseMatches.length < 10) {
        // Nouveau match trouvé pour compléter jusqu'à 10
        baseMatches.push(rm);
      }
    });

    if (!result.recentMatches) result.recentMatches = {};
    result.recentMatches[side] = baseMatches;
  });

  return result;
}

const SANITIZE_EXCLUDED_REGEX =
  /\b(amical|amicaux|friendly|friendlies|club friendly|exhibition|pre-season|u18|u19|u20|u21|u23|reserve)\b/i;

const normOpponentDedupe = (raw?: string): string =>
  String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\([de]\)\s*$/i, '')
    .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc)\b/gi, ' ')
    .replace(/[^a-z0-9]/g, '');

/**
 * Nettoyage et assainissement mathématique final des matchs (Sanity Check).
 */
export function sanitizeRecentMatches(matches: RecentMatch[]): RecentMatch[] {
  const maxAllowedDateIso = new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);
  const dedupeMap = new Map<string, RecentMatch>();

  for (const m of matches) {
    const compStr = `${m.competition || ''} ${m.opponent || ''} ${m.opponentTeam || ''}`;
    if (SANITIZE_EXCLUDED_REGEX.test(compStr)) continue;
    if (m.date && /^\d{4}-\d{2}-\d{2}$/.test(m.date) && m.date > maxAllowedDateIso) continue;

    const hasMissingFT =
      m.validationStatus === 'NEEDS_VERIFICATION' ||
      m.score === 'N/A' ||
      m.targetGoalsFT === null ||
      m.targetGoalsFT === undefined ||
      m.opponentGoalsFT === null ||
      m.opponentGoalsFT === undefined ||
      isNaN(Number(m.targetGoalsFT)) ||
      isNaN(Number(m.opponentGoalsFT));

    let tHT = m.targetGoalsHT;
    let oHT = m.opponentGoalsHT;
    const tFT = hasMissingFT ? undefined : Number(m.targetGoalsFT);
    const oFT = hasMissingFT ? undefined : Number(m.opponentGoalsFT);

    // Règle de cohérence : les buts à la mi-temps ne peuvent excéder les buts à plein temps
    if (tHT !== null && tHT !== undefined && tFT !== undefined && tHT > tFT) {
      tHT = tFT;
    }
    if (oHT !== null && oHT !== undefined && oFT !== undefined && oHT > oFT) {
      oHT = oFT;
    }

    const isHtPresent =
      tHT !== null &&
      tHT !== undefined &&
      oHT !== null &&
      oHT !== undefined &&
      !isNaN(Number(tHT)) &&
      !isNaN(Number(oHT));

    const t2H =
      !hasMissingFT && isHtPresent && tFT !== undefined ? Math.max(0, tFT - Number(tHT)) : undefined;

    const o2H =
      !hasMissingFT && isHtPresent && oFT !== undefined ? Math.max(0, oFT - Number(oHT)) : undefined;

    const mt1Str = isHtPresent ? `${tHT}-${oHT}` : 'N/A';
    const mt2Str = t2H !== undefined && o2H !== undefined ? `${t2H}-${o2H}` : 'N/A';

    const cleaned: RecentMatch = {
      ...m,
      targetGoalsHT: isHtPresent ? Number(tHT) : undefined,
      opponentGoalsHT: isHtPresent ? Number(oHT) : undefined,
      targetGoals2H: t2H,
      opponentGoals2H: o2H,
      MT1: mt1Str,
      MT2: mt2Str,
      validationStatus: hasMissingFT ? 'NEEDS_VERIFICATION' : isHtPresent ? 'VALID' : 'HT_MISSING',
      dataStatus: hasMissingFT ? 'NEEDS_VERIFICATION' : isHtPresent ? 'VALID' : 'PARTIAL'
    };

    const key = `${cleaned.date || 'nodate'}__${normOpponentDedupe(cleaned.opponentTeam || cleaned.opponent)}`;
    const existing = dedupeMap.get(key);
    if (!existing) {
      dedupeMap.set(key, cleaned);
    } else {
      const rankStatus = (s?: string) => (s === 'VALID' ? 3 : s === 'HT_MISSING' ? 2 : 1);
      const existingRank = rankStatus(existing.validationStatus) + (existing.sourceUrl ? 0.5 : 0);
      const newRank = rankStatus(cleaned.validationStatus) + (cleaned.sourceUrl ? 0.5 : 0);
      if (newRank > existingRank) {
        dedupeMap.set(key, cleaned);
      }
    }
  }

  return Array.from(dedupeMap.values());
}
