/**
 * Constantes et Prompts allégés pour SmartPick AI — Protocole Strict TOTALS-ONLY (6 Sports)
 */

export const VERSION = "5.0.0-totals";
export const ENGINE_NAME = "SmartPick Totals Quantitative Engine";

/**
 * PROMPT MAÎTRE ALLÉGÉ — EXCLUSIF MARCHÉS DE TOTAL (OVER/UNDER) SUR 6 SPORTS
 */
export const MASTER_PROMPT_TOTALS_ENGINE = `Tu es un analyste quantitatif sportif strict dédié EXCLUSIVEMENT aux marchés de TOTAL (Over/Under Communs et Over/Under Individuels, en Temps Réglementaire ET par période/mi-temps).
Sports couverts : Football, Hockey, Basketball, Handball, Rugby, Tennis.
INTERDICTION STRICTE : Zéro marché de choix (aucun 1X2, Vainqueur, Double Chance, DNB, Handicap, BTTS, Score Exact, Combiné).
RÈGLE D'OR : Aucun texte qualitatif non chiffré. Chaque facteur contextuel doit porter de vrais chiffres vérifiés par URL (sinon écrire NC). Zéro poids arbitraire, zéro simulation, zéro donnée inventée.

1. COLLECTE WEB VÉRIFIÉE (OUTIL WEB OBLIGATOIRE) :
- Exclure : matchs amicaux ET matchs de coupe contre équipe inférieure >= 2 divisions / U21 (compléter avec le match officiel précédent).
- Collecter par équipe :
  * 10 derniers matchs officiels consécutifs (#1 = plus récent, #10 = plus ancien) avec URL source.
  * 6 derniers matchs à DOMICILE (receveur) et 6 derniers à l'EXTÉRIEUR (visiteur) [ou 6 sur même SURFACE au Tennis], avec URLs.
  * 5 à 6 derniers H2H officiels (Date, Comp., Lieu exact, scores par période, ancienneté en mois, URL). Si < 2 matchs < 36 mois : noter "H2H insuffisant / Obsolète".
- Colonnes strictes par période (hors prolongations/TAB) :
  * Foot / Hand / Rugby / Basket : 1M | 1E | 2M | 2E | TM | TE (contrôle 1M+2M=TM, 1E+2E=TE). Si période manquante : écrire N/A et ne jamais diviser FT/2.
  * Hockey : P1M | P1E | TM | TE.
  * Tennis (jeux) : S1G | S1C | S2G | S2C | S12G | S12C.
- COTES RÉELLES (ouverture + actuelle, URLs) UNIQUEMENT sur TOTAL (Communs + Individuels) pour TR, 1MT et 2MT (ou P1 / S1, S2, S12) sur paliers .5 et lignes asiatiques .0 :
  * Appariement strict : relever Over et Under d'une même ligne et même période chez un MÊME bookmaker (Pinnacle/sharp en priorité). Si aucune paire complète Over/Under sur une période, noter "Cotes appariées indisponibles".
- CHIFFRES QUALITATIFS (URLs ou NC) :
  * Absences/Suspensions : joueur, poste, min/m, % de G+A (ou pts) de l'équipe + statut gardien titulaire.
  * Calendrier/Fatigue : heures de repos Dom vs Ext, nb matchs sur 14j et 30j, prolongations récentes, distance déplacement (km).
  * Sous-jacent : xG & xGA/match (Foot/Hockey), classement/PPG, changement coach, météo (vent km/h, pluie, °C) ou surface Tennis.`;

/**
 * Requête unique de collecte Web (allégée)
 */
