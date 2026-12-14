import { AnalysisResult, SPORT_LABELS } from '../types';

/**
 * Génère le script Python d'interrogation Gemini (gemini-4-hydrogen) + Google Search Grounding
 * exclusivement sur le protocole Totaux (Over/Under Communs et Individuels).
 */
export function generateGeminiGroundingScript(result: AnalysisResult): string {
  const match = result.match;
  const home = match.homeTeam || 'Équipe Domicile';
  const away = match.awayTeam || 'Équipe Extérieur';
  const sport = result.sport || 'football';
  const sportMeta = SPORT_LABELS[sport] || SPORT_LABELS.football;
  const today = new Date().toISOString().split('T')[0];

  return `# ==============================================================================
# SMARTPICK — GOOGLE GEMINI SEARCH GROUNDING LAB (PROTOCOLE EXCLUSIF TOTAUX)
# Match : ${home} vs ${away} (${sportMeta.label.toUpperCase()})
# ==============================================================================

# Step 1: Installer le SDK officiel Google GenAI dans Colab
# !pip install -q google-genai pydantic

import os
from google import genai
from google.genai import types

api_key = os.environ.get('GEMINI_API_KEY')
if not api_key:
    try:
        from google.colab import userdata
        api_key = userdata.get('GEMINI_API_KEY')
    except Exception:
        api_key = None

if not api_key:
    print("⚠️ ATTENTION : GEMINI_API_KEY introuvable. Ajoutez-la aux secrets Colab.")
    api_key = "VOTRE_CLE_API_GEMINI_ICI"

client = genai.Client(api_key=api_key)
MODEL_ID = "gemini-4-hydrogen"

SYSTEM_INSTRUCTION_COLLECTOR = """Tu es un analyste quantitatif sportif strict dédié EXCLUSIVEMENT aux marchés de TOTAL (Over/Under Communs et Over/Under Individuels, en Temps Réglementaire et par période).
INTERDICTION STRICTE : aucun marché 1X2, Vainqueur, Double Chance, DNB, Handicap, BTTS, Score Exact ou Combiné.
RÈGLE D'OR : Aucun texte qualitatif non chiffré. Indique strictement N/A ou NC si introuvable.
Collecte les URLs sources vérifiables pour chaque match."""

COLLECTION_QUERY = """Exécute une recherche web vérifiée pour :
Match : ${home} (Domicile) vs ${away} (Extérieur)
Sport : ${sportMeta.label} | Date : ${today}

Collecte uniquement pour les marchés OVER / UNDER (${sportMeta.periodLabels.join(', ')}) :
1. Les 10 derniers matchs officiels consécutifs de ${home} et de ${away} avec scores par période (${sportMeta.periodLabels.join(' | ')}) et URLs.
2. Les 6 derniers matchs à domicile de ${home} et 6 derniers à l'extérieur de ${away} (ou même surface au Tennis).
3. Les 5-6 derniers H2H officiels (< 36 mois) avec scores par période.
4. Les paires de cotes Over / Under (Pinnacle/sharp en priorité) sur TR et périodes (lignes .5 et .0).
5. Les données chiffrées contextuelles : xG/xGA, % G+A des absents, statut gardien, heures de repos exactes, matchs 14j/30j, distance (km).
"""

print("=" * 80)
print(f"🔎 SEARCH GROUNDING TOTAUX POUR : {home} vs {away} ({sportMeta.label})")
print("=" * 80)

try:
    response_grounding = client.models.generate_content(
        model=MODEL_ID,
        contents=COLLECTION_QUERY,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION_COLLECTOR,
            tools=[types.Tool(google_search=types.GoogleSearch())]
        )
    )
    raw_data_text = response_grounding.text or ""
    print(raw_data_text[:2500] + ("\n... [Tronqué]" if len(raw_data_text) > 2500 else ""))
except Exception as e:
    print(f"⚠️ Erreur Grounding : {e}")
`;
}

/**
 * Génère un script Python auto-exécutable contenant la modélisation Totaux
 * (Base 10m + Base 6m Lieu, FCD/Convolution ou Loi Normale + Monte-Carlo + No-Vig Edge).
 */
