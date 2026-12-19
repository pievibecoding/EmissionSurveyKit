import { AlertTriangle, WifiOff } from 'lucide-react';
import { ConnectionStatus } from '../types/telemetry';
import { formatRelativeAge } from '../utils/formatters';

interface ConnectionBadgeProps {
  status: ConnectionStatus;
  lastSeen: string | null;
  nowMs?: number;
  showAge?: boolean;
}

export function ConnectionBadge({
  status,
  lastSeen,
  nowMs = Date.now(),
  showAge = true,
}: ConnectionBadgeProps) {
  const ageText = formatRelativeAge(lastSeen, nowMs);

  if (status === 'online') {
    return (
      <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
        <span
          className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
          aria-hidden="true"
        />
        <span>Online</span>
        {showAge && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            · {ageText}
          </span>
        )}
      </div>
    );
  }

  if (status === 'delayed') {
    return (
      <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B45309] dark:text-[#FBBF24] whitespace-nowrap shrink-0">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Data delayed</span>
        {showAge && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            · {ageText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E31E24] dark:text-red-400 whitespace-nowrap shrink-0">
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Offline</span>
      {showAge && (
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          · {ageText}
        </span>
      )}
    </div>
  );
}
