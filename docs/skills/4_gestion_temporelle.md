# Compétence 4 : Gestion Temporelle & Élimination du "Spoofing" Historique

Cette compétence régit l'ancrage temporel de l'application **SmartPick** afin d'éviter la pollution par des données obsolètes ou anachroniques et de garantir des prédictions axées uniquement sur la saison active.

---

## 1. Ancrage Dynamique de la Saison Courante

Dans les sports professionnels (Football, Basket-ball), les statistiques d'une saison à l'autre ne sont pas comparables en raison des transferts de joueurs, des changements d'entraîneurs, des relégations et des promotions. 

Par conséquent, SmartPick applique un filtrage temporel extrêmement strict :
*   **Saison Active Considérée** : Saison en cours **2025/2026** (ancrée à la date actuelle de 2026).
*   **Exclusion Systématique** : Tout match ou statistique datant de 2024 ou de la saison précédente (2024/2025) doit être rejeté, sauf dans le cas d'une confrontation directe historique spécifique (H2H - Head to Head).
*   **Détection du "Spoofing" Historique** : L'IA doit systématiquement filtrer les pages de résultats pour s'assurer que les scores collectés appartiennent bien aux journées de la saison 2025/2026 et non à des confrontations amicales d'intersaison ou à des saisons antérieures.

---

## 2. Formatage & Cohérence des Dates

Toutes les dates affichées dans l'application ou envoyées aux modèles doivent être standardisées pour éviter les décalages de fuseau horaire ou les confusions de format de date (ex: format américain vs européen) :

1.  **Format Interne & Base de données** : `AAAA-MM-JJ` (Format ISO standard).
2.  **Format d'Affichage Utilisateur** : Localisé en français (`DD MMMM YYYY` ou `DD/MM/YYYY`).
    *   *Exemple* : `31 juillet 2026` ou `31/07/2026`.
3.  **Calcul Chronologique** : Les tableaux de matchs récents doivent impérativement être triés par **ordre chronologique inverse** (du match le plus récent au plus ancien).

---

## 3. Protocoles pour les Matchs Futurs vs Matchs Passés

Le moteur de recherche web doit adapter son comportement selon le statut temporel de la rencontre :

### Évitement du Piège des Scores Futurs
Lors de l'analyse d'un match prévu aujourd'hui ou dans les jours à venir :
*   Le système doit s'assurer que les résultats récupérés pour les 10 matchs récents sont exclusivement des matchs **terminés**.
*   Si le match cible lui-même s'est déjà joué au moment de la recherche (match passé), le système doit détecter qu'un score final est disponible et l'afficher au lieu de tenter de le prédire.

### Alignement des Fuseaux Horaires pour les Cotes
Les cotes d'un match fluctuent jusqu'à la dernière minute avant le coup d'envoi. 
*   Le système doit toujours indexer les cotes en temps réel à l'aide de l'heure précise de la requête, afin de refléter la valeur ("Value") réelle du pari par rapport aux probabilités calculées.
*   L'heure actuelle du serveur sert de pivot pour déterminer si un match est en cours ("Live"), terminé, ou futur.
