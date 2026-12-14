# Instructions de Personnalisation pour l'Agent SmartPick

Ce fichier définit les directives de développement, l'identité et les contraintes techniques du projet **SmartPick** afin de guider les futurs agents IA intervenant sur le codebase.

## 1. Identité & Rôle du Projet
**SmartPick** est une application d'analyse et de pronostics sportifs (Football et Basket-ball) de niveau professionnel. Elle intègre :
*   Un moteur d'analyse statistique basé sur le modèle mathématique de **Dixon-Coles**.
*   Un système de **Google Web Search Grounding** (recherche Google en temps réel) pour collecter les dernières données, blessures, dynamiques d'équipes et statistiques fraîches avant d'alimenter le modèle prédictif.
*   Un tableau de bord complet (Dashboard, Historique, Bankroll, Formation, Live, Coupons de pari).

## 3. Spécification & Protocole d'Analyse Quantitative & Value Bets
L'agent applique strictement la méthodologie quantitative certifiée :

*   **Périmètre & Échantillon des 10 Derniers Matchs Consécutifs** :
    *   Prendre rigoureusement les **10 derniers matchs officiels les plus récents et consécutifs** toutes compétitions confondues pour chaque équipe (ordre anti-chronologique : Match 1 = plus récent), **sans filtrer par domicile ou extérieur**.
    *   Exclusion formelle des matchs amicaux.
    *   Indiquer systématiquement le nom complet de l'adversaire et le lieu de chaque match via la mention **(D)** pour Domicile ou **(E)** pour Extérieur à côté de l'adversaire (ex: `Elche CF (E)`, `Racing Santander (D)`).
    *   Afficher systématiquement les **liens sources vérifiés** pour chaque match et chaque statistique afin de garantir zéro donnée hallucinant ou simulée.
    *   Découpage temporel des buts obligatoire : Buts Marqués (BM) et Encaissés (BE) séparés pour MT1, MT2 (calculé déterministement : $BM_{MT2} = BM_{FT} - BM_{MT1}$ et $BE_{MT2} = BE_{FT} - BE_{MT1}$) et FT.
*   **Synthèse Comparative de Forme & Analyse des Résultats** :
    *   Bilan global 10 matchs ($V - N - D$).
    *   Bilan court terme (5 derniers matchs).
    *   Indice Dynamique de Forme (IDF sur 15 pts : Victoire = 3 pts, Nul = 1 pt, Défaite = 0 pt).
*   **Modélisation Quantitative & Croisement Attaque / Défense** :
    *   Calcul direct et simple par croisement de l'attaque de chaque équipe avec la défense adverse :
    *   $\lambda_1 = (\text{Moyenne BM}_1 + \text{Moyenne BE}_2) / 2$
    *   $\lambda_2 = (\text{Moyenne BM}_2 + \text{Moyenne BE}_1) / 2$
    *   Espérance totale du match = $\lambda_1 + \lambda_2$.
*   **Filtrage Strict : UNIQUEMENT LES VALUE BETS** :
    *   Comparaison de la probabilité modélisée $P_{\text{estimée}}$ avec la cote du marché ($P_{\text{implicite}} = 100 / \text{Cote}$).
    *   Règle absolue : Ne retenir QUE les sélections avec $\text{EV} > 0\%$ ($\text{EV} = (P_{\text{estimée}} \times \text{Cote}) - 100$). Rejeter formellement tout pari à cote négative, cote piège ou cote trop écrasée par le marché.
*   **Résultat Final : Classement par Probabilité Décroissante** :
    *   Tri impératif des Value Bets par probabilité estimée décroissante (de la sélection la plus sûre / pourcentage le plus élevé vers la plus risquée).
    *   Tableau standardisé : Rang | Marché / Sélection | Cote Bookmaker | Probabilité Implicite | Probabilité Estimée | Valeur / EV (%) | Justification Synthétique.

