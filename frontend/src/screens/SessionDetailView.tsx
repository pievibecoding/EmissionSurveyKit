import { ArrowLeft, Download, FileText, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DecimalInput } from '../components/DecimalInput';
import { ReportChartPanels } from '../components/ReportChartPanels';
import { StatsTable } from '../components/StatsTable';
import { FUEL_PRESETS } from '../config/appConfig';
import {
  AppSettings,
  CombustionConfig,
  Kit,
  Reading,
  SurveySession,
} from '../types/telemetry';
import { computeSessionStats } from '../utils/calculations';
import { exportSessionCsv } from '../utils/exportCsv';
import { exportSessionPdf } from '../utils/exportPdf';
import { formatDateTimeFixed, formatDuration } from '../utils/formatters';

interface SessionDetailViewProps {
  session: SurveySession | null;
  availableSessions: SurveySession[];
  onSelectSession: (session: SurveySession) => void;
  kits: Kit[];
  readings: Reading[];
  loading: boolean;
  error: string | null;
  settings: AppSettings;
  sessionAmbientTempC: number | null;
  onChangeSessionAmbientTemp: (sessionId: string, tempC: number | null) => void;
  onBack: () => void;
  nowMs: number;
}

export function SessionDetailView({
  session,
  availableSessions,
  onSelectSession,
  kits,
  readings,
  loading,
  error,
  settings,
  sessionAmbientTempC,
  onChangeSessionAmbientTemp,
  onBack,
  nowMs,
}: SessionDetailViewProps) {
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Apply per-session ambient air temperature override when set
  const effectiveCombustion: CombustionConfig = useMemo(
    () => ({
      ...settings.combustion,
      ambientTempC: sessionAmbientTempC ?? settings.combustion.ambientTempC,
    }),
    [settings.combustion, sessionAmbientTempC],
  );

  const kitName = useMemo(() => {
    if (!session) return '';
    return kits.find((k) => k.kit_id === session.kit_id)?.name ?? session.kit_id ?? '';
  }, [kits, session]);

  const stats = useMemo(
    () => computeSessionStats(readings, settings.fuelFlowUnit, settings.limits, effectiveCombustion),
    [readings, settings.fuelFlowUnit, settings.limits, effectiveCombustion],
  );

  if (!session) {
    return (
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-8 text-center space-y-4">
        <h2 className="text-lg font-semibold text-[#141923] dark:text-[#F1F5F9]">
          No Survey Session Selected
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Choose a session from the Sessions screen to inspect charts, summary stats, and export reports.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded bg-[#1B2A6B] hover:bg-[#142052] text-white min-h-[42px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Browse Sessions</span>
        </button>
      </section>
    );
  }

  const handleExportCsv = () => {
    exportSessionCsv(session, kitName, readings, settings.fuelFlowUnit, effectiveCombustion);
    setExportStatus('CSV downloaded.');
    setTimeout(() => setExportStatus(null), 3000);
  };

  const handleExportPdf = () => {
    exportSessionPdf({
      session,
      kitName,
      readings,
      stats,
      fuelFlowUnit: settings.fuelFlowUnit,
      limits: settings.limits,
      combustion: effectiveCombustion,
    });
    setExportStatus('PDF report downloaded.');
    setTimeout(() => setExportStatus(null), 3000);
  };

  return (
    <div className="space-y-4">
      {/* Report Header */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#141923] dark:hover:text-white min-h-[36px]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Sessions</span>
              </button>

              {availableSessions.length > 1 && (
                <select
                  aria-label="Switch report session"
                  value={session.id}
                  onChange={(e) => {
                    const match = availableSessions.find((s) => s.id === e.target.value);
                    if (match) onSelectSession(match);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[36px] max-w-[260px]"
                >
                  {availableSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.end_ts ? 'Completed' : 'Running'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <h1 className="text-xl font-bold text-[#141923] dark:text-[#F8FAFC]">
              {session.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              <span>{session.site}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{session.boiler}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono text-xs">{session.kit_id ?? '—'}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-xs font-medium">{FUEL_PRESETS[effectiveCombustion.fuelType].label}</span>
            </div>

            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatDateTimeFixed(session.start_ts)} →{' '}
              {session.end_ts ? formatDateTimeFixed(session.end_ts) : 'Running'} · Duration{' '}
              {formatDuration(session.start_ts, session.end_ts, nowMs)} · {readings.length} samples
            </p>

            {/* Per-session combustion air / ambient temp editor */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <label
                htmlFor="session-ambient-temp"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Combustion air / ambient temperature (°C)
              </label>
              <DecimalInput
                id="session-ambient-temp"
                value={effectiveCombustion.ambientTempC}
                onChangeValue={(val) => onChangeSessionAmbientTemp(session.id, val)}
                placeholder="25"
                className="w-24 px-2.5 py-1.5 text-sm font-mono tabular-nums rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[36px]"
              />
              {sessionAmbientTempC !== null && (
                <button
                  type="button"
                  onClick={() => onChangeSessionAmbientTemp(session.id, null)}
                  className="text-xs font-mono text-[#1E88E5] hover:underline"
                >
                  Use default ({settings.combustion.ambientTempC}°C)
                </button>
              )}
            </div>

            {session.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 max-w-3xl">
                Notes: {session.notes}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={loading || readings.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#222D3D] disabled:opacity-50 min-h-[42px] whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              disabled={loading || readings.length === 0}
              onClick={handleExportPdf}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded bg-[#1B2A6B] hover:bg-[#142052] disabled:opacity-50 text-white min-h-[42px] whitespace-nowrap"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        <p className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          Calculated – Siegert, flue loss only, excludes radiation losses · A2={effectiveCombustion.siegertA2}, B={effectiveCombustion.siegertB} · Not for regulatory compliance reporting.
        </p>

        {exportStatus && (
          <p className="mt-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
            {exportStatus}
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#E31E24]/70 bg-white dark:bg-[#181316] p-4 text-sm text-[#E31E24] dark:text-red-400"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-12 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          <span>Loading session readings…</span>
        </div>
      ) : (
        <>
          <StatsTable
            stats={stats}
            fuelFlowUnit={settings.fuelFlowUnit}
            combustion={effectiveCombustion}
            limits={settings.limits}
          />
          <ReportChartPanels
            readings={readings}
            fuelFlowUnit={settings.fuelFlowUnit}
            combustion={effectiveCombustion}
            isDark={settings.theme === 'dark'}
          />
        </>
      )}
    </div>
  );
}
