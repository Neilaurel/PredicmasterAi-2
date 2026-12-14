# Instructions d'Intégration de l'API Gemini pour SmartPick

Ce document régit l'utilisation de l'API Gemini et de l'intelligence artificielle au sein du projet SmartPick.

## 1. Modèle, SDK & Encapsulation Serveur (Sécurité)
*   **SDK Recommandé** : Utilisez exclusivement le SDK officiel `@google/genai` côté serveur.
*   **Encapsulation Complète** : L'API Gemini est appelée uniquement depuis le serveur Node.js (`server.ts`) via la route sécurisée `/api/gemini/generate`. Le client React (`App.tsx`) ne charge plus directement le SDK et n'effectue aucun appel direct.
*   **Clé API** : La clé est lue de manière sécurisée via `process.env.GEMINI_API_KEY` côté serveur et ne transite jamais côté client.
*   **Optimisation de Quota (Modèles Flash)** : Le modèle principal par défaut est **Gemini 2.5 Flash** (`gemini-2.5-flash`). La hiérarchie des modèles autorisés en fallback est strictement ordonnée ainsi :
    1. `gemini-2.5-flash` (Modèle principal)
    2. `gemini-3.5-flash-lite` (Fallback ultra-rapide)
    3. `gemini-3.1-flash-lite` (Fallback économique nouvelle génération)
    4. `gemini-3.5-flash` (Haute performance)
    *Note* : Les anciens modèles comme Gemini 3.0 Flash (`gemini-3.0-flash-preview`) sont désormais obsolètes et retirés.

## 2. Configuration Température & Déterminisme
*   **Température par défaut (1.0)** : Comme l'intégralité des calculs mathématiques (Poisson, Dixon-Coles, lambdas, variances) a été déléguée de manière déterministe au moteur TypeScript local (`src/utils/calculations.ts`), la température de génération Gemini est réglée à sa valeur standard par défaut (`1.0`). Cela garantit un traitement fluide, naturel et sans conflit de la collecte et de la rédaction de rapports.

## 3. Recherche et Grounding (Google Search)
*   La collecte d'informations en temps réel (données sportives, classements, forme récente, météo, blessures) repose intégralement sur la fonctionnalité de **Google Search Tooling** (Search Grounding) intégrée à Gemini.
*   **Format de requête standard pour la collecte (Grounding) via le proxy** :
    Le client appelle `/api/gemini/generate` avec la configuration suivante :
    ```json
    {
      "model": "gemini-2.5-flash",
      "contents": "...",
      "config": {
        "tools": [{ "googleSearch": {} }],
        "temperature": 1.0
      }
    }
    ```

## 4. Précision Mathématique et Prédiction Dixon-Coles
*   L'IA intervient uniquement pour **extraire et structurer** les données brutes issues de Google Search (nombre de buts marqués/encaissés à domicile/à l'extérieur, historique des confrontations, forme récente, cotes, classement) et fournir des **ajustements qualitatifs** (motivations, absences, etc.).
*   **Calculs déterministes (Moteur JS/TS Local)** : L'IA ne doit faire aucun calcul de probabilité, de moyenne (λ), de variance (σ²), de Poisson ou de Dixon-Coles elle-même. C'est l'application TypeScript (`src/utils/calculations.ts`) qui effectue les calculs mathématiques purs de bout en bout, éliminant tout risque d'hallucination ou de dérive statistique.
*   **Séparation stricte des instructions (Anti-Redondance & Anti-Conflit)** :
    *   Les prompts de l'analyseur (Appel 2) et du couponneur interdisent explicitement à l'IA d'effectuer des équations ou calculs d'arrondis mathématiques. L'IA doit simplement renvoyer 0 pour les paramètres de calcul dans le JSON de sortie, et remplir rigoureusement les listes de scores réels et les classements.
    *   Le rapport textuel (Appel 3) est formaté à partir du JSON final *recalculé par le moteur local TypeScript*. Cela garantit une cohérence à 100% entre les chiffres textuels décrits par l'IA et les graphiques de probabilités affichés sur le tableau de bord de l'application.
*   Demander toujours un retour structuré au format JSON strict pour faciliter le parsing par l'application React.