export function generatePythonScript(result: AnalysisResult): string {
  const match = result.match;
  const home = match.homeTeam || 'Équipe Domicile';
  const away = match.awayTeam || 'Équipe Extérieur';
  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;
  const quant = result.quantitativeData;
  const base10 = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6 = result.base6VenueStats?.TR || result.base6VenueStats?.S12;

  const homeLambda10 = base10?.lambdaHome ?? quant?.homeLambdaFinal ?? 1.5;
  const awayLambda10 = base10?.lambdaAway ?? quant?.awayLambdaFinal ?? 1.2;
  const homeLambda6 = base6?.lambdaHome ?? homeLambda10;
  const awayLambda6 = base6?.lambdaAway ?? awayLambda10;

  const firstOdds = result.totalsOdds?.[0];
  const line = firstOdds?.line ?? (result.sport === 'basketball' ? 215.5 : result.sport === 'handball' ? 56.5 : 2.5);
  const overOdd = firstOdds?.overOdd ?? 1.90;
  const underOdd = firstOdds?.underOdd ?? 1.90;

  return `# ==============================================================================
# SMARTPICK — QUANT LAB TOTAUX (OVER / UNDER UNIQUEMENT)
# Match : ${home} vs ${away} (${sportMeta.label})
# Méthode : ${sportMeta.modelMethod} · Bi-Bases 10m & 6m Lieu + No-Vig Edge
# ==============================================================================

import numpy as np
import scipy.stats as stats
import matplotlib.pyplot as plt

HOME_TEAM = "${home.replace(/"/g, '\\"')}"
AWAY_TEAM = "${away.replace(/"/g, '\\"')}"
IS_DISCRETE = ${sportMeta.modelMethod === 'FCD_CONV_NEGBIN' ? 'True' : 'False'}

# Moyennes croisées 0.5 / 0.5 (Base 10m consécutifs & Base 6m Lieu/Surface)
LAMBDA_HOME_10M = ${homeLambda10.toFixed(4)}
LAMBDA_AWAY_10M = ${awayLambda10.toFixed(4)}
LAMBDA_HOME_6M = ${homeLambda6.toFixed(4)}
LAMBDA_AWAY_6M = ${awayLambda6.toFixed(4)}

LINE = ${line}
OVER_ODD = ${overOdd.toFixed(2)}
UNDER_ODD = ${underOdd.toFixed(2)}

# Devigging proportionnel (No-Vig) sur paire Over / Under du même bookmaker
raw_over = 1.0 / OVER_ODD
raw_under = 1.0 / UNDER_ODD
overround = raw_over + raw_under
p_novig_over = raw_over / overround
p_novig_under = raw_under / overround

def calc_over_prob(l_h, l_a, line_val):
    if IS_DISCRETE:
        # Loi Poisson / Convolution totale sans correction 1X2
        lam_tot = l_h + l_a
        k_floor = int(np.floor(line_val))
        return float(1.0 - stats.poisson.cdf(k_floor, lam_tot))
    else:
        lam_tot = l_h + l_a
        std_tot = max(1.0, np.sqrt(lam_tot) * 0.85)
        return float(1.0 - stats.norm.cdf(line_val, loc=lam_tot, scale=std_tot))

p10_over = calc_over_prob(LAMBDA_HOME_10M, LAMBDA_AWAY_10M, LINE)
p6_over = calc_over_prob(LAMBDA_HOME_6M, LAMBDA_AWAY_6M, LINE)
edge_over = ((min(p10_over, p6_over) - p_novig_over) / p_novig_over) * 100.0
edge_under = (((1.0 - max(p10_over, p6_over)) - p_novig_under) / p_novig_under) * 100.0

print("=" * 72)
print(f"📊 ANALYSE TOTAUX : {HOME_TEAM} vs {AWAY_TEAM} | Ligne {LINE}")
print("=" * 72)
print(f"• λ Total Base 10m : {LAMBDA_HOME_10M + LAMBDA_AWAY_10M:.2f} | Base 6m Lieu : {LAMBDA_HOME_6M + LAMBDA_AWAY_6M:.2f}")
print(f"• Over {LINE}  -> P_10m={p10_over*100:.1f}% | P_6m={p6_over*100:.1f}% | No-Vig={p_novig_over*100:.1f}% | Edge={edge_over:+.2f}%")
print(f"• Under {LINE} -> P_10m={(1-p10_over)*100:.1f}% | P_6m={(1-p6_over)*100:.1f}% | No-Vig={p_novig_under*100:.1f}% | Edge={edge_under:+.2f}%")

# Simulation Monte Carlo Totaux (50 000 tirages)
N_SIMS = 50000
lam_tot_mean = (LAMBDA_HOME_10M + LAMBDA_AWAY_10M + LAMBDA_HOME_6M + LAMBDA_AWAY_6M) / 2.0
if IS_DISCRETE:
    sim_totals = np.random.poisson(lam_tot_mean, N_SIMS)
else:
    sim_totals = np.random.normal(lam_tot_mean, max(1.0, np.sqrt(lam_tot_mean) * 0.85), N_SIMS)

p10, med, p90 = np.percentile(sim_totals, [10, 50, 90])
print(f"🎲 Monte-Carlo (50k) : Médiane={med:.1f} | P10={p10:.1f} | P90={p90:.1f}")

plt.style.use('dark_background')
fig, ax = plt.subplots(figsize=(10, 4.5))
ax.hist(sim_totals, bins=30, color='#f97316', alpha=0.8, edgecolor='#111')
ax.axvline(LINE, color='#22d3ee', linestyle='--', linewidth=2, label=f'Ligne {LINE}')
ax.set_title(f'Distribution Totaux ({HOME_TEAM} vs {AWAY_TEAM})', color='white', fontweight='bold')
ax.set_xlabel('${sportMeta.unitLabel} Totaux')
ax.set_ylabel('Fréquence')
ax.legend()
plt.tight_layout()
plt.show()
`;
}

