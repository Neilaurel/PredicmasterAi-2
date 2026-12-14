/**
 * Normalisation et validation déterministe des matchs récents (Buts FT, MT1, MT2)
 */
import { RecentMatch } from '../types';

export const formatIsoDate = (
  rawDate?: string | number,
  fallbackIdx: number = 0,
  fallbackTimestamp?: number
): string => {
  const defaultTs =
    typeof fallbackTimestamp === 'number' && !isNaN(fallbackTimestamp) && fallbackTimestamp > 0
      ? fallbackTimestamp
      : Date.now() - fallbackIdx * 86400000;

  if (rawDate !== undefined && rawDate !== null) {
    const rawStr = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawStr)) {
      return rawStr;
    }
    const partsDate = rawStr.split(/[-/.]/);
    if (partsDate.length === 3) {
      const p0 = parseInt(partsDate[0], 10);
      const p1 = parseInt(partsDate[1], 10);
      const p2 = parseInt(partsDate[2], 10);
      if (!isNaN(p0) && !isNaN(p1) && !isNaN(p2)) {
        let d: Date;
        if (p0 > 1000) {
          d = new Date(Date.UTC(p0, p1 - 1, p2));
        } else {
          const fullYear = p2 < 100 ? (p2 >= 70 ? 1900 + p2 : 2000 + p2) : p2;
          d = new Date(Date.UTC(fullYear, p1 - 1, p0));
        }
        if (!isNaN(d.getTime())) {
          return d.toISOString().slice(0, 10);
        }
      }
    }
    const parsed = Date.parse(rawStr);
    if (!isNaN(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }

  return new Date(defaultTs).toISOString().slice(0, 10);
};

export const parseHalfScores = (m: RecentMatch): { 
  mt1Scored: number | string; 
  mt1Conceded: number | string; 
  mt2Scored: number | string; 
  mt2Conceded: number | string;
} => {
  let mt1Scored: number | string = "N/A";
  let mt1Conceded: number | string = "N/A";
  let mt2Scored: number | string = "N/A";
  let mt2Conceded: number | string = "N/A";

  if (m.MT1 && typeof m.MT1 === 'string' && m.MT1 !== 'N/A' && m.MT1 !== '') {
    const parts = m.MT1.split('-');
    if (parts.length === 2) {
      const s = parseInt(parts[0], 10);
      const c = parseInt(parts[1], 10);
      mt1Scored = isNaN(s) ? "N/A" : s;
      mt1Conceded = isNaN(c) ? "N/A" : c;
    }
  }
  
  if (m.MT2 && typeof m.MT2 === 'string' && m.MT2 !== 'N/A' && m.MT2 !== '') {
    const parts = m.MT2.split('-');
    if (parts.length === 2) {
      const s = parseInt(parts[0], 10);
      const c = parseInt(parts[1], 10);
      mt2Scored = isNaN(s) ? "N/A" : s;
      mt2Conceded = isNaN(c) ? "N/A" : c;
    }
  }

  return { mt1Scored, mt1Conceded, mt2Scored, mt2Conceded };
};

