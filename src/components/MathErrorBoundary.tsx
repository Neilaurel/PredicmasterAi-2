import React, { Component, ErrorInfo, ReactNode } from 'react';
import { errorMonitor } from '../utils/errorMonitoring';
import { Percent, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/**
 * MathErrorBoundary isolates and safeguards mathematical prediction UI components,
 * preventing general application crashes from numerical instability, divisions by zero,
 * or corrupted sports history data.
 */
export class MathErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Notify error monitoring infrastructure
    errorMonitor.captureError(error, { 
      context: 'Math Engine component isolation',
      componentStack: errorInfo.componentStack 
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="bg-[#16191E] border border-orange-500/20 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-500">
              <Percent className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black uppercase tracking-tight text-white">Analyse Prédictive Indisponible</h4>
              <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest mt-0.5">Ajustement Dixon-Coles corrompu ou division par zéro</p>
            </div>
          </div>
          <p className="text-xs text-white/60 leading-relaxed">
            Le modèle mathématique avancé Dixon-Coles/NB2 a rencontré une anomalie lors de la modélisation. L'application a isolé ce panneau de manière sécurisée tout en maintenant le reste de vos données.
          </p>
          <div className="bg-black/30 p-3 rounded-xl border border-white/5 font-mono text-[10px] text-orange-400 overflow-x-auto">
            {this.state.error?.message || 'Erreur d\'instabilité numérique détectée.'}
          </div>
          <button
            onClick={this.handleReset}
            className="w-full py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Réessayer l'analyse
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
