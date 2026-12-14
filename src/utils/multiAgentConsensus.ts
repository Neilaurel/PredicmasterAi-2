import { AnalysisResult, MultiAgentConsensus, AgentVerdict, ValueBetScanItem } from '../types';

/**
 * Synthèse multi-agents strictement dédiée aux marchés de TOTAL (Over/Under Communs & Individuels).
 * Aucun marché 1X2, Vainqueur, Double Chance, Handicap, BTTS ou Score Exact n'est toléré.
 */
export function generateMultiAgentConsensus(result: AnalysisResult): MultiAgentConsensus {
  const sport = result.sport || 'football';
  const home = result.match.homeTeam;
  const away = result.match.awayTeam;
  const quant = result.quantitativeData;
  const qCtx = result.quantifiedContext;
  const rows = result.totalsEvaluation || [];
  const acceptedRows = rows.filter((r) => r.accepted).sort((a, b) => (b.edgeNoVig || 0) - (a.edgeNoVig || 0));
  const topRow = acceptedRows[0] || rows.filter((r) => r.scope === 'common').sort((a, b) => b.prob10m - a.prob10m)[0];

  const lambdaTotal = (quant?.homeLambdaFinal || 0) + (quant?.awayLambdaFinal || 0);
  const hasRealAccepted = acceptedRows.length > 0;

  // 1. Agent Quantitatif (FCD / Convolution / NegBin / Normale)
  const quantPick = topRow
    ? topRow.selectionLabel
    : `NO BET (Aucun palier Over/Under qualifié)`;
  const quantConfidence = topRow
    ? Math.min(94, Math.max(55, Math.round(topRow.prob10m * 100)))
    : 52;
  const quantArgument = topRow
    ? `Lambda Total 0.5/0.5 = ${lambdaTotal.toFixed(2)} (${sport.toUpperCase()}). ${topRow.selectionLabel} : Prob 10m ${(topRow.prob10m * 100).toFixed(1)}% vs Prob 6m ${(topRow.prob6m * 100).toFixed(1)}%${topRow.doubleValidation ? ' [DOUBLE VALIDATION]' : ''}.`
    : `Lambda Total = ${lambdaTotal.toFixed(2)}. Aucune divergence significative entre modèle et marché apparié.`;

  const quantAgent: AgentVerdict = {
    agentName: 'Dr. Paul Markov',
    role: 'QUANT_STATISTICIAN',
    avatar: '📊',
    verdict: quantPick,
    confidence: quantConfidence,
    marketPick: quantPick,
    riskRating: topRow?.tier === 1 ? 'FAIBLE' : topRow?.tier === 2 ? 'MODÉRÉ' : 'ÉLEVÉ',
    keyArgument: quantArgument,
    flags: [
      ...(topRow?.doubleValidation ? ['DOUBLE_VALIDATION'] : []),
      ...(topRow?.biBases ? ['BI_BASES_10M_6M'] : [])
    ]
  };

  // 2. Agent Terrain & Contexte Chiffré (Q²)
  const q2Passed = qCtx?.q2Passed ?? 0;
  const q2Total = qCtx?.q2Total ?? 0;
  const q2Ratio = q2Total > 0 ? Math.round((q2Passed / q2Total) * 100) : 0;
  const absH = qCtx?.absencesHomePctGa;
  const absA = qCtx?.absencesAwayPctGa;
  const restH = qCtx?.restHoursHome;
  const restA = qCtx?.restHoursAway;

  const scoutPick = hasRealAccepted ? topRow.selectionLabel : 'NO BET — Convergence chiffrée insuffisante';
  const scoutConfidence = q2Total > 0 ? Math.max(45, Math.min(92, Math.round(45 + q2Ratio * 0.45))) : 55;
  const scoutDetails = [
    q2Total > 0 ? `Grille Q² : ${q2Passed}/${q2Total} critères vérifiés` : 'Grille Q² : NC',
    absH !== null && absH !== undefined ? `Absences Dom : ${absH}% G+A` : null,
    absA !== null && absA !== undefined ? `Absences Ext : ${absA}% G+A` : null,
    restH !== null && restH !== undefined && restA !== null && restA !== undefined
      ? `Repos : ${restH}h vs ${restA}h`
      : null
  ]
    .filter(Boolean)
    .join(' | ');

  const scoutAgent: AgentVerdict = {
    agentName: 'Elena Varga',
    role: 'SCOUT_TACTICAL',
    avatar: '🕵️‍♀️',
    verdict: scoutPick,
    confidence: scoutConfidence,
    marketPick: scoutPick,
    riskRating: q2Total > 0 && q2Ratio >= 60 ? 'FAIBLE' : 'MODÉRÉ',
    keyArgument: scoutDetails || `Audit contextuel chiffré de ${home} vs ${away} (aucun texte non chiffré admis).`,
    flags: q2Total > 0 && q2Ratio < 50 ? ['Q2_INSUFFISANT'] : []
  };

  // 3. Agent Marché No-Vig & Risque
  const pairedCount = (result.totalsOdds || []).filter((o) => o.overOdd > 1.01 && o.underOdd > 1.01).length;
  let bookPick = 'NO BET (Cotes appariées ou Edge No-Vig insuffisants)';
  let bookConfidence = 50;
  let bookArg = '';
  const bookFlags: string[] = [];

  if (pairedCount === 0 || result.match?.odds?.isFairOdd) {
    bookArg = `Aucune paire complète Over/Under bookmaker disponible : calcul limité aux probabilités pures et cotes fair (1/P).`;
    bookFlags.push('NO_PAIRED_ODDS');
  } else if (hasRealAccepted && topRow.bookmakerOdd) {
    const edgePct = ((topRow.edgeNoVig || 0) * 100).toFixed(1);
    const ev10Pct = ((topRow.ev10m || 0) * 100).toFixed(1);
    bookPick = `${topRow.selectionLabel} @${topRow.bookmakerOdd.toFixed(2)} (${topRow.bookmaker || 'Book'})`;
    bookConfidence = Math.min(93, Math.max(62, Math.round(62 + (topRow.edgeNoVig || 0) * 350)));
    bookArg = `Paires O/U détectées : ${pairedCount}. Edge No-Vig = +${edgePct}% | EV 10m = +${ev10Pct}% | Tier ${topRow.tier}.`;
    bookFlags.push('NO_VIG_EDGE_POSITIF');
  } else {
    bookArg = `${pairedCount} paire(s) Over/Under vérifiée(s), mais aucun palier ne dépasse simultanément Edge No-Vig > 0%, Cote >= 1.25 et Bi-Bases 10m/6m.`;
    bookFlags.push('AUCUN_VALUE_TOTALS');
  }

  const bookmakerAgent: AgentVerdict = {
    agentName: 'Marcus Thorne',
    role: 'BOOKMAKER_RISK',
    avatar: '⚖️',
    verdict: bookPick,
    confidence: bookConfidence,
    marketPick: bookPick,
    riskRating: hasRealAccepted && (topRow.tier === 1 || topRow.tier === 2) ? 'FAIBLE' : 'ÉLEVÉ',
    keyArgument: bookArg,
    flags: bookFlags
  };

  const avgConf = Math.round((quantConfidence + scoutConfidence + bookConfidence) / 3);
  let consensusStatus: MultiAgentConsensus['consensusStatus'] = 'DIVISÉ';
  let stakeMult = 0.0;

  if (!hasRealAccepted) {
    consensusStatus = pairedCount === 0 ? 'DIVISÉ' : 'ALERTE_PIÈGE';
    stakeMult = 0.0;
  } else if (topRow.tier === 1 && avgConf >= 75) {
    consensusStatus = 'UNANIME';
    stakeMult = 1.0;
  } else if (topRow.tier === 2 || avgConf >= 65) {
    consensusStatus = 'MAJORITAIRE';
    stakeMult = 0.75;
  } else {
    consensusStatus = 'MAJORITAIRE';
    stakeMult = 0.5;
  }

  return {
    overallAgreement: avgConf,
    consensusStatus,
    finalSharedPick: hasRealAccepted ? `${topRow.selectionLabel} @${topRow.bookmakerOdd?.toFixed(2) || topRow.fairOdd.toFixed(2)}` : 'NO BET',
    recommendedStakeMultiplier: stakeMult,
    agents: [quantAgent, scoutAgent, bookmakerAgent],
    synthesis: hasRealAccepted
      ? `Consensus Totals-Only (${avgConf}%) sur ${topRow.selectionLabel} (Tier ${topRow.tier}, Edge No-Vig +${((topRow.edgeNoVig || 0) * 100).toFixed(1)}%).`
      : `Discipline [NO BET] appliquée : aucune sélection Over/Under ne réunit simultanément Bi-Bases 10m/6m, Edge No-Vig positif et cote >= 1.25.`
  };
}

