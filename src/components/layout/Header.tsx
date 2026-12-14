import React, { useState, useRef, useEffect } from 'react';
import {
  LogIn, LogOut, Activity, Globe, TrendingUp,
  Ticket, PiggyBank, History, Bot, Radio, GraduationCap,
  Settings, Terminal, ChevronDown
} from 'lucide-react';
import { View } from '../../types';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface HeaderProps {
  user: any;
  handleLogin: () => void;
  handleLogout: () => void;
  view: View;
  setView: (view: View) => void;
  couponCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  handleLogin,
  handleLogout,
  view,
  setView,
  couponCount = 0
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const primaryItems: { id: View; label: string; icon: React.ComponentType<any>; badge?: number }[] = [
    { id: 'analyze', icon: Activity, label: 'Analyser' },
    { id: 'explorer', icon: Globe, label: 'Explorer' },
    { id: 'valuebets', icon: TrendingUp, label: 'Value Bets' },
    { id: 'coupon', icon: Ticket, label: 'Ticket', badge: couponCount },
    { id: 'bankroll', icon: PiggyBank, label: 'Bankroll' }
  ];

  const secondaryItems: { id: View; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'history', icon: History, label: 'Historique' },
    { id: 'assistant', icon: Bot, label: 'Assistant IA' },
    { id: 'community', icon: Radio, label: 'Communauté' },
    { id: 'course', icon: GraduationCap, label: 'Formation' },
    { id: 'logs', icon: Terminal, label: 'Journaux' },
    { id: 'settings', icon: Settings, label: 'Paramètres' }
  ];

  const isAnalyzeActive = view === 'analyze' || view === 'live';
  const isSecondaryActive = secondaryItems.some((s) => s.id === view);

  return (
    <header className="bg-[#0B0F17]/95 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 py-2.5 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setView('analyze')}
          className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-lg"
        >
          <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-black" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-white">
            PredicmasterA
          </span>
        </button>

        {/* Zone 2: Primary Navigation (5 items) */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Navigation principale">
          {primaryItems.map((item) => {
            const active = item.id === 'analyze' ? isAnalyzeActive : view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
                    : 'text-white/65 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <item.icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="ml-0.5 text-[11px] font-mono tabular-nums text-orange-300 font-bold">
                    ({item.badge})
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Secondary Menu & Primary Account Action */}
        <div className="flex items-center gap-2 shrink-0" ref={dropdownRef}>
          <PWAInstallButton />

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSecondaryActive || moreOpen
                  ? 'bg-white/10 border-white/25 text-white'
                  : 'bg-white/5 border-white/10 text-white/75 hover:text-white hover:bg-white/10'
              }`}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
            >
              <span>Outils</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-52 bg-[#16191E] border border-white/15 rounded-2xl shadow-2xl py-1.5 z-50"
              >
                {secondaryItems.map((item) => {
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setView(item.id);
                        setMoreOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-500/15 text-orange-400'
                          : 'text-white/80 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-red-500/15 hover:text-red-300 text-white/80 transition-colors text-xs font-semibold border border-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogin}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black transition-colors text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Connexion</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact 5-Tab Bar */}
      <nav className="lg:hidden flex items-center justify-between gap-1 mt-2 pt-2 border-t border-white/10 overflow-x-auto no-scrollbar">
        {primaryItems.map((item) => {
          const active = item.id === 'analyze' ? isAnalyzeActive : view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-orange-500 text-black font-bold' : 'text-white/65 hover:text-white'
              }`}
            >
              <item.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono tabular-nums text-[10px]">({item.badge})</span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
