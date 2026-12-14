# Compétence 3 : Structuration & Parsing des Données Collectées

Cette compétence décrit le protocole de conversion des données brutes, textuelles et non structurées issues de Google Search en un schéma JSON strict et hautement typé, prêt à être consommé par le client React et le moteur statistique Dixon-Coles.

---

## 1. Schéma JSON Strict PredictMaster V12

Pour garantir que l'application React puisse afficher les statistiques sans planter, l'IA doit renvoyer un objet JSON respectant scrupuleusement la structure ci-dessous. Tout écart (comme des champs manquants ou des types incorrects) provoquera une erreur de parsing.

```json
{
  "match": {
    "homeTeam": "Nom de l'équipe à domicile",
    "awayTeam": "Nom de l'équipe à l'extérieur",
    "date": "Date ISO (AAAA-MM-JJ)",
    "competition": "Nom de la compétition",
    "odds": { "home": 1.8, "draw": 3.4, "away": 4.2 }
  },
  "recentMatches": {
    "home": [
      { 
        "date": "Date du match", 
        "opponent": "Nom de l'adversaire", 
        "score": "2-1", 
        "goalsScored": 2, 
        "goalsConceded": 1, 
        "result": "W", 
        "isHome": true 
      }
    ],
    "away": [
      { 
        "date": "Date du match", 
        "opponent": "Nom de l'adversaire", 
        "score": "0-1", 
        "goalsScored": 0, 
        "goalsConceded": 1, 
        "result": "L", 
        "isHome": false 
      }
    ]
  },
  "h2hMatches": [
    {
      "date": "Date de la confrontation",
      "home": "Équipe Domicile",
      "away": "Équipe Extérieur",
      "score": "1-1",
      "winner": "Draw"
    }
  ],
  "standings": {
    "home": { 
      "rank": 3, 
      "played": 18, 
      "points": 36, 
      "gf_total": 34, 
      "ga_total": 15, 
      "gf_home": 20, 
      "ga_home": 6, 
      "season_variance": 1.25, 
      "alert": null 
    },
    "away": { 
      "rank": 7, 
      "played": 18, 
      "points": 28, 
      "gf_total": 28, 
      "ga_total": 22, 
      "gf_away": 12, 
      "ga_away": 14, 
      "season_variance": 1.45, 
      "alert": null 
    }
  },
  "quantitativeData": {
    "halfTimeStats": { "homeHT": "Moyenne de buts à la MT", "awayHT": "Moyenne de buts à la MT" },
    "topScorersStats": { "homeScorers": ["Joueur A (5 buts)", "Joueur B"], "awayScorers": ["Joueur C", "Joueur D"] },
    "defenseCapacity": { "homeConcededAvg": 0.83, "awayConcededAvg": 1.22 },
    "homeModel": "Poisson",
    "awayModel": "Poisson",
    "homeLambdaAtt": 1.45,
    "homeLambdaDef": 0.95,
    "awayLambdaAtt": 1.15,
    "awayLambdaDef": 1.35,
    "homeLambdaFinal": 1.55,
    "awayLambdaFinal": 1.05,
    "homeVariance": 1.25,
    "awayVariance": 1.40,
    "homeR": 1.8,
    "awayR": 2.1,
    "h2hApplied": true,
    "dcApplied": true,
    "weightedScores": { "home": [], "away": [], "weights": [] },
    "qualScore": { "home": 7, "away": 5, "verdict": "Avantage Domicile", "impactHome": 1.05, "impactAway": 0.95 },
    "notes": "Remarques sur les calculs...",
    "calculationSteps": "Étapes de résolution..."
  },
  "sources": [
    { "name": "SofaScore", "url": "https://www.sofascore.com/match-details" }
  ],
  "qualitative": {
    "absences": "Texte décrivant les absents et suspendus...",
    "momentum": "Texte décrivant la dynamique de forme récente...",
    "referee": "Nom de l'arbitre et statistiques de cartons...",
    "filtersIntelligence": {
      "trapGame": "Analyse du risque de match piège...",
      "paceStyle": "Compatibilité tactique et vitesse de jeu...",
      "meteoTerrain": "Impact de la météo et de l'état de la pelouse...",
      "climatSocial": "État moral du club, conflits internes, retards de salaires..."
    },
    "contreExpertise": {
      "alerteContradiction": "Red Teaming : Fait majeur infirmant les probabilités brutes.",
      "impactEffectif": "Évaluation de l'impact des absents majeurs sur le mu combiné.",
      "facteurMotivation": "Note de motivation de 1 à 10.",
      "fatigueVoyage": "Estimation de la fatigue physique et temps de transport.",
      "verdictFinalQuali": "Synthèse et arbitrage final entre mathématiques et terrain."
    }
  }
}
```

---

## 2. Protocole d'Étanchéité & Validation Croisée

Lors du parsing, le serveur et l'IA doivent observer une discipline de fer pour assurer l'exactitude des calculs :

### Règle d'Étanchéité Strict
Les historiques récents de l'équipe à domicile et de l'équipe à l'extérieur ne doivent **jamais être mélangés**. 
*   L'historique de l'équipe à domicile doit refléter uniquement ses matchs (à domicile et à l'extérieur).
*   L'historique de l'équipe à l'extérieur doit refléter uniquement ses propres matchs.
*   Le score d'un match doit **toujours** être formaté du point de vue de l'équipe cible analysée : `[Buts_Cible] - [Buts_Opponent]`. 
    *   *Exemple* : Si l'équipe à domicile est Arsenal, et qu'Arsenal a perdu 1-2 contre Chelsea, le score dans l'historique d'Arsenal doit être `"1-2"` avec `result: "L"`. Si l'équipe à l'extérieur est Chelsea, ce même match dans l'historique de Chelsea doit être `"2-1"` avec `result: "W"`.

### Règle Anti-Hallucination & Valeurs par Défaut
Si une statistique spécifique (par exemple, la variance de la saison ou les statistiques à la mi-temps) n'est pas trouvable sur le web en temps réel :
1.  **Ne jamais inventer ou simuler un faux score**.
2.  Utiliser la mention `"SCORE NON DISPONIBLE"` ou `"DONNÉE NON DISPONIBLE"`.
3.  Pour les données numériques requises par le modèle (ex: buts, points, rang), utiliser des valeurs de repli cohérentes (ex: `0` ou `1` pour le rang) et consigner l'absence d'information dans le champ `"notes"` ou `"alert"`.
