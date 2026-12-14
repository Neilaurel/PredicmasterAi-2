import React, { createContext, useContext, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export type ToastType = 'success' | 'warning' | 'info' | 'error';

export interface Toast {
  id: string;
  message: string;
  description?: string;
  type: ToastType;
  duration?: number;
}

interface ToastContextProps {
  toast: (message: string, type?: ToastType, description?: string, duration?: number) => void;
  success: (message: string, description?: string) => void;
  warning: (message: string, description?: string) => void;
  info: (message: string, description?: string) => void;
  error: (message: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextProps | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, type: ToastType = 'info', description?: string, duration = 4000) => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, message, description, type, duration }]);

      setTimeout(() => {
        removeToast(id);
      }, duration);
    },
    [removeToast]
  );

  const success = useCallback((msg: string, desc?: string) => toast(msg, 'success', desc), [toast]);
  const warning = useCallback((msg: string, desc?: string) => toast(msg, 'warning', desc), [toast]);
  const info = useCallback((msg: string, desc?: string) => toast(msg, 'info', desc), [toast]);
  const error = useCallback((msg: string, desc?: string) => toast(msg, 'error', desc), [toast]);

  return (
    <ToastContext.Provider value={{ toast, success, warning, info, error }}>
      {children}
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none" id="toast-container">
        <AnimatePresence>
          {toasts.map((t) => {
            let Icon = Info;
            let iconColor = 'text-blue-500';
            let borderColor = 'border-zinc-800';
            let bgStyle = 'bg-zinc-950/95';

            if (t.type === 'success') {
              Icon = CheckCircle2;
              iconColor = 'text-emerald-500';
              borderColor = 'border-emerald-500/20';
            } else if (t.type === 'warning') {
              Icon = AlertTriangle;
              iconColor = 'text-orange-500';
              borderColor = 'border-orange-500/20';
            } else if (t.type === 'error') {
              Icon = XCircle;
              iconColor = 'text-red-500';
              borderColor = 'border-red-500/20';
            }

            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
                className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border ${borderColor} ${bgStyle} shadow-[0_8px_30px_rgb(0,0,0,0.5)] backdrop-blur-md`}
                id={`toast-${t.id}`}
              >
                <div className={`mt-0.5 ${iconColor}`} id={`toast-icon-${t.id}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1" id={`toast-body-${t.id}`}>
                  <h4 className="text-xs font-black uppercase tracking-wider text-white">{t.message}</h4>
                  {t.description && (
                    <p className="text-[11px] text-zinc-400 font-medium mt-1 leading-relaxed">
                      {t.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => removeToast(t.id)}
                  className="text-zinc-500 hover:text-white transition-colors mt-0.5"
                  id={`toast-close-${t.id}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
