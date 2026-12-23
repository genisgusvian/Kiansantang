import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useRealtime } from '../contexts/RealtimeContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useRealtime();

  return (
    <div className="no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-3 sm:right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-1.5rem)]">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="glass-panel rounded-2xl p-3 flex items-start gap-2.5"
          >
            {t.severity === 'critical' || t.severity === 'warning' ? (
              <AlertTriangle
                className={`w-4 h-4 mt-0.5 shrink-0 ${t.severity === 'critical' ? 'text-critRed' : 'text-warnAmber'}`}
              />
            ) : t.severity === 'normal' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-sysGreen" />
            ) : (
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-appleBlue" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5 leading-snug">{t.message}</div>
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
