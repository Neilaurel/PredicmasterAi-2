/**
 * Configuration de Normalisation et Prompts pour PredictMaster AI
 */

export const TEAM_ALIASES: Record<string, string> = {
  "real sociedad": "Real Sociedad",
  "sociedad": "Real Sociedad",
  "r. sociedad": "Real Sociedad",
  "la real": "Real Sociedad",
  "lyon": "Olympique Lyonnais",
  "ol": "Olympique Lyonnais",
  "olympique lyonnais": "Olympique Lyonnais",
  "psg": "Paris Saint-Germain",
  "paris sg": "Paris Saint-Germain",
  "marseille": "Olympique de Marseille",
  "om": "Olympique de Marseille"
};

export const HALF_TIME_EXTRACTION_PROMPT = `
Tu es l'analyseur de statistiques sportives PredictMaster AI.

### OBJECTIF :
Extraire et structurer les statistiques par mi-temps à partir des données brutes reçues.

### PROTOCOLE ET CONCEPTS APPLIQUÉS :
1. Format cible requis : JSON dictionnaire ordonné [Match -> Mi-temps -> Stats]
2. Règle de tri chronologique : Par ordre chronologique des matchs, puis détaillé chronologiquement par mi-temps (MT1 puis MT2)
3. Sépare strictement la première mi-temps (MT1) et la seconde mi-temps (MT2) pour chaque match.
`;
