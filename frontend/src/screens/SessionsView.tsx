import { ChevronRight, Play, Square } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  AppSettings,
  CreateSessionPayload,
  Kit,
  SurveySession,
} from '../types/telemetry';
import { formatDateTimeFixed, formatDuration, formatNumber } from '../utils/formatters';

export interface SessionQuickStats {
  avgO2: number | null;
  avgCo: number | null;
  maxTemp: number | null;
  avgEff: number | null;
  sampleCount: number;
}

interface SessionsViewProps {
  kits: Kit[];
  selectedKitId: string;
  onSelectKit: (kitId: string) => void;
  sessions: SurveySession[];
  activeSession: SurveySession | null;
  quickStatsBySession: Record<string, SessionQuickStats>;
  onStartSession: (payload: CreateSessionPayload) => Promise<void>;
  onStopSession: (sessionId: string) => Promise<void>;
  onViewReport: (session: SurveySession) => void;
  settings: AppSettings;
  nowMs: number;
  busy: boolean;
  error: string | null;
}

export function SessionsView({
  kits,
  selectedKitId,
  onSelectKit,
  sessions,
  activeSession,
  quickStatsBySession,
  onStartSession,
  onStopSession,
  onViewReport,
  nowMs,
  busy,
  error,
}: SessionsViewProps) {
  const [name, setName] = useState('');
  const [site, setSite] = useState('');
  const [boiler, setBoiler] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const pastSessions = sessions.filter((s) => s.end_ts !== null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !site.trim() || !boiler.trim()) {
      setFormError('Please enter session name, site, and boiler ID.');
      return;
    }
    setFormError(null);
    await onStartSession({
      kit_id: selectedKitId,
      name: name.trim(),
      site: site.trim(),
      boiler: boiler.trim(),
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      {activeSession ? (
        <section className="rounded-md border border-emerald-600/60 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/25 p-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                <span>Survey Session Running</span>
              </div>
              <h2 className="text-xl font-bold text-[#141923] dark:text-[#F8FAFC] truncate">
                {activeSession.name}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {activeSession.site} · {activeSession.boiler} · Kit {activeSession.kit_id ?? selectedKitId}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Started {formatDateTimeFixed(activeSession.start_ts)}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 shrink-0">
              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Elapsed Time</p>
                <p className="font-mono text-3xl font-bold tabular-nums text-[#141923] dark:text-[#F8FAFC]">
                  {formatDuration(activeSession.start_ts, null, nowMs)}
                </p>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => onViewReport(activeSession)}
                  className="flex-1 sm:flex-initial px-4 py-2.5 text-sm font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#121821] text-[#141923] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#19222E] min-h-[44px] whitespace-nowrap"
                >
                  Live Report
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStopSession(activeSession.id)}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded bg-[#E31E24] hover:bg-red-700 disabled:opacity-60 text-white min-h-[44px] whitespace-nowrap"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Stop Survey</span>
                </button>
              </div>
            </div>
          </div>
          {error && (
            <p className="mt-3 text-sm font-mono text-[#E31E24] dark:text-red-400">
              ⚠ {error} — Check API key in Settings.
            </p>
          )}
        </section>
      ) : (
        <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
                Start Survey Session
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Log site and boiler details to record a timestamped survey window.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="session-kit-select" className="text-xs text-slate-500 dark:text-slate-400">
                Kit
              </label>
              <select
                id="session-kit-select"
                value={selectedKitId}
                onChange={(e) => onSelectKit(e.target.value)}
                className="px-3 py-2 text-sm rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[40px]"
              >
                {kits.map((k) => (
                  <option key={k.kit_id} value={k.kit_id}>
                    {k.kit_id} — {k.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="session-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Session Name
              </label>
              <input
                id="session-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Afternoon High-Fire Test"
                className="w-full px-3 py-2 text-sm rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] placeholder:text-slate-400 min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="session-site" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Site / Facility
              </label>
              <input
                id="session-site"
                type="text"
                value={site}
                onChange={(e) => setSite(e.target.value)}
                placeholder="e.g. Northgate Steam Plant"
                className="w-full px-3 py-2 text-sm rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] placeholder:text-slate-400 min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="session-boiler" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Boiler ID / Model
              </label>
              <input
                id="session-boiler"
                type="text"
                value={boiler}
                onChange={(e) => setBoiler(e.target.value)}
                placeholder="e.g. B-01 600HP Natural Gas"
                className="w-full px-3 py-2 text-sm rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] placeholder:text-slate-400 min-h-[42px]"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="session-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Field Notes (Optional)
              </label>
              <input
                id="session-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Fuel type, firing rate, ambient conditions, probe observations..."
                className="w-full px-3 py-2 text-sm rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] placeholder:text-slate-400 min-h-[42px]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold rounded bg-[#1B2A6B] hover:bg-[#142052] disabled:opacity-60 text-white transition-colors min-h-[42px]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Start Survey</span>
              </button>
            </div>
          </form>

          {(formError || error) && (
            <p className="mt-3 text-sm text-[#E31E24] dark:text-red-400">{formError || error}</p>
          )}
        </section>
      )}

      {/* Past Sessions */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#D5DBE3] dark:border-[#243041] bg-[#F4F6F9] dark:bg-[#161E29] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">
            Past Sessions
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {pastSessions.length} recorded for {selectedKitId}
          </span>
        </div>

        {pastSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No completed sessions found for {selectedKitId}. Start a new survey above to record data.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {pastSessions.map((session) => {
              const qs = quickStatsBySession[session.id];
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => onViewReport(session)}
                    className="w-full text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-[#17202B] transition-colors flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="text-sm sm:text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
                          {session.name}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {session.site} · {session.boiler}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatDateTimeFixed(session.start_ts)} · Duration{' '}
                        {formatDuration(session.start_ts, session.end_ts)}
                        {qs ? ` · ${qs.sampleCount} samples` : ''}
                      </p>
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-5 shrink-0">
                      {qs && (
                        <div className="grid grid-cols-4 gap-4 text-right font-mono text-xs tabular-nums">
                          <div>
                            <div className="text-slate-500 dark:text-slate-400">Avg O₂</div>
                            <div className="font-semibold text-[#141923] dark:text-[#F1F5F9]">
                              {formatNumber(qs.avgO2, 2)}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500 dark:text-slate-400">Avg CO</div>
                            <div className="font-semibold text-[#141923] dark:text-[#F1F5F9]">
                              {formatNumber(qs.avgCo, 0)} ppm
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500 dark:text-slate-400">Max T</div>
                            <div className="font-semibold text-[#141923] dark:text-[#F1F5F9]">
                              {formatNumber(qs.maxTemp, 1)}°C
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500 dark:text-slate-400">Avg Eff</div>
                            <div className="font-semibold text-[#141923] dark:text-[#F1F5F9]">
                              {formatNumber(qs.avgEff, 1)}%
                            </div>
                          </div>
                        </div>
                      )}
                      <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
