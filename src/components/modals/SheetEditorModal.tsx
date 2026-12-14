import React from 'react';
import { Table, Loader2, RefreshCw, ExternalLink, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AnalysisResult } from '../../types';

interface SheetEditorModalProps {
  show: boolean;
  result: AnalysisResult | null;
  isSyncingSheets: boolean;
  onSyncFromSheets: () => void;
  onClose: () => void;
}

export const SheetEditorModal: React.FC<SheetEditorModalProps> = ({
  show,
  result,
  isSyncingSheets,
  onSyncFromSheets,
  onClose
}) => {
  return (
    <AnimatePresence>
      {show && result?.spreadsheetId && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-[#16191E] border border-white/10 rounded-3xl w-full max-w-6xl h-[90vh] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between p-6 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                  <Table className="w-6 h-6 text-green-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tight text-white">Éditeur Google Sheets</h3>
                  <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Éditez les variables et synchronisez</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={onSyncFromSheets}
                  disabled={isSyncingSheets}
                  className="bg-orange-500 hover:bg-orange-600 text-black px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2"
                >
                  {isSyncingSheets ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Synchroniser l'Analyse
                </button>
                <a 
                  href={result.spreadsheetUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  Ouvrir Original
                </a>
                <button 
                  onClick={onClose}
                  className="p-2 text-white/20 hover:text-white transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-white relative overflow-hidden">
              <iframe 
                src={`https://docs.google.com/spreadsheets/d/${result.spreadsheetId}/edit?rm=minimal`}
                className="w-full h-full border-none"
                title="Google Sheet Editor"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