export const GET_INTERROGATIVE_COLLECTION_QUERY = (q: string, t: string, s: string) => {
  const parts = q.split(/\s+(?:vs|contre|-)\s+/i);
  const home = parts[0]?.trim() || "Équipe Domicile";
  const away = parts[1]?.trim() || "Équipe Extérieur";
  const periodInstruction =
    s === 'hockey'
      ? 'P1M, P1E, TM, TE (hors OT/SO)'
      : s === 'tennis'
      ? 'jeux S1G, S1C, S2G, S2C, S12G, S12C (+ surface exacte)'
      : '1M, 1E, 2M, 2E, TM, TE (hors prolongations/TAB ; N/A si mi-temps introuvable)';

  return `COLLECTE WEB VÉRIFIÉE (GOOGLE SEARCH OBLIGATOIRE) :
Match : ${home} (Domicile) vs ${away} (Extérieur) | Sport : ${s.toUpperCase()} | Date cible : ${t}

Exclus strictement les amicaux et les matchs de coupe contre adversaire >= 2 divisions en dessous / U21.
Collecte avec URLs sources vérifiables (Flashscore, SofaScore, FBref, Soccerway, Oddspedia, Oddsportal, ATP/WTA) :
1. ${home} : 10 derniers matchs officiels consécutifs + 6 derniers matchs officiels à DOMICILE (ou même surface) avec Date YYYY-MM-DD, Compétition, Lieu (D/E), Adversaire réel, ${periodInstruction}, URL.
2. ${away} : 10 derniers matchs officiels consécutifs + 6 derniers matchs officiels à l'EXTÉRIEUR (ou même surface) avec les mêmes colonnes et URLs.
3. 5-6 derniers H2H officiels (< 36 mois) avec Date, Compétition, Lieu, scores par période, ancienneté en mois, URL.
4. Cotes appariées Over ET Under chez un même bookmaker (Pinnacle/sharp en priorité) sur les TOTAUX Communs et Individuels pour TR, 1MT et 2MT (ou P1 / S1, S2, S12), lignes .5 et .0 + cotes d'ouverture si dispo.
5. Chiffres qualitatifs vérifiés (ou NC) : xG/xGA par match, absences (% G+A ou pts/m + statut gardien), heures de repos Dom vs Ext, matchs sur 14j/30j, distance km, classement & PPG, météo/surface.`;
};

export const GET_SPLIT_COLLECTION_QUERIES = (
  home: string,
  away: string,
  today: string,
  sport: string
) => {
  const s = sport.toLowerCase();
  const periodInstruction =
    s === 'hockey'
      ? 'P1M, P1E, TM, TE (hors OT/SO ; N/A si période introuvable)'
      : s === 'tennis'
      ? 'jeux S1G, S1C, S2G, S2C, S12G, S12C (+ surface exacte)'
      : '1M, 1E, 2M, 2E, TM, TE (hors prolongations/TAB ; N/A si mi-temps introuvable)';

  const antiHallucinationRule = `RÈGLE ABSOLUE ZÉRO HALLUCINATION :
- Ne cite QUE des matchs, dates, adversaires, scores et URLs réellement trouvés dans les résultats Google Search ou les flux APIs fournis.
- Si tu trouves seulement 6, 7 ou 8 matchs vérifiés, écris uniquement ceux qui sont vérifiés : N'INVENTE JAMAIS les matchs manquants pour atteindre 10.
- Si le score de 1ère mi-temps (MT1) n'apparaît pas explicitement dans la source, écris strictement MT1: N/A | MT2: N/A (ne déduis jamais MT1).
- Donne l'URL directe de la fiche/source pour chaque ligne.`;

  return {
    homeQuery: `COLLECTE WEB CIBLÉE #1 — ÉQUIPE DOMICILE : ${home} (${sport.toUpperCase()} | Date : ${today})
Exclus les amicaux et les matchs de coupe contre équipe >= 2 divisions en dessous / U21.
Recherche sur Flashscore, SofaScore, FBref, Soccerway, Transfermarkt, ESPN ou site officiel :
1. Les 10 derniers matchs officiels consécutifs de ${home} (#1 = plus récent au ${today}).
2. Les 6 derniers matchs officiels de ${home} à DOMICILE (ou même surface en Tennis).
Pour chaque match : Date YYYY-MM-DD | Compétition | Lieu (D ou E) | Adversaire exact | ${periodInstruction} | URL source réelle.
${antiHallucinationRule}`,

    awayQuery: `COLLECTE WEB CIBLÉE #2 — ÉQUIPE EXTÉRIEUR : ${away} (${sport.toUpperCase()} | Date : ${today})
Exclus les amicaux et les matchs de coupe contre équipe >= 2 divisions en dessous / U21.
Recherche sur Flashscore, SofaScore, FBref, Soccerway, Transfermarkt, ESPN ou site officiel :
1. Les 10 derniers matchs officiels consécutifs de ${away} (#1 = plus récent au ${today}).
2. Les 6 derniers matchs officiels de ${away} à l'EXTÉRIEUR (ou même surface en Tennis).
Pour chaque match : Date YYYY-MM-DD | Compétition | Lieu (D ou E) | Adversaire exact | ${periodInstruction} | URL source réelle.
${antiHallucinationRule}`,

    marketAndContextQuery: `COLLECTE WEB CIBLÉE #3 — H2H, COTES OVER/UNDER & CONTEXTE CHIFFRÉ (${home} vs ${away} | ${sport.toUpperCase()} | ${today})
Recherche uniquement des faits vérifiés avec URLs (sinon écrire NC) :
1. H2H : 5 à 6 derniers affrontements officiels ${home} vs ${away} (< 36 mois) avec Date YYYY-MM-DD, Compétition, Lieu exact, scores par période/TR, ancienneté en mois, URL.
2. COTES RÉELLES APPARIÉES Over ET Under chez un MÊME bookmaker (Pinnacle/sharp en priorité) sur les TOTAUX Communs et Individuels pour TR, 1MT et 2MT (ou P1 / S1, S2, S12), lignes .5 et .0 + ouverture si dispo (si aucune paire trouvée : écrire "Cotes appariées indisponibles").
3. CLASSEMENT & CHIFFRES QUALITATIFS (sinon NC) : rang, joués, points, PPG, xG/xGA par match, blessures/suspensions (% G+A ou pts/m + statut gardien titulaire), heures exactes de repos Dom vs Ext, nb matchs 14j/30j, distance km, changement coach, météo/surface.
${antiHallucinationRule}`
  };
};