### 🧠 Chaîne de Raisonnement Déterministe (Standard de Pensée de l'Agent)
Avant de restituer l'audit, l'agent exécute impérativement les étapes mentales :
1. **Confirmation de l'affiche et de la date** : vérifier la compétition officielle et le calendrier.
2. **Extraction des 10 matchs consécutifs Équipe 1** : relever les 10 matchs récents consécutifs (tous matchs officiels sans filtre Dom/Ext) avec adversaire, tag (D) ou (E), scores MT1/MT2/FT et URLs sources.
3. **Extraction des 10 matchs consécutifs Équipe 2** : idem, avec adversaire, tag (D) ou (E), scores MT1/MT2/FT et URLs sources.
4. **Calculs des bilans de forme & IDF /15** : Bilan 10m, 5m, score IDF sur les 5 derniers (V=3, N=1, D=0).
5. **Calcul de croisement attaque / défense et espérances $\lambda$** :
   - $\lambda_1 = (\text{BM}_1 + \text{BE}_2) / 2$, $\lambda_2 = (\text{BM}_2 + \text{BE}_1) / 2$, $\lambda_{\text{FT}}$, $\lambda_{\text{MT1}}$, $\lambda_{\text{MT2}}$.
6. **Modélisation des probabilités (Poisson bivarié)** : calculer les distributions pour Over/Under, BTTS, Handicap asiatique, 1X2 et Double Chance.
7. **Confrontation au marché & calcul d'EV** : relever les cotes réelles des bookmakers, calculer $P_{\text{implicite}} = 100 / \text{Cote}$ et $\text{EV} = (P_{\text{estimée}} \times \text{Cote}) - 100$. Rejeter toute sélection avec $\text{EV} \le 0\%$.
8. **Classement décroissant** : ordonner les sélections validées de la probabilité estimée la plus haute vers la plus faible.


### 🚫 EXCLUSION STRICTE : Firecrawl
*   **Ne jamais réinstaller ni réintégrer Firecrawl.**
*   Toute forme d'extraction/scraping web doit s'appuyer uniquement sur l'outil officiel de **Google Search Grounding** de l'API Gemini. Les anciens points de terminaison d'API Firecrawl (`/api/firecrawl/*`) ont été totalement retirés et ne doivent pas être recréés.

### 🎨 Thème Visuel & Expérience Utilisateur (Anti-Slop)
*   **Thème Sombre Futuriste Sportif** : Utiliser un canevas noir/sombre profond, combiné à des touches d'accentuation élégantes (orange sport, blanc haute visibilité).
*   **Typographie** : Clarté absolue des données chiffrées. Espacement généreux et hiérarchie logique.
*   **Zéro "AI Slop"** : Pas d'animations inutiles, pas de dégradés agressifs violet-bleu, pas de bordures de cartes inconsistantes. Conservez un look de tableau de bord d'analyse pro très épuré.

### ⚙️ Architecture Technique & API
*   **Client** : Single-Page Application (SPA) React 18 + Vite + Tailwind CSS.
*   **Serveur** : Express.js (`server.ts`) s'exécutant sur le port 3000, servant d'API proxy sécurisée pour l'IA et les traitements lourds.
*   **Modèles d'IA** : Utiliser le SDK `@google/genai` côté serveur uniquement. Ne jamais exposer de clé API Gemini ou de secrets au client.
*   **Dixon-Coles** : Le calcul de probabilités Dixon-Coles s'exécute localement avec précision mathématique à partir des données structurées collectées via Google Search.

### 📐 Résolution des Conflits Mathématiques (Délégation Totale de Calcul)
Pour éliminer les hallucinations, approximations d'arrondis ou refus de l'IA lors des phases de calcul :
1.  **Strict Séparation des Rôles** :
    *   **L'IA (Gemini)** : Est cantonnée à un rôle d'**extraction structurée** (Grounding) et d'**évaluation qualitative** (Absences, motivation, climat, Impact Player Index via `impactHome` / `impactAway`). Elle n'effectue AUCUN calcul mathématique de moyenne, de variance, de Poisson ou de Binomiale Négative elle-même.
    *   **Le Code local (TypeScript/math.js dans `src/utils/calculations.ts`)** : Exécute l'intégralité du modèle d'analyse prédictive (Dixon-Coles & NB2) avec une précision de calcul absolue.
2.  **Cohérence du Rapport Textuel** :
    Le rapport final rédigé par l'IA se base sur le JSON final *déjà recalculé* par le moteur TypeScript. Cela élimine toute divergence de données entre les statistiques graphiques de l'application et les explications textuelles générées.