/**
 * Génère un fichier .ipynb (Jupyter Notebook) valide pour Google Colab (Protocole Totaux)
 */
export function generateColabNotebookJson(result: AnalysisResult): string {
  const match = result.match;
  const home = match.homeTeam || 'Équipe Domicile';
  const away = match.awayTeam || 'Équipe Extérieur';
  const groundingScript = generateGeminiGroundingScript(result);
  const mathScript = generatePythonScript(result);

  const notebook = {
    cells: [
      {
        cell_type: "markdown",
        metadata: {},
        source: [
          `# 📊 SmartPick — Notebook Protocole Exclusif Totaux\n`,
          `## Match : ${home} vs ${away}\n`,
          `1. **Partie 1 : Google Search Grounding (gemini-4-hydrogen)**\n`,
          `2. **Partie 2 : Modélisation Bi-Bases (10m / 6m Lieu) & No-Vig Edge**`
        ]
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          `!pip install -q google-genai numpy scipy matplotlib\n`,
          `print("✅ Dépendances installées !")`
        ]
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: groundingScript.split('\n').map(line => line + '\n')
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: mathScript.split('\n').map(line => line + '\n')
      }
    ],
    metadata: {
      colab: {
        provenance: [],
        authorship_tag: "SMARTPICK_TOTALS_LAB"
      },
      language_info: {
        name: "python"
      }
    },
    nbformat: 4,
    nbformat_minor: 0
  };

  return JSON.stringify(notebook, null, 2);
}

/**
 * Déclenche le téléchargement du fichier .ipynb dans le navigateur
 */
export function downloadColabNotebook(result: AnalysisResult, filename?: string): void {
  const jsonContent = generateColabNotebookJson(result);
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const cleanName = `${result.match.homeTeam}_vs_${result.match.awayTeam}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.download = filename || `SmartPick_Totaux_${cleanName}.ipynb`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Copie le code Python spécifié dans le presse-papier
 */
export async function copyPythonScriptToClipboard(scriptText: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(scriptText);
    return true;
  } catch (err) {
    console.error("Erreur lors de la copie du code Python:", err);
    return false;
  }
}
