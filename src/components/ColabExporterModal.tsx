import React, { useState } from 'react';
import { Download, Copy, Check, ExternalLink, Code2, Sparkles, X, Terminal, Cpu, Search, Layers } from 'lucide-react';
import { AnalysisResult } from '../types';
import { 
  generatePythonScript, 
  generateGeminiGroundingScript, 
  downloadColabNotebook, 
  copyPythonScriptToClipboard 
} from '../utils/colabExporter';

interface ColabExporterModalProps {
  result: AnalysisResult;
  isOpen: boolean;
  onClose: () => void;
}

export const ColabExporterModal: React.FC<ColabExporterModalProps> = ({ result, isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'instructions' | 'grounding' | 'math'>('instructions');

  if (!isOpen) return null;

  const groundingCode = generateGeminiGroundingScript(result);
  const mathCode = generatePythonScript(result);

  const currentCodeToCopy = activeTab === 'grounding' ? groundingCode : mathCode;

  const handleCopy = async () => {
    const success = await copyPythonScriptToClipboard(currentCodeToCopy);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownload = () => {
    downloadColabNotebook(result);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-[#111827] border border-orange-500/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-white">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 bg-gradient-to-r from-orange-500/10 via-transparent to-purple-500/10">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-500/20 border border-orange-500/30 rounded-2xl">
              <Cpu className="w-6 h-6 text-orange-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black uppercase tracking-wider text-white">
                  Google Colab Exporter
                </h3>
                <span className="text-[9px] font-mono font-bold bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded-full border border-orange-500/30">
                  Search Grounding + Dixon-Coles
                </span>
              </div>
              <p className="text-xs text-white/60">
                {result.match.homeTeam} vs {result.match.awayTeam} • Code Python Gemini & Simulation Math Monte-Carlo
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-xl transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">

          {/* Main Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={handleDownload}
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-orange-500 hover:bg-orange-600 text-black font-black uppercase text-xs rounded-2xl shadow-lg shadow-orange-500/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Download className="w-4 h-4" />
              Télécharger Notebook (.ipynb)
            </button>

            <button
              onClick={handleCopy}
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-2xl border border-white/10 transition-all"
            >
              {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-orange-400" />}
              {copied ? 'Code Python Copié !' : 'Copier Script Actif'}
            </button>

            <a
              href="https://colab.research.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 font-bold text-xs rounded-2xl transition-all"
            >
              <ExternalLink className="w-4 h-4" />
              Ouvrir Google Colab
            </a>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-white/10 overflow-x-auto">
            <button
              onClick={() => setActiveTab('instructions')}
              className={`pb-3 px-4 font-bold text-xs flex items-center gap-2 transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'instructions'
                  ? 'border-orange-500 text-orange-400'
                  : 'border-transparent text-white/50 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Guide Colab
            </button>

            <button
              onClick={() => setActiveTab('grounding')}
              className={`pb-3 px-4 font-bold text-xs flex items-center gap-2 transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'grounding'
                  ? 'border-orange-500 text-orange-400'
                  : 'border-transparent text-white/50 hover:text-white'
              }`}
            >
              <Search className="w-4 h-4 text-cyan-400" />
              Google Search Grounding & Prompts
            </button>

            <button
              onClick={() => setActiveTab('math')}
              className={`pb-3 px-4 font-bold text-xs flex items-center gap-2 transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'math'
                  ? 'border-orange-500 text-orange-400'
                  : 'border-transparent text-white/50 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4 text-orange-400" />
              Modèle Dixon-Coles & Monte Carlo
            </button>
          </div>

          {/* Tab 1: Instructions */}
          {activeTab === 'instructions' && (
            <div className="space-y-4">
              <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-black uppercase text-orange-400 tracking-wider flex items-center gap-2">
                  <Terminal className="w-4 h-4" />
                  Comment exécuter ce Notebook complet dans Google Colab ?
                </h4>

                <ol className="space-y-3 text-xs text-white/80 leading-relaxed">
                  <li className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center font-mono font-bold text-xs">
                      1
                    </span>
                    <div>
                      <strong className="text-white">Téléchargez le Notebook complet :</strong> Cliquez sur le bouton orange <span className="text-orange-400 font-bold">« Télécharger Notebook (.ipynb) »</span>. Il contient l'ensemble des cellules de recherche AI et de calculs mathématiques.
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center font-mono font-bold text-xs">
                      2
                    </span>
                    <div>
                      <strong className="text-white">Ouvrez Google Colab :</strong> Allez sur <a href="https://colab.research.google.com/" target="_blank" rel="noopener noreferrer" className="text-purple-400 underline hover:text-purple-300">colab.research.google.com</a>, cliquez sur l'onglet <strong className="text-white">« Importer »</strong> (Upload) et sélectionnez le fichier <code className="bg-white/10 px-1.5 py-0.5 rounded text-orange-300 font-mono">.ipynb</code>.
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center font-mono font-bold text-xs">
                      3
                    </span>
                    <div>
                      <strong className="text-white">Ajoutez votre clé API Gemini (pour le Grounding) :</strong> Dans la cellule 2 du Colab, renseignez votre clé <code className="bg-white/10 px-1 py-0.5 rounded text-orange-300 font-mono">GEMINI_API_KEY</code> pour exécuter les requêtes de recherche Google en temps réel.
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center font-mono font-bold text-xs">
                      4
                    </span>
                    <div>
                      <strong className="text-white">Exécutez :</strong> Appuyez sur <kbd className="bg-white/10 border border-white/20 px-2 py-0.5 rounded font-mono text-white">Ctrl + F9</kbd> ou sélectionnez <strong className="text-white">Exécution &gt; Tout exécuter</strong>.
                    </div>
                  </li>
                </ol>
              </div>

              <div className="bg-purple-500/10 border border-purple-500/20 rounded-2xl p-4 text-xs text-purple-200 leading-relaxed space-y-2">
                <p className="font-bold text-white">💡 Éléments exportés et inclus dans le Notebook Colab :</p>
                <ul className="list-disc list-inside space-y-1 text-purple-200/80">
                  <li><strong>Google Search Grounding</strong> : Le SDK <code className="text-cyan-300 font-mono">google-genai</code> configuré avec le System Instruction SmartPick Quantitatif et l'outil <code className="text-cyan-300 font-mono">google_search</code>.</li>
                  <li><strong>Prompts de Structuration</strong> : Le prompt de transformation en JSON strict pour isoler la composition et les blessures.</li>
                  <li><strong>Modèle Mathématique Dixon-Coles</strong> : Les formules exactes de Poisson et de correction $\tau$ pour les bas scores.</li>
                  <li><strong>Simulation Monte Carlo (100k)</strong> : 100 000 tirages aléatoires pour vérifier empiriquement la convergence.</li>
                  <li><strong>Rendus Visuels Seaborn</strong> : Génération automatique de la Heatmap 6x6 de scores exacts et des histogrammes d'espérance de buts.</li>
                </ul>
              </div>
            </div>
          )}

          {/* Tab 2: Grounding Code */}
          {activeTab === 'grounding' && (
            <div className="relative space-y-2">
              <div className="flex justify-between items-center text-xs text-white/60 px-1">
                <span className="font-mono text-cyan-400">Python 3 • google-genai SDK • Google Search Tooling</span>
                <span>Interrogation directe de Gemini avec Grounding Web</span>
              </div>
              <pre className="bg-black/80 border border-white/10 rounded-2xl p-4 text-xs font-mono text-cyan-300/90 overflow-x-auto max-h-96 leading-relaxed selection:bg-cyan-500/30">
                {groundingCode}
              </pre>

              <button
                onClick={handleCopy}
                className="absolute top-8 right-3 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-[10px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5 transition-all"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
                {copied ? 'Copié' : 'Copier Code Grounding'}
              </button>
            </div>
          )}

          {/* Tab 3: Math Code */}
          {activeTab === 'math' && (
            <div className="relative space-y-2">
              <div className="flex justify-between items-center text-xs text-white/60 px-1">
                <span className="font-mono text-orange-400">Python 3 • numpy, scipy, matplotlib, seaborn</span>
                <span>Modèle Dixon-Coles + Simulation Monte Carlo (100 000)</span>
              </div>
              <pre className="bg-black/80 border border-white/10 rounded-2xl p-4 text-xs font-mono text-orange-300/90 overflow-x-auto max-h-96 leading-relaxed selection:bg-orange-500/30">
                {mathCode}
              </pre>

              <button
                onClick={handleCopy}
                className="absolute top-8 right-3 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-[10px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5 transition-all"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-orange-400" />}
                {copied ? 'Copié' : 'Copier Code Math'}
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-black/40 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
