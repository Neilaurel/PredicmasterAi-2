# Compétence 2 : Recherche en Temps Réel & Google Search Grounding

Cette compétence régit le protocole avancé de recherche web en temps réel utilisé par **SmartPick** pour collecter les meilleures données sportives fraîches à partir d'entrées minimales (par exemple, de simples noms d'équipes).

---

## 1. Exclusion de Firecrawl & Transition vers le Grounding Officiel

> 🚫 **DIRECTIVE CRITIQUE : EXCLUSION DE FIRECRAWL**
> Le scraping via Firecrawl a été entièrement exclu du projet. Toute collecte d'informations s'effectue exclusivement via la fonctionnalité de **Google Search Grounding (Google Search Tooling)** intégrée à l'API Gemini. Les anciens points d'accès serveur `/api/firecrawl/*` sont supprimés et ne doivent jamais être réintégrés.

L'utilisation du Grounding officiel offre plusieurs avantages majeurs :
1.  **Fiabilité absolue** : Pas de clés d'API tierces expirées, pas d'erreurs de limite de requêtes (rate limiting) sur Firecrawl.
2.  **Vitesse** : Les données sont récupérées directement par l'infrastructure de Google lors de l'appel du modèle.
3.  **Synthèse intelligente** : Le modèle croise les résultats de plusieurs sources (BBC, L'Équipe, SofaScore, Flashscore, Soccerway) de façon native avant de répondre.

---

## 2. Le Protocole de Recherche Interrogatif V12.0

Le système utilise une fonction centrale de génération de prompts appelée `GET_INTERROGATIVE_COLLECTION_QUERY` qui formule une consigne de recherche extrêmement directive et optimisée pour Google Search.

### Architecture d'une Requête de Grounding Idéale
Pour transformer de simples noms d'équipes (ex: "Arsenal" et "Chelsea") en un ensemble complet de données statistiques structurées, la requête envoyée à Gemini avec le bouton Google Search activé applique les principes suivants :

```typescript
const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: query,
  config: {
    tools: [{ googleSearch: {} }], // ACTIVATION DU GROUNDING GOOGLE SEARCH
    temperature: 0.2 // Température basse pour maximiser la factualité et éliminer l'hallucination
  }
});
```

### Directives d'Infiltration "Anti-Blocage" intégrées au Prompt
Afin de contourner les protections anti-bot des sites de statistiques sportives, le prompt de l'IA lui enjoint de simuler le comportement d'un navigateur mobile classique :
*   **Identité de l'agent** : Agit comme un utilisateur naviguant sur un terminal mobile proxyifié (ex: *iPhone 15 Pro / Safari iOS 17*).
*   **Stratégie de contournement** : Ne pas effectuer de requêtes de type "web scraper" agressif, mais cibler et lire les pages de scores et de calendriers de manière fluide.

---

## 3. Techniques de Requêtes Multiples pour les "Petits Championnats"

Lorsque l'utilisateur soumet un match de championnats mineurs ou régionaux (ex: National 2, divisions inférieures, championnats d'Afrique ou d'Amérique latine peu médiatisés), une simple recherche sur le match global échoue souvent. 

Le protocole SmartPick applique alors la stratégie suivante :
1.  **Exclusion des recherches globales floues** : Ne pas se contenter de chercher "ÉquipeA contre ÉquipeB".
2.  **Requêtes Individuelles Séparées** :
    *   Recherche 1 : `"[Nom Équipe Domicile] results 2025 2026"` ou `"[Nom Équipe Domicile] calendrier scores 2025"`
    *   Recherche 2 : `"[Nom Équipe Extérieur] results 2025 2026"` ou `"[Nom Équipe Extérieur] calendrier scores 2025"`
    *   Recherche 3 : `"[Nom du Championnat / Compétition] standings table 2025 2026"`
3.  **Variantes Linguistiques et Synonymes** :
    *   Essayer les abréviations, les traductions en anglais et les appellations locales.
    *   Rechercher en français et en anglais simultanément pour maximiser les chances d'indexer les pages de SofaScore, Transfermarkt ou Soccerway.

---

## 4. Protocole de Validation par "Triple Croisement"

Une fois les données brutes collectées via Google Search, l'analyste PredictMaster IA doit effectuer un croisement rigoureux des faits :
1.  **Cohérence Chronologique** : S'assurer que les 10 derniers matchs répertoriés forment une suite continue sans aucun saut de date.
2.  **Validation par le Classement** : Vérifier que la somme des victoires, nuls et défaites dans l'historique récent et le classement officiel concorde parfaitement avec les points actuels de l'équipe.
3.  **Sourcing Transparent** : Chaque fait, score ou absence doit s'accompagner de l'URL de sa source réelle (ex: SofaScore, BBC Sport) pour permettre un contrôle humain instantané par l'utilisateur final.
