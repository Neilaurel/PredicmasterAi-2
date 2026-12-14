import React, { useState } from 'react';
import {
  Swords, TrendingUp, Globe, ExternalLink,
  ChevronDown, Target, Plus,
  ShieldCheck, CheckCircle2, AlertTriangle, XCircle,
  Copy, Download, Printer, FileText, Check
} from 'lucide-react';
import { AnalysisResult, Prediction, MatchInfo } from '../../types';
import { auditCompliance, extractDomain } from '../../utils/complianceValidator';
import { DecisionGraphVisualizer } from './DecisionGraphVisualizer';
import { MultiAgentConsensusCard } from './MultiAgentConsensusCard';
import { generateProfessionalPDFReport } from '../../utils/pdfGenerator';

interface MatchDeepDetailsProps {
  result: AnalysisResult;
  onAddToCoupon?: (pred: Prediction, match: MatchInfo) => void;
  currency?: string;
  calculateIdealStake?: (conf: number, odd?: number) => number;
  section?: 'picks' | 'context' | 'sources' | 'all';
}

export const MatchDeepDetails: React.FC<MatchDeepDetailsProps> = ({
  result,
  onAddToCoupon,
  currency = '€',
  calculateIdealStake,
  section = 'all'
}) => {
  const [showAuditDetails, setShowAuditDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  if (result.isBatch) return null;

  const audit = result.complianceAudit || auditCompliance(result);

  const allSources = (() => {
    const map = new Map<string, { name: string; url: string }>();
    if (Array.isArray(result.sources)) {
      result.sources.forEach((s) => {
        if (s.url && s.url.startsWith('http')) {
          map.set(s.url, { name: s.name || extractDomain(s.url), url: s.url });
        }
      });
    }
    const homeMatches = result.recentMatches?.home || [];
    const awayMatches = result.recentMatches?.away || [];
    [...homeMatches, ...awayMatches].forEach((m) => {
      if (m.sourceUrl && m.sourceUrl.startsWith('http') && !map.has(m.sourceUrl)) {
        map.set(m.sourceUrl, {
          name: `${m.opponent || 'Match'} (${extractDomain(m.sourceUrl)})`,
          url: m.sourceUrl
        });
      }
    });
    return Array.from(map.values());
  })();

  const handleCopyReport = async () => {
    try {
      const textToCopy =
        result.report ||
        `Analyse PredicmasterA Totaux : ${result.match.homeTeam} vs ${result.match.awayTeam}\nDate : ${result.match.date}\nConformité : ${audit.score}%\n\n${audit.summary}`;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      console.warn('Erreur copie presse-papier', e);
    }
  };

  const handleDownloadTxt = () => {
    const content = [
      `================================================================================`,
      `RAPPORT D'EXPERTISE QUANTITATIVE TOTAUX PREDICMASTERA`,
      `Rencontre : ${result.match.homeTeam} vs ${result.match.awayTeam}`,
      `Date : ${result.match.date} | Sport : ${result.sport.toUpperCase()}`,
      `Audit de Conformité : ${audit.score}% (${audit.isCompliant ? 'CONFORME' : 'AVEC AJUSTEMENTS'})`,
      `================================================================================`,
      ``,
      `--- SYNTHÈSE DE CONFORMITÉ ---`,
      audit.summary,
      ``,
      `--- CRITÈRES AUDITÉS ---`,
      ...audit.checks.map((c) => `[${c.status.toUpperCase()}] ${c.label} : ${c.detail}`),
      ``,
      `--- SOURCES OFFICIELLES (${allSources.length}) ---`,
      ...allSources.map((s, i) => `#${i + 1} ${s.name} : ${s.url}`),
      ``,
      `================================================================================`,
      `RAPPORT DÉTAILLÉ TOTAUX :`,
      `================================================================================`,
      result.report || 'Rapport non généré.'
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PredicmasterA_Totaux_${result.match.homeTeam.replace(/\s+/g, '_')}_vs_${result.match.awayTeam.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const showPicks = section === 'all' || section === 'picks';
  const showContext = section === 'all' || section === 'context';
  const showSources = section === 'all' || section === 'sources';

  return (
    <div className="space-y-6">
      {/* SECTION PICKS & SYNTHÈSE */}
      {showPicks && (
        <>
          <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-orange-400" />
                <h3 className="font-bold text-sm text-white">
                  Sélections Over / Under Qualifiées
                </h3>
              </div>
              <span className="text-xs font-mono text-white/55 tabular-nums">
                Cote ≥ 1.25 · Bi-Bases 10m/6m · Edge No-Vig &gt; 0%
              </span>
            </div>

            {result.predictions && result.predictions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {result.predictions.map((pred, idx) => (
                  <div
                    key={idx}
                    className={`bg-[#12151B] border rounded-xl p-5 hover:border-orange-500/40 transition-colors flex flex-col justify-between ${
                      pred.tier === 1 ? 'border-emerald-500/40' : 'border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-center mb-3 pb-2 border-b border-white/10 text-xs font-mono tabular-nums">
                        <div className="flex items-center gap-2 text-white/60">
                          <span>#{idx + 1}</span>
                          {pred.tier ? (
                            <span className="text-emerald-400 font-bold">Tier {pred.tier}</span>
                          ) : null}
                          {pred.biBases && (
                            <span className="text-cyan-300 font-semibold">· Bi-Bases</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {pred.edgeNoVig !== undefined && (
                            <span className="text-emerald-400 font-bold">
                              +{pred.edgeNoVig.toFixed(1)}%
                            </span>
                          )}
                          <span className="text-white/25">·</span>
                          <span className="text-orange-400 font-bold">{pred.confidence}%</span>
                        </div>
                      </div>

                      <h4 className="font-bold text-sm text-white mb-2 leading-snug">{pred.type}</h4>
                      <p className="text-xs text-white/65 mb-4 leading-relaxed">{pred.reasoning}</p>
                    </div>

                    <div className="pt-3 border-t border-white/10 space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-[11px] text-white/55 font-medium">Mise Kelly</p>
                          <p className="text-sm font-bold text-orange-400 font-mono tabular-nums">
                            {calculateIdealStake ? calculateIdealStake(pred.confidence, pred.odd) : 10} {currency}
                            {pred.kellyStakePercent !== undefined ? ` (${pred.kellyStakePercent}%)` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-white/55 font-medium">
                            Cote {pred.bookmaker ? `(${pred.bookmaker})` : ''}
                          </p>
                          <p className="text-xl font-extrabold text-white font-mono tabular-nums">@{pred.odd?.toFixed(2)}</p>
                        </div>
                      </div>

                      {onAddToCoupon && (
                        <button
                          type="button"
                          onClick={() => onAddToCoupon(pred, result.match)}
                          className="w-full bg-white/5 hover:bg-orange-500 hover:text-black py-2.5 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-white/10 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ajouter au Ticket</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-mono">
                {result.noBetReason ||
                  'NO BET : Aucune sélection Over/Under ne respecte simultanément Cote >= 1.25, Bi-Bases 10m/6m et Edge No-Vig > 0%.'}
              </div>
            )}
          </div>

          {result.multiAgentConsensus && (
            <MultiAgentConsensusCard consensus={result.multiAgentConsensus} />
          )}

          <DecisionGraphVisualizer result={result} />
        </>
      )}

      {/* SECTION CONTEXTE H2H & CLASSEMENT */}
      {showContext && (
        <>
          {/* Confrontations Directes (H2H) */}
          <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 text-orange-400" />
                <h3 className="font-bold text-sm text-white">
                  Historique H2H Officiel (&lt; 36 mois)
                </h3>
              </div>
              {result.h2hObsolescenceNote && (
                <span className="text-xs font-mono text-amber-300">
                  {result.h2hObsolescenceNote}
                </span>
              )}
            </div>

            {result.h2hMatches && result.h2hMatches.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-semibold text-white/50">
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 pr-3">Compétition</th>
                      <th className="py-2.5 pr-3">Rencontre</th>
                      <th className="py-2.5 px-3 text-center">Périodes</th>
                      <th className="py-2.5 px-3 text-center">Score TR</th>
                      <th className="py-2.5 pl-3 text-right">Âge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.h2hMatches.map((m, i) => (
                      <tr key={i} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 text-xs text-white/60 font-mono tabular-nums">{m.date}</td>
                        <td className="py-2.5 pr-3 text-xs text-white/70">
                          {m.competition || result.match.competition || 'Compétition'}
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-semibold text-white">
                          {m.home} vs {m.away}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-white/65 text-center font-mono tabular-nums">
                          {m.mt1 ? `MT1 ${m.mt1}` : 'N/A'} {m.mt2 ? `· MT2 ${m.mt2}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-bold text-orange-400 text-center font-mono tabular-nums">{m.score}</td>
                        <td className="py-2.5 pl-3 text-xs text-white/55 text-right font-mono tabular-nums">
                          {m.ageMonths !== undefined ? `${m.ageMonths}m` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-white/55 font-mono">H2H insuffisant / obsolète sur la fenêtre &lt; 36 mois.</p>
            )}
          </div>

          {/* Classement & Rythme Dom/Ext */}
          {result.standings && (
            <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/10">
                <TrendingUp className="w-4 h-4 text-blue-400" />
                <h3 className="font-bold text-sm text-white">
                  Classement & Production Domicile / Extérieur
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-orange-400">{result.match.homeTeam} (Domicile)</p>
                  <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Rang</p>
                      <p className="text-base font-bold text-white">{result.standings.home?.rank || '-'}</p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Pts (PPG)</p>
                      <p className="text-base font-bold text-white">
                        {result.standings.home?.points || '-'}
                        {result.standings.home?.ppg ? ` (${result.standings.home.ppg.toFixed(2)})` : ''}
                      </p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Joués</p>
                      <p className="text-base font-bold text-white">{result.standings.home?.played || '-'}</p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">BM/BE Dom</p>
                      <p className="text-base font-bold text-orange-400">
                        {result.standings.home?.gf_home ?? '-'}/{result.standings.home?.ga_home ?? '-'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-bold text-blue-400">{result.match.awayTeam} (Extérieur)</p>
                  <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Rang</p>
                      <p className="text-base font-bold text-white">{result.standings.away?.rank || '-'}</p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Pts (PPG)</p>
                      <p className="text-base font-bold text-white">
                        {result.standings.away?.points || '-'}
                        {result.standings.away?.ppg ? ` (${result.standings.away.ppg.toFixed(2)})` : ''}
                      </p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">Joués</p>
                      <p className="text-base font-bold text-white">{result.standings.away?.played || '-'}</p>
                    </div>
                    <div className="bg-black/30 border border-white/10 p-2.5 rounded-xl">
                      <p className="text-[11px] font-sans text-white/50">BM/BE Ext</p>
                      <p className="text-base font-bold text-blue-400">
                        {result.standings.away?.gf_away ?? '-'}/{result.standings.away?.ga_away ?? '-'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* SECTION SOURCES, AUDIT & EXPORT */}
      {showSources && (
        <>
          {/* Sources vérifiées (unique occurrence) */}
          <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-blue-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Sources Vérifiées & Certifiées
                  </h3>
                  <p className="text-xs text-white/55">
                    Google Search Grounding & flux officiels
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-blue-400 font-semibold">
                {allSources.length} source(s)
              </span>
            </div>

            {allSources.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allSources.map((src, i) => {
                  const domain = extractDomain(src.url);
                  return (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-black/30 border border-white/10 hover:border-blue-500/40 p-3.5 rounded-xl flex items-center justify-between hover:bg-white/[0.04] transition-colors group"
                    >
                      <div className="overflow-hidden pr-3">
                        <span className="text-[11px] font-mono text-blue-400 block mb-0.5 truncate">
                          {domain}
                        </span>
                        <span className="text-xs font-semibold text-white truncate block group-hover:text-blue-300 transition-colors">
                          {src.name}
                        </span>
                      </div>
                      <ExternalLink className="w-4 h-4 text-white/40 group-hover:text-blue-400 transition-colors shrink-0" />
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-white/55">Aucune source externe enregistrée.</p>
            )}
          </div>

          {/* Audit Déterministe */}
          <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldCheck className={`w-5 h-5 shrink-0 ${audit.isCompliant ? 'text-emerald-400' : 'text-amber-400'}`} />
                <div>
                  <h3 className="font-bold text-sm text-white flex items-center gap-2 flex-wrap">
                    <span>Audit de Conformité Totaux</span>
                    <span className={`font-mono text-xs tabular-nums ${audit.isCompliant ? 'text-emerald-400' : 'text-amber-400'}`}>
                      · Score {audit.score}%
                    </span>
                  </h3>
                  <p className="text-xs text-white/60 mt-0.5">{audit.summary}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAuditDetails(!showAuditDetails)}
                className="text-xs font-semibold text-orange-400 hover:text-orange-300 flex items-center gap-1.5 self-start sm:self-auto bg-white/5 hover:bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{showAuditDetails ? 'Masquer les critères' : `Voir les ${audit.checks.length} critères`}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAuditDetails ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showAuditDetails && (
              <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5">
                {audit.checks.map((chk) => (
                  <div key={chk.id} className="flex items-start gap-3 p-3 rounded-xl bg-black/25 border border-white/10">
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{chk.label}</span>
                        <span className={`text-[11px] font-semibold ${
                          chk.status === 'pass' ? 'text-emerald-400' : chk.status === 'warn' ? 'text-amber-400' : 'text-rose-400'
                        }`}>
                          {chk.status === 'pass' ? 'Conforme' : chk.status === 'warn' ? 'Avertissement' : 'Non conforme'}
                        </span>
                      </div>
                      <p className="text-xs text-white/65 mt-0.5">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Exportation (unique occurrence PDF/TXT/Copy) */}
          <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-orange-400" />
                  <span>Exporter l'Analyse Totaux</span>
                </h3>
                <p className="text-xs text-white/55 mt-0.5">
                  Archivez les matrices Bi-Bases, paliers Over/Under et sélections No-Vig
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-white/70" />
                      <span>Copier</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  <span>Télécharger (.txt)</span>
                </button>

                <button
                  type="button"
                  onClick={() => generateProfessionalPDFReport(result)}
                  className="bg-orange-500 hover:bg-orange-400 text-black px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer / PDF</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