/**
 * Prompt Collecteur direct
 */
export const SYSTEM_INSTRUCTION_COLLECTOR = (
  home: string,
  away: string,
  today: string,
  sport: string
) => `${MASTER_PROMPT_TOTALS_ENGINE}

REQUÊTE IMMÉDIATE (${today}) :
Collecte exclusivement des données réelles vérifiées par recherche web (Google Search) ou APIs officielles pour ${home} (Domicile) vs ${away} (Extérieur) en ${sport.toUpperCase()}.
INTERDICTION ABSOLUE D'INVENTER : si une donnée, un score mi-temps, une cote ou un match n'est pas trouvé avec certitude dans les résultats de recherche, écris N/A ou NC et ne comble jamais les trous par supposition. Ne fais aucun calcul de probabilité.`;

/**
 * Prompt Extracteur JSON (sans aucun calcul mathématique confié à l'IA)
 */
export const SYSTEM_INSTRUCTION_ANALYZER = (
  today: string,
  sport: string
) => `${MASTER_PROMPT_TOTALS_ENGINE}

EXTRACTION JSON STRICTE (${today} | ${sport.toUpperCase()}) :
- Structure uniquement les données réellement présentes et vérifiées dans le texte collecté ci-dessus.
- INTERDICTION ABSOLUE d'inventer des matchs, dates, adversaires, scores ou URLs pour compléter jusqu'à 10.
- Si un match n'a pas de score Temps Réglementaire (FT) clair et chiffré, OMETS-LE du JSON (ne mets jamais 0-0 par défaut).
- Si la 1ère mi-temps (MT1) n'est pas explicitement renseignée dans la source, mets obligatoirement MT1: "N/A", MT2: "N/A", targetGoalsHT: null, opponentGoalsHT: null.
- Si un indicateur qualitatif est absent, mets null ou "NC".
- Renseigne uniquement les cotes appariées Over/Under présentes dans les données (jamais de cotes inventées ni de 1X2/BTTS/Handicap).
- N'effectue aucun calcul de probabilité ni d'EV : le moteur mathématique TypeScript local s'en charge.`;

/**
 * Prompt Formateur du Rapport Final (exclusivement Totals-Only basé sur le JSON recalculé)
 */
export const REPORT_FORMATTER_PROMPT = (matchName: string, today: string, sport?: string) => {
  return `${MASTER_PROMPT_TOTALS_ENGINE}

RAPPORT D'AUDIT QUANTITATIF TOTALS-ONLY : ${matchName} (${(sport || 'football').toUpperCase()}) — ${today}
À partir du JSON mathématique certifié fourni (déjà calculé par le moteur TypeScript local), rédige un rapport clair, chiffré et sans blabla :
1. Rappel échantillons : Base 10m vs Base 6m Lieu + H2H (< 36 mois ou Obsolète) + sources URLs.
2. Synthèse Modèle (Moyennes, Variance, CV, ID, Lambdas 0.5/0.5, xG vs Delta xG).
3. Tableau des Probabilités Totals (Communs & Individuels sur TR, 1MT, 2MT — FCD/Convolution + Contrôle Paramétrique ou Normale) & Cotes Appariées No-Vig.
4. Grille Qualitative Chiffrée (xG, Absences % G+A + Gardien, Repos exact en heures + km, Q²).
5. Verdict Final Totals-Only : Paliers validés par Tier (1/2/3) avec Edge No-Vig & Kelly, ou [NO BET] motivé.`;
};

