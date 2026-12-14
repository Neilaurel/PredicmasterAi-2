import { Bankroll, CouponItem, Sport, Bet } from '../types';
import {
  COUPON_SYSTEM_INSTRUCTION,
  RESPONSE_SCHEMA_COUPONS,
  RESPONSE_SCHEMA_BET_RESOLUTION
} from '../constants';
import { callAiWithRetry, safeJsonParse } from './aiClient';

export interface AutoCouponOptions {
  sport: Sport;
  bankroll: Bankroll;
  searchStartDate?: string;
  searchEndDate?: string;
}

export const generateAutomatedCoupon = async ({
  sport,
  bankroll,
  searchStartDate,
  searchEndDate
}: AutoCouponOptions): Promise<CouponItem[]> => {
  const now = new Date();
  const today = now.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
  const startLabel =
    searchStartDate && !isNaN(new Date(searchStartDate).getTime())
      ? new Date(searchStartDate).toLocaleDateString('fr-FR')
      : today;
  const endLabel =
    searchEndDate && !isNaN(new Date(searchEndDate).getTime())
      ? new Date(searchEndDate).toLocaleDateString('fr-FR')
      : today;

  const startIso =
    searchStartDate && !isNaN(new Date(searchStartDate).getTime())
      ? new Date(searchStartDate).toISOString().slice(0, 10)
      : now.toISOString().slice(0, 10);
  const endIso =
    searchEndDate && !isNaN(new Date(searchEndDate).getTime())
      ? new Date(searchEndDate).toISOString().slice(0, 10)
      : startIso;

  // Appel 1 : Collecte des vrais matchs à venir avec cotes appariées Over/Under
  const collecteResponse = await callAiWithRetry({
    contents: `Recherche web vérifiée (Google Search) des vrais matchs officiels de ${sport} prévus entre le ${startLabel} et le ${endLabel} (hors amicaux, hors U21).
Relever pour chaque rencontre :
1. Les scores récents des 10 derniers matchs officiels et 6 derniers domicile/extérieur.
2. Les cotes appariées Over / Under (Pinnacle / sharp prioritaire) sur Temps Réglementaire et mi-temps/périodes.
Ne cite uniquement que des matchs réels vérifiés par URL.`,
    forceRefresh: true,
    usageTag: 'coupon_auto',
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  const rawDataText = collecteResponse.text ?? '';
  if (!rawDataText.trim()) {
    throw new Error('Aucun match officiel vérifié trouvé sur cette période.');
  }

  // Appel 2 : Sélections SIMPLES Totals-Only (jamais de combinés ni de 1X2/BTTS)
  const couponPrompt = `DONNÉES RÉELLES COLLECTÉES (${today}) :
---
${rawDataText}
---

Génère jusqu'à ${bankroll.maxEventsPerCoupon} sélections SIMPLES (paris simples uniquement, aucun combiné) exclusivement sur les marchés Over/Under (Total Match ou Total Individuel) pour le sport ${sport}.
Critères obligatoires : cote >= 1.25, cotes appariées vérifiées et Edge No-Vig positif. Interdiction formelle des 1X2, Vainqueur, Double Chance, Handicap, BTTS, Score Exact.`;

  const response = await callAiWithRetry({
    contents: couponPrompt,
    forceRefresh: true,
    usageTag: 'coupon_auto',
    config: {
      systemInstruction: COUPON_SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA_COUPONS
    }
  });

  if (!response.text) throw new Error('Réponse vide lors de la génération des sélections.');
  const tickets = safeJsonParse(response.text);
  const data = Array.isArray(tickets) ? tickets[0]?.selections || [] : tickets?.selections || [];

  const forbiddenMarketRegex = /\b(1x2|1n2|double chance|btts|handicap|score exact|dnb|draw no bet|vainqueur|combiné)\b/i;

  return data
    .filter((d: any) => {
      const oddNum = Number(d?.odd);
      const marketStr = String(d?.pari || '');
      if (!Number.isFinite(oddNum) || oddNum < 1.25) return false;
      if (forbiddenMarketRegex.test(marketStr)) return false;
      if (d?.timestamp) {
        const tsNum = Number(d.timestamp);
        if (!Number.isFinite(tsNum) || tsNum <= 0) return false;
        const iso = new Date(tsNum).toISOString().slice(0, 10);
        if (iso < startIso || iso > endIso) return false;
      }
      return Boolean(d?.match && String(d.match).includes(' vs '));
    })
    .map((d: any) => {
      const matchNames = String(d?.match || '').split(/\s+vs\s+/i);
      const ts = Number(d?.timestamp) || Date.now();
      return {
        match: {
          homeTeam: matchNames[0]?.trim() || 'Équipe A',
          awayTeam: matchNames[1]?.trim() || 'Équipe B',
          competition: d?.competition || 'Compétition Officielle',
          date: new Date(ts).toLocaleDateString('fr-FR'),
          timestamp: ts,
          odds: {}
        },
        prediction: {
          id: Math.random().toString(36).substring(2, 11),
          matchName: d?.match || 'Match vérifié',
          sport,
          type: d?.pari || 'Over/Under Total',
          odd: Number(d?.odd),
          confidence: parseInt(d?.confiance, 10) || 0,
          reasoning: d?.reasoning || ''
        }
      };
    });
};

export const verifyBetOutcome = async (
  bet: Bet
): Promise<{ status: 'won' | 'lost' | 'pending'; score?: string; closingOdd?: number; reason?: string }> => {
  // 1. Deterministic ESPN check first (zero AI quota used)
  try {
    const res = await fetch('/api/bets/settle-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matchName: bet.matchName,
        sport: bet.sport,
        prediction: bet.prediction,
        timestamp: bet.timestamp
      })
    });
    if (res.ok) {
      const espnRes = await res.json();
      if (espnRes?.settled && (espnRes.status === 'won' || espnRes.status === 'lost')) {
        return {
          status: espnRes.status,
          score: espnRes.score,
          closingOdd: espnRes.closingOdd,
          reason: espnRes.reason
        };
      }
    }
  } catch {
    // Fallback to Google Search Grounding if ESPN lookup unavailable
  }

  const matchDate = new Date(bet.timestamp || Date.now());
  const dateStr = matchDate.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
  const dateISO = matchDate.toISOString().slice(0, 10);

  const collecteResponse = await callAiWithRetry({
    contents: `Vérifie sur le web le score officiel (hors prolongations/TAB) et les scores par période du match "${bet.matchName}" disputé le ${dateStr} (${dateISO}). Ne simule jamais.`,
    usageTag: 'bet_verify',
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  const rawData = collecteResponse.text ?? '';
  const verdictPrompt = `Résultat collecté pour "${bet.matchName}" (${dateStr}) :
---
${rawData}
---
Pari Over/Under évalué : "${bet.prediction}" @${bet.odd}.
Détermine si ce total est gagné ("won"), perdu ("lost") ou en attente ("pending").
Réponds en JSON strict {"status":"won"|"lost"|"pending","score":"...","reason":"..."}.`;

  const response = await callAiWithRetry({
    contents: verdictPrompt,
    usageTag: 'bet_verify',
    config: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA_BET_RESOLUTION
    }
  });

  return safeJsonParse(response.text ?? '');
};
