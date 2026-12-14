import { Sport } from '../types';

export const POPULAR_TEAMS: Record<Sport, string[]> = {
  football: [
    "Paris Saint-Germain",
    "Olympique de Marseille",
    "AS Monaco",
    "RC Lens",
    "Real Madrid",
    "FC Barcelone",
    "Atlético de Madrid",
    "Manchester City",
    "Arsenal",
    "Liverpool",
    "Chelsea",
    "Bayern Munich",
    "Borussia Dortmund",
    "Bayer Leverkusen",
    "Inter Milan",
    "AC Milan",
    "Juventus",
    "Napoli"
  ],
  hockey: [
    "Edmonton Oilers",
    "Florida Panthers",
    "New York Rangers",
    "Carolina Hurricanes",
    "Colorado Avalanche",
    "Dallas Stars",
    "Toronto Maple Leafs",
    "Boston Bruins",
    "Vegas Golden Knights",
    "Tampa Bay Lightning",
    "Winnipeg Jets",
    "Vancouver Canucks"
  ],
  basketball: [
    "Boston Celtics",
    "Oklahoma City Thunder",
    "Denver Nuggets",
    "Cleveland Cavaliers",
    "Los Angeles Lakers",
    "Golden State Warriors",
    "New York Knicks",
    "Milwaukee Bucks",
    "Real Madrid Baloncesto",
    "Olympiacos",
    "Panathinaikos",
    "AS Monaco Basket",
    "Fenerbahçe Beko"
  ],
  handball: [
    "Paris Saint-Germain Handball",
    "HBC Nantes",
    "Montpellier Handball",
    "FC Barcelone Handball",
    "THW Kiel",
    "SC Magdeburg",
    "Füchse Berlin",
    "Aalborg Håndbold",
    "Veszprém HC",
    "Industria Kielce"
  ],
  rugby: [
    "Stade Toulousain",
    "Union Bordeaux-Bègles",
    "Stade Rochelais",
    "RC Toulon",
    "Leinster Rugby",
    "Northampton Saints",
    "Harlequins",
    "Saracens",
    "Crusaders",
    "Blues"
  ],
  tennis: [
    "Jannik Sinner",
    "Carlos Alcaraz",
    "Alexander Zverev",
    "Novak Djokovic",
    "Taylor Fritz",
    "Daniil Medvedev",
    "Aryna Sabalenka",
    "Iga Swiatek",
    "Coco Gauff",
    "Elena Rybakina"
  ]
};

export function getSuggestedTeams(sport: Sport, history: any[], query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const historyTeams = new Set<string>();
  if (Array.isArray(history)) {
    history.forEach((item) => {
      if (item.sport === sport || !item.sport) {
        if (item.match?.homeTeam) historyTeams.add(item.match.homeTeam);
        if (item.match?.awayTeam) historyTeams.add(item.match.awayTeam);
      }
    });
  }

  const allTeams = Array.from(new Set([...historyTeams, ...(POPULAR_TEAMS[sport] || [])]));

  return allTeams
    .filter((team) => team.toLowerCase().includes(trimmed))
    .slice(0, 8);
}
