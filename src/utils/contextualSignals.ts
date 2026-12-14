import { RecentMatch, ContextualMatchSignal } from '../types';

/**
 * Detects contextual & tactical signals: Two-legged ties, immediate rematches,
 * recent H2H in the last 4 games, psychological advantages, and expected pace.
 */
export const detectContextualSignals = (
  homeTeam: string,
  awayTeam: string,
  homeMatches: RecentMatch[] = [],
  awayMatches: RecentMatch[] = [],
  competition: string = '',
  h2hMatches: any[] = []
): ContextualMatchSignal => {
  const clean = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hClean = clean(homeTeam);
  const aClean = clean(awayTeam);

  const compLower = (competition || '').toLowerCase();
  const isTwoLegged =
    compLower.includes('retour') ||
    compLower.includes('2nd leg') ||
    compLower.includes('second leg') ||
    compLower.includes('aller-retour') ||
    compLower.includes('aggregate') ||
    compLower.includes('playoff') ||
    compLower.includes('champions league') ||
    compLower.includes('europa') ||
    compLower.includes('conference league') ||
    compLower.includes('copa') ||
    compLower.includes('coupe');

  const legType: 'FIRST_LEG' | 'SECOND_LEG' | 'SINGLE_MATCH' = isTwoLegged
    ? compLower.includes('retour') || compLower.includes('2nd leg') || compLower.includes('second leg')
      ? 'SECOND_LEG'
      : 'FIRST_LEG'
    : 'SINGLE_MATCH';

  const recentHomeSlice = (homeMatches || []).slice(0, 4);
  const recentAwaySlice = (awayMatches || []).slice(0, 4);

  let foundMatch: RecentMatch | null = null;
  let matchIdxHome = -1;
  let matchIdxAway = -1;

  for (let i = 0; i < recentHomeSlice.length; i++) {
    const oppClean = clean(recentHomeSlice[i].opponent || recentHomeSlice[i].opponentTeam || '');
    if (oppClean.length >= 3 && (oppClean.includes(aClean) || aClean.includes(oppClean))) {
      foundMatch = recentHomeSlice[i];
      matchIdxHome = i;
      break;
    }
  }

  if (!foundMatch) {
    for (let j = 0; j < recentAwaySlice.length; j++) {
      const oppClean = clean(recentAwaySlice[j].opponent || recentAwaySlice[j].opponentTeam || '');
      if (oppClean.length >= 3 && (oppClean.includes(hClean) || hClean.includes(oppClean))) {
        foundMatch = recentAwaySlice[j];
        matchIdxAway = j;
        break;
      }
    }
  }

  if (!foundMatch && h2hMatches && h2hMatches.length > 0) {
    const latestH2H = h2hMatches[0];
    if (latestH2H) {
      foundMatch = {
        date: latestH2H.date || '',
        opponent: latestH2H.away === homeTeam ? latestH2H.away : latestH2H.home,
        score: latestH2H.score || `${latestH2H.goalsHome ?? 0}-${latestH2H.goalsAway ?? 0}`,
        goalsScored: latestH2H.goalsHome ?? 0,
        goalsConceded: latestH2H.goalsAway ?? 0,
        result: (latestH2H.goalsHome > latestH2H.goalsAway ? 'W' : latestH2H.goalsHome < latestH2H.goalsAway ? 'L' : 'D') as any,
        isHome: true
      };
    }
  }

  const hasRecentH2H = foundMatch !== null;
  const isImmediateRematch = matchIdxHome === 0 || matchIdxAway === 0;

  let psychologicalAdvantage: 'HOME' | 'AWAY' | 'NEUTRAL' = 'NEUTRAL';
  let revengeIntensity: 'HIGH' | 'MEDIUM' | 'NONE' = 'NONE';
  let recentH2HWinner: 'HOME' | 'AWAY' | 'DRAW' | undefined = undefined;

  const homeMult = 1.0;
  const awayMult = 1.0;
  let expectedPace: 'SLOWER' | 'FASTER' | 'STANDARD' = 'STANDARD';
  const keyTakeaways: string[] = [];

  if (foundMatch) {
    const scored = foundMatch.goalsScored ?? 0;
    const conceded = foundMatch.goalsConceded ?? 0;
    const isTargetHome = matchIdxHome >= 0;

    if (scored > conceded) {
      recentH2HWinner = isTargetHome ? 'HOME' : 'AWAY';
      psychologicalAdvantage = isTargetHome ? 'HOME' : 'AWAY';
      revengeIntensity = scored - conceded >= 2 ? 'HIGH' : 'MEDIUM';
    } else if (scored < conceded) {
      recentH2HWinner = isTargetHome ? 'AWAY' : 'HOME';
      psychologicalAdvantage = isTargetHome ? 'AWAY' : 'HOME';
      revengeIntensity = conceded - scored >= 2 ? 'HIGH' : 'MEDIUM';
    } else {
      recentH2HWinner = 'DRAW';
      psychologicalAdvantage = 'NEUTRAL';
      revengeIntensity = 'MEDIUM';
    }

    if (isImmediateRematch) {
      keyTakeaways.push(`🔁 Revanche Immédiate : Les deux équipes se sont affrontées lors de leur tout dernier match (${foundMatch.score || 'Score précédent'}).`);
      keyTakeaways.push('🧠 Familiarité tactique totale : Ajustements attendus sur les phases arrêtées et le pressing.');
      expectedPace = 'SLOWER';
    } else {
      keyTakeaways.push(`⚔️ Confrontation Rapprochée : Match récent disputé le ${foundMatch.date || 'récemment'} (Score : ${foundMatch.score}).`);
    }

    if (revengeIntensity === 'HIGH') {
      const loserTeam = recentH2HWinner === 'HOME' ? awayTeam : homeTeam;
      const winnerTeam = recentH2HWinner === 'HOME' ? homeTeam : awayTeam;
      keyTakeaways.push(`🔥 Volonté de Revanche Élevée pour ${loserTeam} après le revers subi contre ${winnerTeam}.`);
    }
  }

  if (isTwoLegged) {
    if (legType === 'SECOND_LEG') {
      keyTakeaways.push('🛡️ Match Retour (Élimination directe / Qualification) : Les impératifs de score cumulé dictent le rythme.');
      expectedPace = 'FASTER';
    } else {
      keyTakeaways.push('⏱️ Match Aller : Prudence tactique généralement observée en 1ère période.');
      expectedPace = 'SLOWER';
    }
  }

  if (keyTakeaways.length === 0) {
    keyTakeaways.push('📊 Rencontre standard de saison régulière sans antécédent direct immédiat sur les 4 derniers matchs.');
  }

  return {
    isTwoLeggedTie: isTwoLegged,
    legType,
    hasRecentH2H,
    isImmediateRematch,
    recentH2HDate: foundMatch?.date,
    recentH2HScore: foundMatch?.score,
    psychologicalAdvantage,
    tacticalImpactSummary: keyTakeaways.join(' '),
    revengeIntensity,
    impactScoreModifier: {
      homeMultiplier: homeMult,
      awayMultiplier: awayMult,
      expectedPace
    },
    keyTakeaways
  };
};
