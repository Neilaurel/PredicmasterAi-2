import React, { useState, useRef, useEffect } from 'react';
import { Sport } from '../types';
import { getSuggestedTeams } from '../data/teamSuggestions';
import { Shield } from 'lucide-react';

interface TeamAutoCompleteInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  sport: Sport;
  history?: any[];
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
  inputClassName?: string;
  leftIcon?: React.ReactNode;
}

export const TeamAutoCompleteInput: React.FC<TeamAutoCompleteInputProps> = ({
  value,
  onChange,
  placeholder,
  sport,
  history = [],
  onKeyDown,
  className = '',
  inputClassName = '',
  leftIcon
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // If query is empty, show top 6 popular teams on focus; otherwise search by query
  const suggestions = getSuggestedTeams(sport, history, value || 'a').slice(0, 8);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSelectedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (teamName: string) => {
    onChange(teamName);
    setIsOpen(false);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isOpen && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1 < suggestions.length ? prev + 1 : 0));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 >= 0 ? prev - 1 : suggestions.length - 1));
        return;
      }
      if (e.key === 'Enter' && selectedIndex >= 0 && selectedIndex < suggestions.length) {
        e.preventDefault();
        handleSelect(suggestions[selectedIndex]);
        return;
      }
    }
    if (e.key === 'Escape') {
      setIsOpen(false);
      setSelectedIndex(-1);
    }
    if (onKeyDown) onKeyDown(e);
  };

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`}>
      {leftIcon && (
        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none z-10">
          {leftIcon}
        </div>
      )}
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
          setSelectedIndex(-1);
        }}
        onFocus={() => {
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className={inputClassName}
      />

      {/* Dropdown Suggestions */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-2 z-[100] bg-[#0F172A] border border-orange-500/30 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="px-3.5 py-2 bg-black/50 border-b border-white/5 flex items-center justify-between text-[10px] font-mono text-orange-400 font-bold uppercase tracking-wider">
            <span>Suggestions d'équipes ({sport})</span>
            <span className="text-white/40">{suggestions.length} suggestions</span>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-white/5 custom-scrollbar">
            {suggestions.map((team, idx) => (
              <button
                key={idx}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(team);
                }}
                className={`w-full text-left px-4 py-2.5 text-xs font-bold transition-all flex items-center gap-2.5 group cursor-pointer ${
                  selectedIndex === idx 
                    ? 'bg-orange-500 text-black font-black' 
                    : 'text-white/90 hover:text-white hover:bg-orange-500/20'
                }`}
              >
                <Shield className={`w-3.5 h-3.5 shrink-0 ${
                  selectedIndex === idx ? 'text-black' : 'text-orange-400/70 group-hover:text-orange-400'
                }`} />
                <span className="truncate">{team}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
