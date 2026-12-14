# Compétence 6 : Calculs Mathématiques Dixon-Coles & Filtres Expertises

Cette compétence détaille le cœur algorithmique de **SmartPick**, alliant la puissance de la modélisation mathématique prédictive à la rigueur de l'expertise qualitative du football et du basket-ball de haut niveau.

---

## 1. Le Moteur Quantitatif : Loi de Poisson & Dixon-Coles

Le calcul statistique des probabilités de scores de SmartPick repose sur le modèle de **Dixon-Coles**, une adaptation de la distribution de Poisson qui modélise le nombre de buts (ou paniers) marqués par chaque équipe comme des variables indépendantes, tout en appliquant une correction pour les faibles scores (0-0, 1-0, 0-1, 1-1) où une corrélation naturelle existe.

### Les Paramètres de Base ($\lambda$ et $\mu$)
Pour chaque match, le système calcule l'intensité offensive ($\alpha$) et défensive ($\beta$) de chaque équipe :
*   **$\lambda$ (Attente de buts de l'équipe à domicile)** : Produit de la force d'attaque à domicile de l'équipe A par la force de défense à l'extérieur de l'équipe B, multiplié par le facteur avantage terrain.
*   **$\mu$ (Attente de buts de l'équipe à l'extérieur)** : Produit de la force d'attaque à l'extérieur de l'équipe B par la force de défense à domicile de l'équipe A.

### Gestion de l'Overdispersion (Loi Binomiale Négative)
Dans certains championnats ou cas atypiques, la variance des buts marqués est nettement supérieure à la moyenne ($\sigma^2 > \lambda$). Pour corriger ce biais (overdispersion), le moteur applique la **Loi Binomiale Négative** à la place de la Loi de Poisson simple, ajustant les paramètres de dispersion $r$ et de probabilité $p$ pour éviter de sous-estimer les probabilités de scores élevés.

### Pondération Chronologique Dégressive
Le calcul n'accorde pas la même importance à tous les matchs de l'historique récent. Le système applique le concept de **[CONCEPT:POIDS_CHRONOLOGIQUE]** :
*   Les **3 matchs les plus récents** de la saison reçoivent un coefficient multiplicateur de **2.0**.
*   Les **7 matchs précédents** conservent un coefficient standard de **1.0**.
Cela permet de capturer instantanément les pics de forme ou les baisses de régime récents des équipes.

---

## 2. Le Matrice de Probabilité des Scores Exacts (10x10)

À partir des paramètres $\lambda$ et $\mu$ ajustés, le moteur calcule une matrice croisée $P(X=x, Y=y)$ représentant la probabilité exacte de chaque score de `0-0` à `9-9` :

$$P(X=x, Y=y) = \tau(x, y) \cdot \frac{\lambda^x e^{-\lambda}}{x!} \cdot \frac{\mu^y e^{-\mu}}{y!}$$

Où $\tau(x, y)$ est la fonction de correction de Dixon-Coles qui ajuste l'interdépendance des buts pour les scores basés sur de faibles occurrences.
Cette matrice permet d'en déduire directement :
*   Probabilité de victoire à domicile ($1$) : Somme des cases de la matrice où $x > y$.
*   Probabilité de match nul ($N$) : Somme des cases diagonales où $x = y$.
*   Probabilité de victoire à l'extérieur ($2$) : Somme des cases de la matrice où $x < y$.

---

## 3. Le Moteur Qualitatif : Les Filtres d'Intelligence Terrain

Aucun modèle purement mathématique ne peut anticiper un joueur clé blessé à l'échauffement ou une crise interne dans le vestiaire. SmartPick applique donc des filtres d'ajustement qualitatif :

### 1. [CONCEPT:SIGNAL_ALERTE] & Impact Player Index (IPI)
*   **Alerte Outliers** : Écarter ou pondérer les matchs récents qui ont été faussés par des faits de jeu exceptionnels (ex : carton rouge dès la 5ème minute, penalty litigieux répété, terrain inondé).
*   **Effectif & Absences** : Calculer l'indice d'impact des absents majeurs sur l'intensité offensive/défensive globale de l'équipe (ex : absence du meilleur buteur réduit le $\lambda$ de 15%).

### 2. Le Filtre "Trap Game" (Match Piège)
Vérifier si l'une des équipes joue un match crucial de Ligue des Champions ou une finale de coupe nationale juste après ou juste avant le match analysé. Dans ce cas, l'entraîneur applique souvent une rotation massive de l'effectif, invalidant les statistiques historiques.

### 3. Tactique (Pace & Style)
Analyse de la compatibilité des styles de jeu. Par exemple, une équipe ultra-dominante en possession peut éprouver de grandes difficultés face à un bloc bas très compact procédant par contre-attaques rapides, même si les mathématiques brutes la donnent largement favorite.

### 4. Météo & Climat Social
*   **Météo/Terrain** : Une pluie torrentielle ou un terrain gelé nivelle les valeurs techniques vers le bas, favorisant les scores faibles (Under) et augmentant la probabilité de match nul.
*   **Climat Social** : Détecter les conflits internes, retards de paiement de salaires, ou limogeages imminents d'entraîneurs qui sapent la motivation collective d'un groupe.

---

## 4. Stratégie de Mise & Gestion de Bankroll

L'arbitrage final entre le quantitatif (maths) et le qualitatif (terrain) détermine la force et la sécurité du pronostic suggéré :

| Alignement Quantitatif / Qualitatif | Stratégie recommandée | Indice de confiance | Mise suggérée |
| :--- | :--- | :--- | :--- |
| **Plein Accord** (Les deux moteurs valident le prono) | **Mise Forte / Value Bet** | $80\% - 95\%$ | **5 unités** (Max Kelly) |
| **Accord Modéré** (Légère divergence ou incertitude mineure) | **Mise Standard / Sécurisé** | $60\% - 79\%$ | **2 à 3 unités** |
| **Contradiction Majeure** (Les maths donnent l'équipe A gagnante mais l'IPI/Trap Game indique une défaite probable) | **No Bet ou Double Chance** | $< 50\%$ | **1 unité ou S'abstenir** |

Chaque coupon de pari est ainsi généré de manière rationnelle et transparente, en affichant l'Indice de Fiabilité Réelle (IFR) calculé de façon à maximiser le retour sur investissement (ROI) de la bankroll sur le long terme.