/**
 * Scanner Value Bets Totals-Only (uniquement sur cotes réelles appariées Over/Under).
 * Retourne [] lorsque aucune cote bookmaker appariée valide n'existe (jamais de cote fictive).
 */
export function scanValueBets(result: AnalysisResult): ValueBetScanItem[] {
  if (!result.match?.odds || result.match.odds.isFairOdd) {
    return [];
  }

  const rows = result.totalsEvaluation || [];
  const accepted = rows.filter(
    (r) =>
      r.accepted &&
      r.bookmakerOdd &&
      r.bookmakerOdd >= 1.25 &&
      ((r.ev10m !== undefined && r.ev10m > 0) || (r.edgeNoVig !== undefined && r.edgeNoVig > 0))
  );

  return accepted
    .map((r) => {
      const evPct = Math.round(((r.ev10m ?? 0) * 100) * 10) / 10;
      const kelly = Math.min(3.0, Math.round((r.kellyPercent ?? 0) * 10) / 10);
      return {
        id: r.id,
        matchName: `${result.match.homeTeam} vs ${result.match.awayTeam}`,
        competition: result.match.competition || 'Compétition Officielle',
        sport: result.sport || 'football',
        market: r.selectionLabel,
        period: r.period,
        scope: r.scope,
        line: r.line,
        bookmakerOdd: r.bookmakerOdd!,
        fairOdd: r.fairOdd,
        modelProb: r.prob10m,
        impliedProb: 1 / r.bookmakerOdd!,
        noVigProb: r.noVigProb,
        expectedValue: evPct,
        kellyFractionStake: kelly,
        confidence: Math.min(95, Math.round(r.prob10m * 100)),
        riskLevel: r.tier === 1 ? ('TIER_1' as const) : r.tier === 2 ? ('TIER_2' as const) : ('TIER_3' as const),
        tier: r.tier,
        reasoning: `Base 10m ${(r.prob10m * 100).toFixed(1)}% / Base 6m ${(r.prob6m * 100).toFixed(1)}% — Edge No-Vig +${((r.edgeNoVig || 0) * 100).toFixed(1)}% (${r.bookmaker || 'Bookmaker'}).`,
        timestamp: Date.now()
      };
    })
    .sort((a, b) => b.modelProb - a.modelProb);
}
