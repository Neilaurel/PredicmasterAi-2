import { AnalysisResult, RecentMatch, SPORT_LABELS } from '../types';
import { formatIsoDate, parseHalfScores } from './matchNormalizer';

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatPercent = (value: number | undefined): string =>
  Number.isFinite(value) ? `${(Number(value) > 1 ? Number(value) : Number(value) * 100).toFixed(1)}%` : '—';

const getForm = (matches: RecentMatch[]) => {
  const counts = { W: 0, D: 0, L: 0 };
  matches.forEach((match) => {
    if (match.result in counts) counts[match.result] += 1;
  });
  const recentFive = matches.slice(0, 5);
  const idf = recentFive.reduce(
    (sum, match) => sum + (match.result === 'W' ? 3 : match.result === 'D' ? 1 : 0),
    0
  );
  return { counts, idf };
};

const formatMatch = (match: RecentMatch, index: number): string => {
  const opponent = (match.opponent || match.opponentTeam || 'Adversaire').replace(/\s*\((D|E|DOM|EXT)\)\s*$/i, '');
  const location = (match.targetIsHome ?? match.isHome) ? 'DOM' : 'EXT';
  const bmFt = match.targetGoalsFT ?? match.goalsScored;
  const beFt = match.opponentGoalsFT ?? match.goalsConceded;
  const parsed = parseHalfScores(match);
  const scoreCell = (a: number | string | undefined, b: number | string | undefined) =>
    a === undefined || b === undefined || a === 'N/A' || b === 'N/A' ? 'N/A' : `${a} / ${b}`;
  const result = match.result === 'W' ? 'V' : match.result === 'D' ? 'N' : 'D';
  const source =
    match.sourceUrl && /^https?:\/\//i.test(match.sourceUrl)
      ? `<a class="source" href="${escapeHtml(match.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="Ouvrir la source vérifiable">↗</a>`
      : '—';

  return `<tr>
    <td class="number">${index + 1}</td>
    <td class="date">${escapeHtml(formatIsoDate(match.date, index, match.timestamp))}</td>
    <td class="opponent">${escapeHtml(opponent)} <span class="loc">${location}</span></td>
    <td class="result ${result === 'V' ? 'win' : result === 'N' ? 'draw' : 'loss'}">${result}</td>
    <td>${scoreCell(parsed.mt1Scored, parsed.mt1Conceded)}</td>
    <td>${scoreCell(parsed.mt2Scored, parsed.mt2Conceded)}</td>
    <td class="ft">${scoreCell(bmFt, beFt)}</td>
    <td>${source}</td>
  </tr>`;
};

