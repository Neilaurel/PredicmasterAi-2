/**
 * Export & Sharing Utilities for SmartPick
 * Provides CSV, JSON, Markdown, and formatted clipboard exports.
 */

export function exportToCSV(data: any[], filename = 'smartpick_export.csv') {
  if (!data || data.length === 0) return;
  const headers = Object.keys(data[0]);
  const csvRows = [
    headers.join(','),
    ...data.map(row => headers.map(fieldName => JSON.stringify(row[fieldName] || '')).join(','))
  ];
  const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportAnalysisToJSON(result: any, filename?: string) {
  if (!result) return;
  const name = filename || `smartpick_${result.match?.homeTeam || "home"}_vs_${result.match?.awayTeam || "away"}_${new Date().toISOString().split('T')[0]}.json`;
  const jsonStr = JSON.stringify(result, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateAnalysisMarkdown(result: any): string {
  if (!result) return "";
  const match = result.match || {};
  const homeLambda = result.quantitativeData?.homeLambdaFinal?.toFixed(2) || "N/A";
  const awayLambda = result.quantitativeData?.awayLambdaFinal?.toFixed(2) || "N/A";
  const base10TR = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6TR = result.base6VenueStats?.TR || result.base6VenueStats?.S12;
  const lambdaTotal10 = base10TR ? base10TR.lambdaTotal.toFixed(2) : (
    Number.isFinite(Number(homeLambda)) && Number.isFinite(Number(awayLambda))
      ? (Number(homeLambda) + Number(awayLambda)).toFixed(2)
      : "N/A"
  );
  const lambdaTotal6 = base6TR ? base6TR.lambdaTotal.toFixed(2) : "N/A";

  const topPicks = Array.isArray(result.predictions) && result.predictions.length > 0
    ? result.predictions
        .slice(0, 5)
        .map((p: any, idx: number) =>
          `${idx + 1}. **${p.type}** @ ${Number(p.odd).toFixed(2)} | Prob: ${Number(p.confidence).toFixed(1)}%${p.edgeNoVig !== undefined ? ` | Edge No-Vig: +${Number(p.edgeNoVig).toFixed(1)}%` : ""}${p.tier ? ` (Tier ${p.tier})` : ""}`
        )
        .join("\n")
    : `**NO BET** — ${result.noBetReason || "Aucune sélection Totals ne valide les critères stricts (Double Validation, Bi-Bases, Cote >= 1.25, Edge No-Vig > 0%)."}`;

  const q2Score = result.quantifiedContext
    ? `${result.quantifiedContext.q2Passed}/${result.quantifiedContext.q2Total}`
    : "NC";

  return `# 📊 SMARTPICK — ANALYSE QUANTITATIVE TOTAUX (OVER/UNDER) : ${match.homeTeam} vs ${match.awayTeam}
**Sport :** ${(result.sport || "football").toUpperCase()} | **Date :** ${match.date || new Date().toLocaleDateString("fr-FR")} | **Compétition :** ${match.competition || "N/A"}

---

### 📈 PROJECTION TOTAUX (BI-BASES) :
- **λ Total Base 10m :** ${lambdaTotal10} (${match.homeTeam}: ${homeLambda} · ${match.awayTeam}: ${awayLambda})
- **λ Total Base 6m Lieu/Surface :** ${lambdaTotal6}
- **Score Qualitatif Chiffré (Q²) :** ${q2Score}

### 🎯 SÉLECTIONS OVER / UNDER VALIDÉES (NO 1X2 / NO HANDICAP / NO BTTS) :
${topPicks}

---

### 📝 SYNTHÈSE QUANTITATIVE :
${result.summary || result.formAnalysis || "Aucune note disponible."}

*Généré automatiquement par SmartPick Totals Quantitative Engine.*`;
}

export async function copyFormattedAnalysisToClipboard(result: any): Promise<boolean> {
  const md = generateAnalysisMarkdown(result);
  if (!md) return false;
  try {
    await navigator.clipboard.writeText(md);
    return true;
  } catch (err) {
    console.warn("Could not copy to clipboard:", err);
    return false;
  }
}