export const normalizeAndValidateMatch = (
  m: any, 
  targetTeamName: string, 
  idx: number, 
  fallbackIsHome: boolean
): RecentMatch => {
  // 1. Identify Target and Opponent
  const targetTeam = targetTeamName.trim();
  let opponentTeam = m.opponent || m.opponentTeam || m.opponent_name || m.opponentName || m.adversaire || m.adversary || m.team2 || m.against || m.clubAdverse || "";
  
  // If opponent is empty or a generic placeholder, attempt extraction from match string or homeTeam/awayTeam
  if (!opponentTeam || /^(adversaire\s*[a-z0-9]?|equipe\s*[a-z0-9]?|opponent\s*[a-z0-9]?)$/i.test(opponentTeam.trim())) {
    const cleanTarget = targetTeam.toLowerCase();
    if (m.match && typeof m.match === 'string') {
      const parts = m.match.split(/\s*(?:vs|contre|-)\s*/i);
      if (parts.length >= 2) {
        const p0 = parts[0].trim();
        const p1 = parts[1].trim();
        if (p0.toLowerCase().includes(cleanTarget) && p1) {
          opponentTeam = p1;
        } else if (p1.toLowerCase().includes(cleanTarget) && p0) {
          opponentTeam = p0;
        }
      }
    } else if (m.homeTeam && m.awayTeam) {
      if (m.homeTeam.toLowerCase().includes(cleanTarget)) {
        opponentTeam = m.awayTeam;
      } else if (m.awayTeam.toLowerCase().includes(cleanTarget)) {
        opponentTeam = m.homeTeam;
      }
    }
  }

  // Extract explicit (D)/(E)/(H)/(A) tag BEFORE stripping from opponentTeam
  const venueTagMatch = String(opponentTeam).match(/\((D|DOM|H|HOME|E|EXT|A|AWAY)\)\s*$/i);
  const extractedOppVenueTag = venueTagMatch ? venueTagMatch[1].toLowerCase() : '';
  opponentTeam = opponentTeam.replace(/\s*\((D|DOM|H|HOME|E|EXT|A|AWAY)\)\s*$/i, '').trim();
  
  // 2. Identify Home and Away
  let isPastMatchHome = fallbackIsHome;
  if (m.isHome !== undefined) {
    isPastMatchHome = m.isHome === true || m.isHome === 'true';
  } else if (m.is_home !== undefined) {
    isPastMatchHome = m.is_home === true || m.is_home === 'true';
  } else if (m.targetIsHome !== undefined) {
    isPastMatchHome = m.targetIsHome === true;
  } else if (m.venue) {
    const v = String(m.venue).toLowerCase();
    if (v.includes('ext') || v.includes('away') || v.includes('extérieur') || v.includes('ext.') || v === 'a') {
      isPastMatchHome = false;
    } else if (v.includes('dom') || v.includes('home') || v.includes('domicile') || v === 'h') {
      isPastMatchHome = true;
    }
  } else if (extractedOppVenueTag) {
    isPastMatchHome = extractedOppVenueTag === 'd' || extractedOppVenueTag === 'dom' || extractedOppVenueTag === 'h' || extractedOppVenueTag === 'home';
  } else if (m.match) {
    const matchStr = String(m.match).toLowerCase();
    const tName = targetTeam.toLowerCase();
    if (matchStr.startsWith(tName)) {
      isPastMatchHome = true;
    } else if (opponentTeam && matchStr.includes(opponentTeam.toLowerCase())) {
      const idxTarget = matchStr.indexOf(tName);
      const idxOpp = matchStr.indexOf(opponentTeam.toLowerCase());
      if (idxTarget !== -1 && idxOpp !== -1) {
        isPastMatchHome = idxTarget < idxOpp;
      }
    }
  }

  const homeTeam = isPastMatchHome ? targetTeam : opponentTeam;
  const awayTeam = isPastMatchHome ? opponentTeam : targetTeam;
  const targetIsHome = isPastMatchHome;

  // 3. Read Full-Time Goals (NEVER turn missing/N/A scores into fake 0-0 draws)
  let targetGoalsFT = 0;
  let opponentGoalsFT = 0;
  let hasValidFT = false;

  const rawScoreStr = String(m.score || m.final_score || m.scoreFT || "").trim();
  const scoreExplicitlyMissing =
    rawScoreStr !== '' &&
    /^(?:n\/?a|nd|nc|\?|-+|–+|tbd|pst|canc|annul[eé]|report[eé]|donn[eé]e non disponible)$/i.test(rawScoreStr);

  if (!scoreExplicitlyMissing) {
    const scoreMatch = rawScoreStr.match(/^(\d+)\s*[-:]\s*(\d+)$/);
    if (
      m.targetGoalsFT !== undefined &&
      m.opponentGoalsFT !== undefined &&
      m.targetGoalsFT !== null &&
      m.opponentGoalsFT !== null &&
      m.targetGoalsFT !== '' &&
      m.opponentGoalsFT !== '' &&
      !isNaN(Number(m.targetGoalsFT)) &&
      !isNaN(Number(m.opponentGoalsFT))
    ) {
      targetGoalsFT = Number(m.targetGoalsFT);
      opponentGoalsFT = Number(m.opponentGoalsFT);
      hasValidFT = true;
    } else if (scoreMatch) {
      targetGoalsFT = parseInt(scoreMatch[1], 10);
      opponentGoalsFT = parseInt(scoreMatch[2], 10);
      hasValidFT = !isNaN(targetGoalsFT) && !isNaN(opponentGoalsFT);
    } else if (
      m.goalsScored !== undefined &&
      m.goalsConceded !== undefined &&
      m.goalsScored !== null &&
      m.goalsConceded !== null &&
      m.goalsScored !== '' &&
      m.goalsConceded !== '' &&
      !isNaN(Number(m.goalsScored)) &&
      !isNaN(Number(m.goalsConceded)) &&
      (rawScoreStr === '' || !(Number(m.goalsScored) === 0 && Number(m.goalsConceded) === 0))
    ) {
      targetGoalsFT = Number(m.goalsScored);
      opponentGoalsFT = Number(m.goalsConceded);
      hasValidFT = true;
    }
  }

  // 4. Read Half-Time and 2H Goals (ZERO HALLUCINATION: never fabricate FT/2 splits)
  let targetGoalsHT: number | undefined;
  let opponentGoalsHT: number | undefined;
  let targetGoals2H: number | undefined;
  let opponentGoals2H: number | undefined;
  let hasHTData = false;
  let has2HData = false;

  if (m.targetGoalsHT !== undefined && m.opponentGoalsHT !== undefined && m.targetGoalsHT !== null && m.opponentGoalsHT !== null && m.targetGoalsHT !== '' && m.opponentGoalsHT !== '' && !isNaN(Number(m.targetGoalsHT)) && !isNaN(Number(m.opponentGoalsHT))) {
    targetGoalsHT = Number(m.targetGoalsHT);
    opponentGoalsHT = Number(m.opponentGoalsHT);
    hasHTData = true;
  } else if (m.MT1 && m.MT1 !== "DONNÉE NON DISPONIBLE" && m.MT1 !== "N/A" && m.MT1 !== "" && m.MT1 !== "ND" && m.MT1 !== "NC") {
    const parts = String(m.MT1).split('-');
    if (parts.length === 2) {
      const s = parseInt(parts[0], 10);
      const c = parseInt(parts[1], 10);
      if (!isNaN(s) && !isNaN(c)) {
        targetGoalsHT = s;
        opponentGoalsHT = c;
        hasHTData = true;
      }
    }
  } else if (m.scoreHT && m.scoreHT !== "DONNÉE NON DISPONIBLE" && m.scoreHT !== "N/A" && m.scoreHT !== "" && m.scoreHT !== "ND") {
    const parts = String(m.scoreHT).split('-');
    if (parts.length === 2) {
      const s = parseInt(parts[0], 10);
      const c = parseInt(parts[1], 10);
      if (!isNaN(s) && !isNaN(c)) {
        targetGoalsHT = s;
        opponentGoalsHT = c;
        hasHTData = true;
      }
    }
  }

  if (m.targetGoals2H !== undefined && m.opponentGoals2H !== undefined && m.targetGoals2H !== null && m.opponentGoals2H !== null && m.targetGoals2H !== '' && m.opponentGoals2H !== '' && !isNaN(Number(m.targetGoals2H)) && !isNaN(Number(m.opponentGoals2H))) {
    targetGoals2H = Number(m.targetGoals2H);
    opponentGoals2H = Number(m.opponentGoals2H);
    has2HData = true;
  } else if (m.MT2 && m.MT2 !== "DONNÉE NON DISPONIBLE" && m.MT2 !== "N/A" && m.MT2 !== "" && m.MT2 !== "ND" && m.MT2 !== "NC") {
    const parts = String(m.MT2).split('-');
    if (parts.length === 2) {
      const s = parseInt(parts[0], 10);
      const c = parseInt(parts[1], 10);
      if (!isNaN(s) && !isNaN(c)) {
        targetGoals2H = s;
        opponentGoals2H = c;
        has2HData = true;
      }
    }
  }

  // Compute missing half deterministically ONLY when FT and the complementary half are verified
  if (hasValidFT && hasHTData && !has2HData && targetGoalsHT !== undefined && opponentGoalsHT !== undefined) {
    targetGoals2H = Math.max(0, targetGoalsFT - targetGoalsHT);
    opponentGoals2H = Math.max(0, opponentGoalsFT - opponentGoalsHT);
    has2HData = true;
  } else if (hasValidFT && !hasHTData && has2HData && targetGoals2H !== undefined && opponentGoals2H !== undefined) {
    targetGoalsHT = Math.max(0, targetGoalsFT - targetGoals2H);
    opponentGoalsHT = Math.max(0, opponentGoalsFT - opponentGoals2H);
    hasHTData = true;
  }

  // Consistency check when both periods are present
  if (hasValidFT && hasHTData && targetGoalsHT !== undefined && opponentGoalsHT !== undefined) {
    if (targetGoalsHT > targetGoalsFT) targetGoalsHT = targetGoalsFT;
    if (opponentGoalsHT > opponentGoalsFT) opponentGoalsHT = opponentGoalsFT;
    if (targetGoals2H !== undefined && targetGoalsHT + targetGoals2H !== targetGoalsFT) {
      targetGoals2H = Math.max(0, targetGoalsFT - targetGoalsHT);
    }
    if (opponentGoals2H !== undefined && opponentGoalsHT + opponentGoals2H !== opponentGoalsFT) {
      opponentGoals2H = Math.max(0, opponentGoalsFT - opponentGoalsHT);
    }
  }

  const validationStatus: 'VALID' | 'HT_MISSING' | 'NEEDS_VERIFICATION' = !hasValidFT
    ? 'NEEDS_VERIFICATION'
    : hasHTData
    ? 'VALID'
    : 'HT_MISSING';
  const dataStatus: 'VALID' | 'PARTIAL' | 'NEEDS_VERIFICATION' = !hasValidFT
    ? 'NEEDS_VERIFICATION'
    : hasHTData
    ? 'VALID'
    : 'PARTIAL';

  const formattedDate = formatIsoDate(m.date, idx, m.timestamp ? Number(m.timestamp) : undefined);
  const parsedTs = Date.parse(formattedDate);
  const ts = !isNaN(parsedTs) ? parsedTs : (Number(m.timestamp) || Date.now() - idx * 86400000);

  return {
    date: formattedDate,
    opponent: opponentTeam || "Adversaire",
    score: hasValidFT ? `${targetGoalsFT}-${opponentGoalsFT}` : 'N/A',
    goalsScored: targetGoalsFT,
    goalsConceded: opponentGoalsFT,
    result: targetGoalsFT > opponentGoalsFT ? 'W' : targetGoalsFT === opponentGoalsFT ? 'D' : 'L',
    isHome: targetIsHome,
    timestamp: ts,
    MT1: hasHTData && targetGoalsHT !== undefined && opponentGoalsHT !== undefined ? `${targetGoalsHT}-${opponentGoalsHT}` : 'N/A',
    MT2: has2HData && targetGoals2H !== undefined && opponentGoals2H !== undefined ? `${targetGoals2H}-${opponentGoals2H}` : 'N/A',
    targetTeam,
    opponentTeam,
    homeTeam,
    awayTeam,
    targetIsHome,
    targetGoalsHT,
    opponentGoalsHT,
    targetGoals2H,
    opponentGoals2H,
    targetGoalsFT,
    opponentGoalsFT,
    competition: m.competition || m.league || m.championnat || m.championship || m.comp || "",
    surface: m.surface,
    sourceFormat: m.sourceFormat || (hasValidFT ? (hasHTData ? `HT ${targetGoalsHT}-${opponentGoalsHT}, FT ${targetGoalsFT}-${opponentGoalsFT}` : `FT ${targetGoalsFT}-${opponentGoalsFT} (MT N/A)`) : 'FT N/A'),
    sourceUrl: m.sourceUrl || m.url || "",
    validationStatus,
    dataStatus
  };
};
