# Compétence 1 : Structure & Chronologie de l'Application SmartPick

Cette compétence régit l'architecture globale, la hiérarchie des fichiers, le cycle de vie des requêtes et le protocole de développement chronologique de l'application **SmartPick**.

---

## 1. Architecture Globale & Flux de Données

SmartPick est structurée comme une application full-stack moderne et ultra-performante :
*   **Frontend (SPA React + Vite)** : Une interface réactive, fluide et hautement stylisée qui gère l'état local, l'affichage des tableaux de bord, les graphiques interactifs Recharts et les calculs d'aide à la décision.
*   **Backend (Express.js - `server.ts`)** : Un serveur intermédiaire sécurisé agissant comme un proxy API robuste pour l'IA (Google GenAI SDK) et les traitements d'agrégation lourds. Il garantit qu'aucune clé API ou secret de configuration ne fuite côté client.
*   **Base de données (Firebase Firestore & Auth)** : Utilisée pour persister de manière sécurisée et durable les analyses historiques, les états des bankrolls, les coupons enregistrés, et l'authentification des utilisateurs.

```
┌────────────────────────────────────────────────────────┐
│                   CLIENT (SPA React)                   │
│  - App.tsx (State, Navigation, Moteur local)           │
│  - /components (Composants spécialisés, UI, Charts)    │
│  - types.ts & constants.ts (Données partagées)         │
└───────────────────────────┬────────────────────────────┘
                            │ Requêtes API sécurisées (Proxy)
                            ▼
┌────────────────────────────────────────────────────────┐
│                  SERVEUR (Express.ts)                  │
│  - server.ts (Endpoints sécurisés, Port 3000)          │
│  - SDK @google/genai (Grounding & IA côté serveur)      │
└───────────────────────────┬────────────────────────────┘
                            │ Persistance
                            ▼
┌────────────────────────────────────────────────────────┐
│             BASE DE DONNÉES (Firebase)                 │
│  - Firestore (Analyses, Bankrolls, Historique)         │
│  - Authentication (Sécurisation des données)           │
└────────────────────────────────────────────────────────┘
```

---

## 2. Hiérarchie & Organisation des Fichiers Clés

Le codebase de SmartPick respecte une séparation stricte des rôles :

*   `/server.ts` : Point d'entrée serveur. Gère les API d'analyse, l'intégration sécurisée de Gemini et sert les fichiers statiques de production.
*   `/src/main.tsx` : Point d'entrée de l'application React. Instancie le DOM avec le wrapper d'erreur global.
*   `/src/App.tsx` : Contrôleur central de l'interface et du state global. Gère la navigation, l'initialisation des requêtes de prédiction, et les interactions utilisateur.
*   `/src/types.ts` : Contient toutes les déclarations de types TypeScript partagés (Sport, View, MatchInfo, StandingInfo, AnalysisResult, etc.) garantissant une cohérence stricte du typage.
*   `/src/constants.ts` : Centralise tous les paramètres de configuration, le lexique mathématique et les prompts de l'IA (Vérification de saison, Triple Croisement de Grounding, Génération de Rapports).
*   `/src/components/` : Composants modulaires réutilisables :
    *   `/src/components/layout/Header.tsx` : En-tête de page avec navigation et indicateurs d'état.
    *   `/src/components/layout/Sidebar.tsx` : Barre latérale de navigation pliable.
    *   `/src/components/Course.tsx` : Module de formation et d'académie.
*   `/src/utils/calculations.ts` : Regroupe les calculs statistiques locaux (Dixon-Coles, lois de Poisson, distributions binomiales négatives).
*   `/firestore.rules` & `/firebase-blueprint.json` : Configuration et sécurité de la base de données Firestore.

---

## 3. Chronologie de Développement & Cycle de Vie

Tout ajout de fonctionnalité ou modification de code doit suivre scrupuleusement la chronologie suivante pour éviter les régressions et préserver la stabilité :

### Étape A : Validation des Types
Toute nouvelle structure de données doit d'abord être déclarée dans `/src/types.ts`.
*   *Exemple* : L'ajout d'une métrique d'analyse qualitative nécessite la mise à jour immédiate de l'interface `AnalysisResult` et du schéma JSON correspondant dans `/src/constants.ts`.

### Étape B : Sécurisation du Serveur
Si la fonctionnalité nécessite un accès API tiers ou un appel à l'IA, le point de terminaison doit être créé dans `/server.ts` sous forme d'endpoint `/api/...`.
*   *Règle d'or* : Aucun appel direct à l'API Gemini ou à d'autres services sensibles depuis le frontend.

### Étape C : Intégration du State UI
Mise en place des hooks de contrôle, des variables d'état (useState, useEffect) et des handlers d'événements dans `/src/App.tsx`.
*   *Sécurité anti-boucles* : Toujours stabiliser les dépendances des `useEffect`. Privilégier les valeurs primitives pour les dépendances.

### Étape D : Intégration Visuelle "Anti-Slop"
Découpage du layout en sections visuellement épurées et structurées, stylisées exclusivement avec Tailwind CSS (voir *Compétence 5*).

### Étape E : Test & Validation Automatisée
*   Exécuter `npm run lint` (ou `tsc --noEmit`) pour valider la compilation TypeScript.
*   Exécuter le build de production `npm run build` pour garantir qu'aucune dépendance ou typage ne bloque le déploiement sur Cloud Run.
