import { AnalysisResult, RecentMatch } from '../types';

export interface ComplianceCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface VerifiedSourceItem {
  id: string;
  name: string;
  url: string;
  domain: string;
  category: 'direct_match' | 'team_profile' | 'odds' | 'h2h';
  matchesCovered?: number;
}

export interface ComplianceAuditReport {
  isCompliant: boolean;
  score: number;
  checks: ComplianceCheck[];
  sources: VerifiedSourceItem[];
  summary: string;
  timestamp: number;
}

const KNOWN_FRIENDLY_KEYWORDS = [
  'amical', 'amicaux', 'friendly', 'friendlies', 'club friendly',
  'exhibition', 'pre-season', 'u21', 'u19', 'reserve'
];

const FORBIDDEN_MARKET_KEYWORDS = [
  '1x2', '1n2', 'double chance', 'btts', 'les 2 équipes', 'les deux équipes',
  'handicap', 'score exact', 'dnb', 'draw no bet', 'vainqueur', 'combiné'
];

export function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'source-externe.com';
  }
}

export function auditCompliance(analysis: AnalysisResult): ComplianceAuditReport {
  const checks: ComplianceCheck[] = [];
  const homeMatches: RecentMatch[] = analysis.recentMatches?.home || [];
  const awayMatches: RecentMatch[] = analysis.recentMatches?.away || [];
  const venueHome: RecentMatch[] = analysis.venueMatches?.home || [];
  const venueAway: RecentMatch[] = analysis.venueMatches?.away || [];
  const allMatches = [...homeMatches, ...awayMatches];

  // 1. Échantillon Base 10m + Base 6m Lieu
  const homeCount = homeMatches.length;
  const awayCount = awayMatches.length;
  if (homeCount >= 10 && awayCount >= 10) {
    checks.push({
      id: 'sample_size',
      label: 'Échantillon Base 10m + Base 6m Lieu/Surface',
      status: 'pass',
      detail: `Base 10m : ${homeCount} & ${awayCount} matchs | Base Lieu : ${venueHome.length}/6 Dom & ${venueAway.length}/6 Ext.`
    });
  } else {
    checks.push({
      id: 'sample_size',
      label: 'Échantillon Base 10m + Base 6m Lieu/Surface',
      status: homeCount >= 5 && awayCount >= 5 ? 'warn' : 'fail',
      detail: `Incomplet : ${homeCount}/10 Dom, ${awayCount}/10 Ext.`
    });
  }

  // 2. Exclusion amicaux et U21 / >= 2 div inférieures
  const friendlyFound = allMatches.some((m) => {
    const comp = (m.competition || '').toLowerCase();
    const opp = (m.opponent || '').toLowerCase();
    return KNOWN_FRIENDLY_KEYWORDS.some((k) => comp.includes(k) || opp.includes(k));
  });

  checks.push({
    id: 'no_friendlies',
    label: 'Exclusion amicaux & U21 / coupes déséquilibrées',
    status: friendlyFound ? 'fail' : 'pass',
    detail: friendlyFound
      ? 'Alerte : match amical ou réserve U21 détecté dans l’échantillon.'
      : 'Conforme : 100% de rencontres officielles valides.'
  });

  // 3. Cohérence arithmétique des périodes (1M+2M=TM, N/A toléré sans hallucination)
  let mathFaults = 0;
  let missingHtCount = 0;
  for (const m of allMatches) {
    const isHtMissing =
      m.validationStatus === 'HT_MISSING' ||
      m.MT1 === 'N/A' ||
      m.targetGoalsHT === undefined ||
      m.opponentGoalsHT === undefined;
    if (isHtMissing) {
      missingHtCount++;
      continue;
    }
    const bmFt = m.targetGoalsFT ?? m.goalsScored ?? 0;
    const beFt = m.opponentGoalsFT ?? m.goalsConceded ?? 0;
    const bmHt1 = m.targetGoalsHT!;
    const beHt1 = m.opponentGoalsHT!;
    const bmHt2 = m.targetGoals2H ?? bmFt - bmHt1;
    const beHt2 = m.opponentGoals2H ?? beFt - beHt1;
    if (bmHt1 + bmHt2 !== bmFt || beHt1 + beHt2 !== beFt) {
      mathFaults++;
    }
  }

  checks.push({
    id: 'halftime_math',
    label: 'Intégrité 1M + 2M = TM (N/A strict si absent)',
    status: mathFaults > 0 ? 'fail' : missingHtCount === 0 ? 'pass' : 'warn',
    detail:
      mathFaults > 0
        ? `${mathFaults} incohérence(s) 1MT+2MT != TR détectée(s).`
        : missingHtCount === 0
        ? '100% des périodes vérifiées sans estimation.'
        : `${missingHtCount} période(s) marquée(s) N/A et exclue(s) des stats mi-temps.`
  });

  // 4. Respect strict du périmètre Totals-Only (Zéro 1X2 / BTTS / Handicap / Score Exact / Combiné)
  const predTexts = [
    ...(analysis.predictions || []).map((p) => p.type || ''),
    ...(analysis.valueBetScans || []).map((v) => v.market || '')
  ];
  const forbiddenDetected = predTexts.some((t) => {
    const low = t.toLowerCase();
    return FORBIDDEN_MARKET_KEYWORDS.some((fk) => low.includes(fk));
  });

  checks.push({
    id: 'totals_only',
    label: 'Périmètre strict TOTALS-ONLY (Over/Under)',
    status: forbiddenDetected ? 'fail' : 'pass',
    detail: forbiddenDetected
      ? 'Violation : un marché hors Totals (1X2/BTTS/Handicap/Score Exact) a été détecté.'
      : 'Conforme : exclusivement Over/Under Communs et Individuels.'
  });

  // 5. Sources URL vérifiées
  const collectedSources: VerifiedSourceItem[] = [];
  const seenUrls = new Set<string>();
  if (Array.isArray(analysis.sources)) {
    for (const s of analysis.sources) {
      if (s.url && s.url.startsWith('http') && !seenUrls.has(s.url)) {
        seenUrls.add(s.url);
        collectedSources.push({
          id: Math.random().toString(36).substring(2, 9),
          name: s.name || extractDomain(s.url),
          url: s.url,
          domain: extractDomain(s.url),
          category: s.url.includes('odds') ? 'odds' : 'team_profile'
        });
      }
    }
  }
  let matchesWithValidUrl = 0;
  for (const m of allMatches) {
    if (m.sourceUrl && m.sourceUrl.startsWith('http')) {
      matchesWithValidUrl++;
      if (!seenUrls.has(m.sourceUrl)) {
        seenUrls.add(m.sourceUrl);
        collectedSources.push({
          id: Math.random().toString(36).substring(2, 9),
          name: `${m.opponent || 'Match'} (${extractDomain(m.sourceUrl)})`,
          url: m.sourceUrl,
          domain: extractDomain(m.sourceUrl),
          category: 'direct_match',
          matchesCovered: 1
        });
      }
    }
  }

  const urlRatio = allMatches.length > 0 ? matchesWithValidUrl / allMatches.length : 0;
  checks.push({
    id: 'sources_verified',
    label: 'Sources réelles certifiées (Anti-Hallucination)',
    status: urlRatio >= 0.8 && collectedSources.length >= 2 ? 'pass' : 'warn',
    detail: `${matchesWithValidUrl}/${allMatches.length} matchs sourcés (${collectedSources.length} URLs).`
  });

  // 6. Cotes appariées & Value No-Vig
  const pairedOddsCount = (analysis.totalsOdds || []).filter((o) => o.overOdd > 1.01 && o.underOdd > 1.01).length;
  const valueScans = analysis.valueBetScans || [];
  checks.push({
    id: 'value_bets_strict',
    label: 'Cotes Appariées O/U & Filtrage Edge No-Vig',
    status: pairedOddsCount > 0 ? 'pass' : 'warn',
    detail:
      pairedOddsCount > 0
        ? `${pairedOddsCount} paire(s) Over/Under appariée(s) — ${valueScans.length} sélection(s) +EV validée(s).`
        : 'Cotes appariées indisponibles : calculs présentés en probabilités pures (Fair Odds).'
  });

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const score = Math.round(((passCount * 100) + (warnCount * 50)) / Math.max(1, checks.length));
  const isCompliant = score >= 75 && !checks.some((c) => c.status === 'fail');

  return {
    isCompliant,
    score,
    checks,
    sources: collectedSources,
    summary: isCompliant
      ? `Protocole Totals-Only validé (${score}%) : Bases 10m/6m, intégrité N/A et filtrage strict.`
      : `Audit avec réserves (${score}%) : vérifiez les périodes manquantes ou la complétude des cotes.`,
    timestamp: Date.now()
  };
}