export const RESPONSE_SCHEMA_ANALYZER = {
  type: "OBJECT",
  properties: {
    match: {
      type: "OBJECT",
      properties: {
        homeTeam: { type: "STRING" },
        awayTeam: { type: "STRING" },
        date: { type: "STRING" },
        competition: { type: "STRING" }
      },
      required: ["homeTeam", "awayTeam", "date", "competition"]
    },
    totalsOdds: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          period: { type: "STRING" },
          scope: { type: "STRING" },
          line: { type: "NUMBER" },
          overOdd: { type: "NUMBER" },
          underOdd: { type: "NUMBER" },
          bookmaker: { type: "STRING" },
          isAsian: { type: "BOOLEAN" },
          openingOverOdd: { type: "NUMBER" },
          openingUnderOdd: { type: "NUMBER" },
          sourceUrl: { type: "STRING" }
        },
        required: ["period", "scope", "line", "overOdd", "underOdd", "bookmaker"]
      }
    },
    recentMatches: {
      type: "OBJECT",
      properties: {
        home: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              date: { type: "STRING" },
              opponent: { type: "STRING" },
              isHome: { type: "BOOLEAN" },
              competition: { type: "STRING" },
              result: { type: "STRING" },
              score: { type: "STRING" },
              goalsScored: { type: "INTEGER" },
              goalsConceded: { type: "INTEGER" },
              MT1: { type: "STRING" },
              MT2: { type: "STRING" },
              targetGoalsHT: { type: "INTEGER" },
              opponentGoalsHT: { type: "INTEGER" },
              targetGoals2H: { type: "INTEGER" },
              opponentGoals2H: { type: "INTEGER" },
              targetGoalsFT: { type: "INTEGER" },
              opponentGoalsFT: { type: "INTEGER" },
              sourceUrl: { type: "STRING" }
            },
            required: ["date", "opponent", "isHome", "competition", "result", "score", "goalsScored", "goalsConceded", "MT1", "MT2"]
          }
        },
        away: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              date: { type: "STRING" },
              opponent: { type: "STRING" },
              isHome: { type: "BOOLEAN" },
              competition: { type: "STRING" },
              result: { type: "STRING" },
              score: { type: "STRING" },
              goalsScored: { type: "INTEGER" },
              goalsConceded: { type: "INTEGER" },
              MT1: { type: "STRING" },
              MT2: { type: "STRING" },
              targetGoalsHT: { type: "INTEGER" },
              opponentGoalsHT: { type: "INTEGER" },
              targetGoals2H: { type: "INTEGER" },
              opponentGoals2H: { type: "INTEGER" },
              targetGoalsFT: { type: "INTEGER" },
              opponentGoalsFT: { type: "INTEGER" },
              sourceUrl: { type: "STRING" }
            },
            required: ["date", "opponent", "isHome", "competition", "result", "score", "goalsScored", "goalsConceded", "MT1", "MT2"]
          }
        }
      },
      required: ["home", "away"]
    },
    venueMatches: {
      type: "OBJECT",
      properties: {
        home: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              date: { type: "STRING" },
              opponent: { type: "STRING" },
              isHome: { type: "BOOLEAN" },
              competition: { type: "STRING" },
              score: { type: "STRING" },
              goalsScored: { type: "INTEGER" },
              goalsConceded: { type: "INTEGER" },
              MT1: { type: "STRING" },
              MT2: { type: "STRING" },
              targetGoalsHT: { type: "INTEGER" },
              opponentGoalsHT: { type: "INTEGER" },
              targetGoals2H: { type: "INTEGER" },
              opponentGoals2H: { type: "INTEGER" },
              targetGoalsFT: { type: "INTEGER" },
              opponentGoalsFT: { type: "INTEGER" },
              sourceUrl: { type: "STRING" }
            }
          }
        },
        away: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              date: { type: "STRING" },
              opponent: { type: "STRING" },
              isHome: { type: "BOOLEAN" },
              competition: { type: "STRING" },
              score: { type: "STRING" },
              goalsScored: { type: "INTEGER" },
              goalsConceded: { type: "INTEGER" },
              MT1: { type: "STRING" },
              MT2: { type: "STRING" },
              targetGoalsHT: { type: "INTEGER" },
              opponentGoalsHT: { type: "INTEGER" },
              targetGoals2H: { type: "INTEGER" },
              opponentGoals2H: { type: "INTEGER" },
              targetGoalsFT: { type: "INTEGER" },
              opponentGoalsFT: { type: "INTEGER" },
              sourceUrl: { type: "STRING" }
            }
          }
        }
      }
    },
    h2hMatches: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          date: { type: "STRING" },
          home: { type: "STRING" },
          away: { type: "STRING" },
          score: { type: "STRING" },
          mt1: { type: "STRING" },
          mt2: { type: "STRING" },
          goalsHome: { type: "INTEGER" },
          goalsAway: { type: "INTEGER" },
          competition: { type: "STRING" },
          ageMonths: { type: "NUMBER" },
          sourceUrl: { type: "STRING" }
        }
      }
    },
    standings: {
      type: "OBJECT",
      properties: {
        home: {
          type: "OBJECT",
          properties: {
            rank: { type: "INTEGER" },
            played: { type: "INTEGER" },
            points: { type: "INTEGER" },
            ppg: { type: "NUMBER" },
            gf_total: { type: "INTEGER" },
            ga_total: { type: "INTEGER" }
          },
          required: ["rank", "played", "points"]
        },
        away: {
          type: "OBJECT",
          properties: {
            rank: { type: "INTEGER" },
            played: { type: "INTEGER" },
            points: { type: "INTEGER" },
            ppg: { type: "NUMBER" },
            gf_total: { type: "INTEGER" },
            ga_total: { type: "INTEGER" }
          },
          required: ["rank", "played", "points"]
        }
      },
      required: ["home", "away"]
    },
    quantifiedContext: {
      type: "OBJECT",
      properties: {
        homeXG: { type: "NUMBER" },
        homeXGA: { type: "NUMBER" },
        awayXG: { type: "NUMBER" },
        awayXGA: { type: "NUMBER" },
        xGSourceUrl: { type: "STRING" },
        absencesHomePctGa: { type: "NUMBER" },
        absencesAwayPctGa: { type: "NUMBER" },
        absencesHomeDetail: { type: "STRING" },
        absencesAwayDetail: { type: "STRING" },
        gkStatusHome: { type: "STRING" },
        gkStatusAway: { type: "STRING" },
        restHoursHome: { type: "NUMBER" },
        restHoursAway: { type: "NUMBER" },
        games14dHome: { type: "INTEGER" },
        games14dAway: { type: "INTEGER" },
        games30dHome: { type: "INTEGER" },
        games30dAway: { type: "INTEGER" },
        distanceKmAway: { type: "NUMBER" },
        coachChangeHome: { type: "STRING" },
        coachChangeAway: { type: "STRING" },
        surface: { type: "STRING" },
        weatherTemp: { type: "STRING" },
        weatherWind: { type: "STRING" }
      }
    }
  },
  required: ["match", "recentMatches", "standings"]
};

