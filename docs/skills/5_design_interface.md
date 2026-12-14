# Compétence 5 : Design d'Interface & Principes "Anti-Slop"

Cette compétence définit les règles esthétiques, ergonomiques et techniques permettant de concevoir l'interface utilisateur de **SmartPick** à un niveau de qualité professionnelle, en évitant les clichés visuels génériques des applications générées par IA.

---

## 1. Identité Visuelle : Thème Sombre Futuriste Sportif

SmartPick adopte un positionnement premium, sérieux et analytique inspiré des terminaux de trading financiers et des outils d'analyse sportive de niveau professionnel (comme Opta ou Wyscout).

*   **Palette de Couleurs** :
    *   **Fond Principal (Canvas)** : Noir de carbone profond (`#0B0C10` ou `#000000` pur avec une infime saturation chaude ou froide de moins de 5%). Éviter les gris clairs ou les fonds bleutés génériques.
    *   **Containers / Cartes** : Gris sombre anthracite (`#151821` ou `#121214`). La différence de luminosité entre le fond et un conteneur doit être $\le 12\%$.
    *   **Couleur d'Accentuation** : Orange Sportif vif (`#F97316` ou `text-orange-500`) pour attirer l'œil sur les valeurs clés, les verdict ou les boutons d'appel à l'action.
    *   **Typographie** : Blanc pur pour les titres (`#FFFFFF`) et blanc opacité 60% à 80% pour les sous-titres et légendes (`text-white/60`, `text-white/80`).

*   **Typographie & Alignement Chiffré** :
    *   Les chiffres (probabilités, cotes, scores, pourcentages) doivent être affichés avec une clarté mathématique absolue.
    *   Utiliser une police monospace ou à espacement fixe (ex: *JetBrains Mono*, *SF Mono* ou *Inter* en mode tabular-nums) pour aligner parfaitement les tableaux de statistiques.

---

## 2. Les Règles strictes "Anti-Slop" (Banned Patterns)

Pour éviter que l'application ne ressemble à un modèle IA bon marché, les motifs suivants sont **strictement interdits** :

1.  **Pas de dégradés agressifs** : Bannir les gradients violet-vers-bleu, rose-vers-orange ou cyan-sur-fond-sombre. Préférer des aplats de couleurs sombres et des bordures fines d'une opacité subtile (`border-white/10`).
2.  **Pas de cartes imbriquées (Nested Cards)** : Ne jamais placer une carte avec bordures et ombres à l'intérieur d'une autre carte de même style. Utiliser l'espace négatif ou de fins séparateurs de 1px pour organiser le contenu.
3.  **Pas d'ombres portées diffuses en mode sombre** : Les ombres n'ont aucun sens physique sur un fond noir. Préférer une fine bordure contrastée de 1px (`border-white/5` ou `border-white/10`).
4.  **Pas d'angles arrondis extrêmes sur les grandes boîtes** : Plafonner les angles des cartes à `12px` ou `16px` max (`rounded-xl` ou `rounded-2xl`). Réserver le style pilule (`rounded-full`) uniquement aux badges, tags et petits boutons.
5.  **Théorie des angles imbriqués** : Si un conteneur arrondi en contient un autre, le rayon de l'angle intérieur doit respecter l'équation :
    $$\text{Rayon Intérieur} = \text{Rayon Extérieur} - \text{Padding}$$
    *(Exemple : si le conteneur externe a `rounded-[16px]` et un padding de `12px`, le conteneur interne doit avoir un arrondi de `4px` (`rounded-[4px]`).)*

---

## 3. Ergonomie Mobile & Précision Bureau

SmartPick est consultée par des parieurs en déplacement (sur mobile) ou en phase d'analyse profonde (sur écran de bureau). Le design doit être fluide :

*   **Cibles Tactiles Mobiles** : Tout élément cliquable (boutons de navigation, filtres, coupons) doit mesurer au minimum **44px de hauteur/largeur** pour être facilement activable au doigt.
*   **Densité de Bureau** : Sur grand écran, exploiter la largeur pour structurer les données en grille de type "Bento" (plusieurs blocs d'informations côte à côte) plutôt que d'étirer le texte indéfiniment. Fixer une largeur maximale de conteneur (`max-w-7xl mx-auto`).
*   **Efficacité Immédiate** : Pas de bannières héroïques inutiles de type "Bienvenue sur l'application de pronostics numéro 1 !". L'application doit afficher **immédiatement** l'outil de calcul et de saisie dès le chargement de la page pour un usage rapide et professionnel.
