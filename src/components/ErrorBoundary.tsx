import React, { Component, ErrorInfo, ReactNode } from 'react';
import { errorMonitor } from '../utils/errorMonitoring';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    errorMonitor.captureError(error, { componentStack: errorInfo.componentStack });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0E14] text-white flex items-center justify-center p-6">
          <div className="bg-[#16191E] border border-orange-500/30 rounded-3xl p-8 max-w-lg text-center shadow-2xl">
            <div className="w-16 h-16 bg-orange-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 text-orange-500 border border-orange-500/20">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-black uppercase italic tracking-tighter mb-2">Une erreur est survenue</h1>
            <p className="text-white/60 text-sm mb-6 font-mono bg-black/40 p-4 rounded-xl text-left overflow-x-auto max-h-32">
              {this.state.error?.message || 'Erreur inconnue dans l\'application'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full bg-orange-500 hover:bg-orange-400 text-black py-4 rounded-2xl font-black uppercase text-xs tracking-widest transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(249,115,22,0.3)]"
            >
              <RefreshCw className="w-4 h-4" />
              Recharger l'application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