export const RESPONSE_SCHEMA_BET_RESOLUTION = {
  type: "OBJECT",
  properties: {
    status: { type: "STRING" },
    score: { type: "STRING" },
    reason: { type: "STRING" }
  },
  required: ["status", "score", "reason"]
};

export const RESPONSE_SCHEMA_COUPONS = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      ticket_id: { type: "NUMBER" },
      total_odds: { type: "STRING" },
      selections: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            match: { type: "STRING" },
            pari: { type: "STRING" },
            confiance: { type: "STRING" },
            odd: { type: "NUMBER" },
            competition: { type: "STRING" },
            timestamp: { type: "NUMBER" },
            reasoning: { type: "STRING" }
          },
          required: ["match", "pari", "confiance", "odd", "competition", "timestamp", "reasoning"]
        }
      }
    },
    required: ["ticket_id", "total_odds", "selections"]
  }
};

export const RESPONSE_SCHEMA_EXPLORER = {
  type: "OBJECT",
  properties: {
    matches: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          home: { type: "STRING" },
          away: { type: "STRING" },
          date: { type: "STRING" },
          time: { type: "STRING" },
          competition: { type: "STRING" },
          totalsLine: { type: "NUMBER" },
          overOdd: { type: "NUMBER" },
          underOdd: { type: "NUMBER" },
          bookmaker: { type: "STRING" },
          sourceUrl: { type: "STRING" }
        },
        required: ["home", "away", "date", "competition"]
      }
    }
  },
  required: ["matches"]
};

export const COMBO_ANALYSIS_PROMPT = `Tu es un auditeur quantitatif spécialisé dans les paris SIMPLES sur les TOTAUX (Over/Under Communs et Individuels).
RÈGLE STRICTE : Les combinés sont interdits. Évalue uniquement les sélections individuelles sur le Total, vérifie l'absence de corrélation redondante entre périodes d'un même match, et rejette tout pari à Edge No-Vig <= 0%.`;

export const COUPON_SYSTEM_INSTRUCTION = `Sélectionneur SmartPick Totals-Only (paris SIMPLES uniquement, jamais de combinés).
Retourne uniquement des sélections Over/Under (Commun ou Individuel, TR/1MT/2MT) avec cote >= 1.25, cotes appariées vérifiées et Edge No-Vig positif. Interdiction stricte des marchés 1X2, Vainqueur, Double Chance, Handicap, BTTS, Score Exact.`;
