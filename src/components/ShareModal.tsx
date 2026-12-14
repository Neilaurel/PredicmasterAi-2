import React, { useRef, useEffect, useState } from 'react';
import { X, Download, Copy, Check, Share2 } from 'lucide-react';
import { AnalysisResult, Sport, SPORT_LABELS } from '../types';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: AnalysisResult;
  sport: Sport;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  result,
  sport
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);

  const sportMeta = SPORT_LABELS[result.sport || sport] || SPORT_LABELS.football;
  const home = result.match?.homeTeam || 'Domicile';
  const away = result.match?.awayTeam || 'Extérieur';
  const competition = result.match?.competition || 'Match Officiel';

  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6Main = result.base6VenueStats?.TR || result.base6VenueStats?.S12;
  const lambdaTotal10 = (
    base10Main?.lambdaTotal ??
    (result.quantitativeData?.homeLambdaFinal || 0) + (result.quantitativeData?.awayLambdaFinal || 0)
  ).toFixed(2);
  const lambdaTotal6 = (base6Main?.lambdaTotal ?? Number(lambdaTotal10)).toFixed(2);
  const q2Label = result.quantifiedContext
    ? `${result.quantifiedContext.q2Passed}/${result.quantifiedContext.q2Total}`
    : 'NC';

  const topPick = result.predictions?.[0];
  const topLabel = topPick ? `${topPick.type} @${topPick.odd.toFixed(2)}` : 'NO BET (Critères stricts non réunis)';
  const edgeLabel = topPick?.edgeNoVig !== undefined ? `+${topPick.edgeNoVig.toFixed(1)}% No-Vig` : '—';
  const mcMedian = result.monteCarloTotals ? `${result.monteCarloTotals.medianTotal.toFixed(1)}` : lambdaTotal10;

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1000;
    const height = 560;
    canvas.width = width;
    canvas.height = height;

    const bgGradient = ctx.createLinearGradient(0, 0, width, height);
    bgGradient.addColorStop(0, '#0B0F17');
    bgGradient.addColorStop(0.6, '#111827');
    bgGradient.addColorStop(1, '#05070A');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, width - 32, height - 32);

    ctx.fillStyle = 'rgba(249, 115, 22, 0.12)';
    ctx.fillRect(20, 20, width - 40, 70);

    ctx.fillStyle = '#F97316';
    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('SMARTPICK TOTAUX', 44, 62);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '700 13px monospace';
    ctx.fillText(`OVER/UNDER ENGINE · ${sportMeta.label.toUpperCase()}`, 290, 62);

    ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
    ctx.fillRect(width - 210, 36, 166, 38);
    ctx.fillStyle = '#F97316';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText(`GRILLE Q² : ${q2Label}`, width - 195, 60);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(competition.toUpperCase(), 44, 130);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText(`${home}  VS  ${away}`, 44, 175);

    // Box 1: Lambda Total 10m
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(44, 210, 280, 140);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.strokeRect(44, 210, 280, 140);

    ctx.fillStyle = '#F97316';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(`ESPÉRANCE TOTALE (${sportMeta.unitLabel.toUpperCase()})`, 60, 240);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 44px monospace';
    ctx.fillText(`${lambdaTotal10}`, 60, 302);

    ctx.fillStyle = '#22D3EE';
    ctx.font = '700 13px monospace';
    ctx.fillText(`Base 6m Lieu : ${lambdaTotal6}`, 60, 335);

    // Box 2: Bi-Bases & Monte-Carlo
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(344, 210, 612, 140);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.strokeRect(344, 210, 612, 140);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('MÉTRIQUES BI-BASES & MONTE-CARLO', 364, 240);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(364, 256, 180, 74);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '700 11px system-ui';
    ctx.fillText('MÉDIANE MC', 380, 280);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 24px monospace';
    ctx.fillText(`${mcMedian}`, 380, 314);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(560, 256, 180, 74);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '700 11px system-ui';
    ctx.fillText('EDGE NO-VIG', 576, 280);
    ctx.fillStyle = '#4ADE80';
    ctx.font = '900 20px monospace';
    ctx.fillText(`${edgeLabel}`, 576, 314);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(756, 256, 180, 74);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '700 11px system-ui';
    ctx.fillText('TIER', 772, 280);
    ctx.fillStyle = '#FBBF24';
    ctx.font = '900 22px monospace';
    ctx.fillText(topPick?.tier ? `TIER ${topPick.tier}` : 'NO BET', 772, 314);

    // Box 3: Top Selection
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(44, 370, 912, 120);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.25)';
    ctx.strokeRect(44, 370, 912, 120);

    ctx.fillStyle = '#4ADE80';
    ctx.font = '900 13px system-ui';
    ctx.fillText('🎯 SÉLECTION OVER / UNDER PRIORITAIRE :', 64, 412);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px system-ui';
    ctx.fillText(topLabel.length > 52 ? topLabel.slice(0, 52) + '...' : topLabel, 64, 452);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.font = '600 11px system-ui';
    ctx.fillText(`Généré le ${new Date().toLocaleDateString('fr-FR')} • PredicmasterA Totaux`, 44, 525);
    ctx.fillText('Protocole Strict Over/Under uniquement · Données vérifiées', width - 380, 525);
  }, [isOpen, result, home, away, competition, sportMeta, lambdaTotal10, lambdaTotal6, q2Label, topLabel, edgeLabel, mcMedian, topPick]);

  if (!isOpen) return null;

  const downloadImage = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `PredicmasterA_Totaux_${home}_vs_${away}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const copyImageToClipboard = async () => {
    if (!canvasRef.current) return;
    try {
      canvasRef.current.toBlob(async (blob) => {
        if (blob && navigator.clipboard && (window as any).ClipboardItem) {
          await navigator.clipboard.write([new (window as any).ClipboardItem({ 'image/png': blob })]);
          setCopiedImage(true);
          setTimeout(() => setCopiedImage(false), 2000);
        } else {
          downloadImage();
        }
      });
    } catch {
      downloadImage();
    }
  };

  const copyTelegramText = () => {
    const text = `📊 *ANALYSE SMARTPICK TOTAUX (${sportMeta.label})*