/** Creates a compact, single-page landscape Totals-Only match summary and opens the browser print dialog via an invisible iframe. */
export function generateProfessionalPDFReport(result: AnalysisResult): void {
  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;
  const home = result.match.homeTeam || 'Domicile';
  const away = result.match.awayTeam || 'Extérieur';
  const homeMatches = (result.recentMatches?.home || []).slice(0, 10);
  const awayMatches = (result.recentMatches?.away || []).slice(0, 10);
  const homeForm = getForm(homeMatches);
  const awayForm = getForm(awayMatches);
  const metrics = result.quantitativeData;
  const date = result.match.date || new Date(result.timestamp || Date.now()).toISOString().slice(0, 10);

  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6Main = result.base6VenueStats?.TR || result.base6VenueStats?.S12;

  const evalRows = (result.totalsEvaluation || [])
    .filter((row) => row.accepted)
    .sort((a, b) => (b.edgeNoVig ?? 0) - (a.edgeNoVig ?? 0))
    .slice(0, 6);

  const valueRows = evalRows
    .map(
      (item, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(item.period)} · ${escapeHtml(item.selectionLabel)}</td>
      <td>${item.bookmakerOdd ? item.bookmakerOdd.toFixed(2) : item.fairOdd.toFixed(2)}</td>
      <td>${formatPercent(item.prob10m)}</td>
      <td>${formatPercent(item.prob6m)}</td>
      <td>${item.edgeNoVig !== undefined ? `+${item.edgeNoVig.toFixed(1)}%` : '—'}</td>
      <td>Tier ${item.tier}</td>
    </tr>`
    )
    .join('');

  const lambda = base10Main
    ? `10m: λ ${base10Main.lambdaTotal.toFixed(2)} (${base10Main.lambdaHome.toFixed(2)} + ${base10Main.lambdaAway.toFixed(2)}) · 6m Lieu: λ ${
        base6Main ? base6Main.lambdaTotal.toFixed(2) : '—'
      }`
    : metrics
    ? `λ TR ${metrics.homeLambdaFinal.toFixed(2)} + ${metrics.awayLambdaFinal.toFixed(2)} = ${(
        metrics.homeLambdaFinal + metrics.awayLambdaFinal
      ).toFixed(2)}`
    : 'λ non disponible';

  const q2 = result.quantifiedContext;
  const q2Label = q2 ? `${q2.q2Passed}/${q2.q2Total} vérifiés` : 'NC';
  const mc = result.monteCarloTotals;
  const mcLabel = mc
    ? `Médiane ${mc.medianTotal.toFixed(1)} · P10-P90 [${mc.p10.toFixed(1)} – ${mc.p90.toFixed(1)}]`
    : 'Simulation en attente';

  const audit = result.complianceAudit;
  const auditLabel = audit
    ? `Audit ${audit.score}% · ${audit.isCompliant ? 'conforme' : 'à vérifier'}`
    : 'Audit non disponible';

  const p1Label = sportMeta.periodLabels[0] || '1MT';
  const p2Label = sportMeta.periodLabels[1] || '2MT';
  const ftLabel = sportMeta.periodLabels[sportMeta.periodLabels.length - 1] || 'TR';

  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>PredicmasterA Totaux — ${escapeHtml(home)} vs ${escapeHtml(away)}</title>
<style>
  @page { size: A4 landscape; margin: 6mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; color: #172033; font: 8pt/1.25 Arial, Helvetica, sans-serif; }
  .sheet { width: 100%; height: 196mm; overflow: hidden; }
  header { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #f97316; padding:0 0 2mm; margin-bottom:2mm; }
  h1 { font-size:13.5pt; margin:0; } .brand { color:#f97316; } .meta { text-align:right; color:#526078; font-size:7pt; }
  .match { display:flex; justify-content:center; align-items:center; gap:12mm; background:#111827; color:white; padding:2.2mm; border-radius:2mm; margin-bottom:2mm; }
  .team { font-size:12.5pt; font-weight:bold; text-align:center; } .vs { color:#fb923c; font-weight:bold; }
  .summary { display:grid; grid-template-columns:1fr 1fr 1fr 1.4fr; gap:2mm; margin-bottom:2mm; }
  .metric { border:1px solid #d6dce5; border-radius:1.5mm; padding:1.4mm 2mm; }
  .label { color:#667085; text-transform:uppercase; font-size:6.1pt; font-weight:bold; } .value { font-size:8.2pt; font-weight:bold; margin-top:.4mm; font-variant-numeric: tabular-nums; }
  .top { display:grid; grid-template-columns:1.25fr 1fr; gap:3mm; margin-bottom:2mm; }
  h2 { font-size:7.6pt; margin:0 0 1mm; color:#c2410c; text-transform:uppercase; }
  table { width:100%; border-collapse:collapse; font-variant-numeric: tabular-nums; }
  th { background:#f1f5f9; color:#475467; font-size:6pt; text-align:left; padding:.6mm .8mm; }
  td { border-bottom:1px solid #e6e9ef; padding:.5mm .8mm; font-size:6.3pt; white-space:nowrap; }
  .forms { display:grid; grid-template-columns:1fr 1fr; gap:3mm; }
  .form-table td { text-align:center; } .form-table .opponent { text-align:left; overflow:hidden; text-overflow:ellipsis; max-width:42mm; }
  .loc { font-size:5.5pt; color:#64748b; font-weight:bold; }
  .number,.date { color:#667085; } .result { font-weight:bold; text-align:center; } .win { color:#15803d; } .draw { color:#b45309; } .loss { color:#b91c1c; }
  .ft { font-weight:bold; } .source { color:#2563eb; text-decoration:none; font-weight:bold; }
  .empty { color:#667085; font-style:italic; padding:1.5mm; font-size:7pt; }
  footer { margin-top:1.5mm; border-top:1px solid #d6dce5; padding-top:1mm; display:flex; justify-content:space-between; color:#667085; font-size:6pt; }
  @media print { .sheet { break-after:avoid; page-break-after:avoid; } }
</style></head><body><main class="sheet">
<header><h1><span class="brand">Predic</span>masterA · Protocole Exclusif Totaux (${escapeHtml(sportMeta.label)})</h1><div class="meta">${escapeHtml(result.match.competition || 'Compétition')} · ${escapeHtml(date)}<br>${escapeHtml(auditLabel)}</div></header>
<section class="match"><div class="team">${escapeHtml(home)}<div class="label">Domicile (DOM)</div></div><div class="vs">VS</div><div class="team">${escapeHtml(away)}<div class="label">Extérieur (EXT)</div></div></section>
<section class="summary">
  <div class="metric"><div class="label">Forme 10 matchs · V-N-D</div><div class="value">${homeForm.counts.W}-${homeForm.counts.D}-${homeForm.counts.L} / ${awayForm.counts.W}-${awayForm.counts.D}-${awayForm.counts.L}</div></div>
  <div class="metric"><div class="label">IDF (5m /15) · Qualité Q²</div><div class="value">${homeForm.idf} / ${awayForm.idf} · Q² ${escapeHtml(q2Label)}</div></div>
  <div class="metric"><div class="label">Distribution Monte-Carlo Totaux</div><div class="value">${escapeHtml(mcLabel)}</div></div>
  <div class="metric"><div class="label">Projection Bi-Bases (${escapeHtml(sportMeta.unitLabel)})</div><div class="value">${escapeHtml(lambda)}</div></div>
</section>
<section class="top">
  <div><h2>Sélections Over / Under Validées (Bi-Bases · Double Validation · No-Vig)</h2>
    ${
      valueRows
        ? `<table><thead><tr><th>#</th><th>Marché Totaux</th><th>Cote</th><th>P_10m</th><th>P_6m</th><th>Edge</th><th>Tier</th></tr></thead><tbody>${valueRows}</tbody></table>`
        : `<div class="empty">NO BET — ${escapeHtml(result.noBetReason || 'Aucune sélection Over/Under ne valide les critères stricts.')}</div>`
    }
  </div>
  <div><h2>Synthèse Totaux & Contexte Chiffré</h2>
    <div class="metric">Modèles actifs : <strong>${escapeHtml(sportMeta.modelMethod)}</strong> · H2H récents : <strong>${result.h2hRecentCount ?? result.h2hMatches?.length ?? 0}</strong>${result.h2hObsolescenceNote ? ` (${escapeHtml(result.h2hObsolescenceNote)})` : ''}</div>
    <div class="metric" style="margin-top:1mm">${escapeHtml((result.qualitative?.analystVerdict?.mainScenario || result.summary || 'Synthèse en cours.').slice(0, 260))}</div>
  </div>
</section>
<section class="forms">
  <div><h2>${escapeHtml(home)} · Base 10 derniers matchs · ${escapeHtml(p1Label)} / ${escapeHtml(p2Label)} / ${escapeHtml(ftLabel)}</h2>
    ${homeMatches.length ? `<table class="form-table"><thead><tr><th>#</th><th>Date</th><th>Adversaire · Lieu</th><th>Rés.</th><th>${escapeHtml(p1Label)}</th><th>${escapeHtml(p2Label)}</th><th>${escapeHtml(ftLabel)}</th><th>Src</th></tr></thead><tbody>${homeMatches.map(formatMatch).join('')}</tbody></table>` : '<div class="empty">Historique réel indisponible.</div>'}
  </div>
  <div><h2>${escapeHtml(away)} · Base 10 derniers matchs · ${escapeHtml(p1Label)} / ${escapeHtml(p2Label)} / ${escapeHtml(ftLabel)}</h2>
    ${awayMatches.length ? `<table class="form-table"><thead><tr><th>#</th><th>Date</th><th>Adversaire · Lieu</th><th>Rés.</th><th>${escapeHtml(p1Label)}</th><th>${escapeHtml(p2Label)}</th><th>${escapeHtml(ftLabel)}</th><th>Src</th></tr></thead><tbody>${awayMatches.map(formatMatch).join('')}</tbody></table>` : '<div class="empty">Historique réel indisponible.</div>'}
  </div>
</section>
<footer><span>Intégrité des données : scores mi-temps manquants marqués N/A et exclus des moyennes · Totaux Over/Under uniquement.</span><span>PredicmasterA Quant Engine · Zéro donnée simulée.</span></footer>
</main></body></html>`;

  try {
    let iframe = document.getElementById('smartpick-pdf-print-iframe') as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'smartpick-pdf-print-iframe';
      iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      document.body.appendChild(iframe);
    }
    const printDocument = iframe.contentDocument;
    if (!printDocument || !iframe.contentWindow) throw new Error('Fenêtre d’impression indisponible.');
    printDocument.open();
    printDocument.write(html);
    printDocument.close();
    window.setTimeout(() => {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    }, 250);
  } catch (error) {
    console.error('Échec de la préparation du rapport PDF :', error);
    window.print();
  }
}
