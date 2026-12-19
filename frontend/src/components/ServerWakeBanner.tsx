import { Loader2 } from 'lucide-react';
import { WakeStatus } from '../types/telemetry';

interface ServerWakeBannerProps {
  wakeStatus: WakeStatus;
  onUseMockMode?: () => void;
}

export function ServerWakeBanner({ wakeStatus, onUseMockMode }: ServerWakeBannerProps) {
  if (!wakeStatus.waking) return null;

  const pct = Math.min(
    100,
    Math.max(4, Math.round((wakeStatus.elapsedSec / Math.max(1, wakeStatus.maxWaitSec)) * 100)),
  );

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4 text-slate-900 dark:text-slate-100"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <Loader2
            className="h-5 w-5 text-amber-600 dark:text-amber-400 animate-spin shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold">
              {wakeStatus.message || 'Waking up server…'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              Free-tier backend may take up to {wakeStatus.maxWaitSec}s to start · Attempt{' '}
              {wakeStatus.attempt} · {wakeStatus.elapsedSec}s elapsed
            </p>
          </div>
        </div>
        {onUseMockMode && (
          <button
            type="button"
            onClick={onUseMockMode}
            className="self-start sm:self-center px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            Switch to Mock Mode
          </button>
        )}
      </div>
      <div className="mt-3 h-1.5 w-full rounded-full bg-amber-200/70 dark:bg-amber-900/40 overflow-hidden">
        <div
          className="h-full bg-amber-600 dark:bg-amber-400 transition-transform duration-500 origin-left"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
}