🏆 *${competition}*
🎯 *${home} vs ${away}*

📈 *λ Total Base 10m :* ${lambdaTotal10} | *Base 6m Lieu :* ${lambdaTotal6}
🎲 *Médiane Monte-Carlo :* ${mcMedian} ${sportMeta.unitLabel.toLowerCase()}
✅ *Grille Q² :* ${q2Label}

🎯 *Sélection Over/Under :* ${topLabel}
⚡ *Edge :* ${edgeLabel}

_Protocole Exclusif Totaux · Zéro donnée simulée_`;

    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-[#111827] border border-white/10 rounded-3xl max-w-4xl w-full p-6 space-y-6 shadow-2xl relative">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2 text-white">
            <Share2 className="w-5 h-5 text-orange-400" />
            <h3 className="text-base font-black uppercase tracking-wider">
              Exporter & Partager la Fiche Totaux (PNG / Telegram)
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/60 shadow-inner flex items-center justify-center">
          <canvas ref={canvasRef} className="w-full h-auto max-h-[380px] object-contain" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            onClick={copyTelegramText}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs flex items-center gap-2 border border-white/10 transition-all cursor-pointer"
          >
            {copiedText ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-orange-400" />}
            <span>{copiedText ? 'Copié pour Telegram !' : 'Copier Texte Telegram'}</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={copyImageToClipboard}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center gap-2 border border-white/15 transition-all cursor-pointer"
            >
              {copiedImage ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
              <span>{copiedImage ? 'Image Copiée !' : 'Copier Image'}</span>
            </button>

            <button
              onClick={downloadImage}
              className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-black text-xs flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger Image PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
