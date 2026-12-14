import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as an installed PWA, hide the button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black px-3.5 py-1.5 text-xs font-black uppercase tracking-wider shadow-lg transition-all"
        id="pwa-install-btn"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Installer PWA</span>
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-all"
          id="pwa-ios-install-btn"
        >
          <Smartphone className="w-3.5 h-3.5 text-orange-400" />
          <span>Installer App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-sm rounded-3xl bg-[#16191E] border border-white/10 p-6 shadow-2xl text-white">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-black uppercase tracking-tight">Installation iPhone / iPad</h3>
                <button 
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 hover:bg-white/10 rounded-full text-white/60 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-white/70 font-medium leading-relaxed mb-4">
                1. Appuyez sur le bouton <strong>Partager</strong> dans la barre Safari.<br />
                2. Défilez vers le bas et appuyez sur <strong>Sur l'écran d'accueil</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-2xl bg-orange-500 text-black font-black uppercase py-3 text-xs tracking-wider hover:bg-orange-400 transition-all"
              >
                J'ai compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
