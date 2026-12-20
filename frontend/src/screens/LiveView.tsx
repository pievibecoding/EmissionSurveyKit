import { AlertTriangle, ChevronDown, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { EmissionsSummaryTable } from '../components/EmissionsSummaryTable';
import { GaugeCard } from '../components/GaugeCard';
import { LiveChart } from '../components/LiveChart';
import { ServerWakeBanner } from '../components/ServerWakeBanner';
import {
  FUEL_PRESETS,
  LIVE_WINDOW_MINUTES,
  PARAMETER_ORDER,
} from '../config/appConfig';
import {
  AppSettings,
  ChartMetricKey,
  GaugeRangesMap,
  Kit,
  ParameterKey,
  Reading,
  SurveySession,
  WakeStatus,
} from '../types/telemetry';
import {
  calculateCombustionEfficiency,
  calculateCorrectedToRefO2,
  calculateExcessAirPercent,
  resolveGaugeRange,
} from '../utils/calculations';
import {
  formatDuration,
  formatNumber,
  getConnectionStatus,
} from '../utils/formatters';

interface LiveViewProps {
  kits: Kit[];
  selectedKitId: string;
  onSelectKit: (kitId: string) => void;
  latestReading: Reading | null;
  historyReadings: Reading[];
  activeSession: SurveySession | null;
  settings: AppSettings;
  gaugeRanges: GaugeRangesMap;
  paused: boolean;
  onTogglePause: () => void;
  onManualRefresh: () => void;
  loading: boolean;
  error: string | null;
  wakeStatus: WakeStatus;
  onSwitchToMockMode: () => void;
  onOpenSessions: () => void;
  nowMs: number;
}

export function LiveView({
  kits,
  selectedKitId,
  onSelectKit,
  latestReading,
  historyReadings,
  activeSession,
  settings,
  gaugeRanges,
  paused,
  onTogglePause,
  onManualRefresh,
  loading,
  error,
  wakeStatus,
  onSwitchToMockMode,
  onOpenSessions,
  nowMs,
}: LiveViewProps) {
  const [selectedMetrics, setSelectedMetrics] = useState<ChartMetricKey[]>([
    'o2',
    'co2',
    'co',
    'flue_temp',
  ]);

  const activeKit = kits.find((k) => k.kit_id === selectedKitId) ?? null;
  const effectiveLastSeen = latestReading?.ts ?? activeKit?.last_seen ?? null;
  const connectionStatus = getConnectionStatus(effectiveLastSeen, nowMs);
  const isDark = settings.theme === 'dark';

  // Khi offline hoặc data quá cũ (> 60s), không hiển thị số cũ trên gauge
  const displayReading = connectionStatus === 'offline' ? null : latestReading;

  const resolvedRanges = PARAMETER_ORDER.reduce(
    (acc, key) => {
      acc[key] = resolveGaugeRange(key, gaugeRanges[key], historyReadings, settings.fuelFlowUnit);
      return acc;
    },
    {} as Record<ParameterKey, { min: number; max: number; isAuto: boolean }>,
  );

  const excessAirPct = calculateExcessAirPercent(displayReading?.o2);
  const efficiencyPct = calculateCombustionEfficiency(
    displayReading?.flue_temp,
    displayReading?.o2,
    settings.combustion,
  );
  const coRefPpm = calculateCorrectedToRefO2(
    displayReading?.co,
    displayReading?.o2,
    settings.combustion.referenceO2,
  );
  const noxRefPpm = calculateCorrectedToRefO2(
    displayReading?.nox,
    displayReading?.o2,
    settings.combustion.referenceO2,
  );

  const toggleMetric = (key: ChartMetricKey) => {
    setSelectedMetrics((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  return (
    <div className="space-y-4">
      <ServerWakeBanner wakeStatus={wakeStatus} onUseMockMode={onSwitchToMockMode} />

      {/* Toolbar: Kit selector, connection status, refresh */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <label
              htmlFor="kit-selector"
              className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0"
            >
              Survey Kit
            </label>
            <div className="relative min-w-0 flex-1 sm:flex-initial">
              <select
                id="kit-selector"
                value={selectedKitId}
                onChange={(e) => onSelectKit(e.target.value)}
                className="appearance-none w-full sm:min-w-[260px] pr-9 pl-3 py-2 text-sm font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[40px]"
              >
                {kits.map((kit) => (
                  <option key={kit.kit_id} value={kit.kit_id}>
                    {kit.kit_id} — {kit.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <ConnectionBadge
              status={connectionStatus}
              lastSeen={effectiveLastSeen}
              nowMs={nowMs}
            />
            {settings.mockMode && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                · Mock mode (4s)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
          {activeSession && (
            <button
              type="button"
              onClick={onOpenSessions}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-mono font-medium rounded border border-emerald-600/50 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 min-h-[40px] whitespace-nowrap tabular-nums"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
              <span>Recording {formatDuration(activeSession.start_ts, null, nowMs)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onManualRefresh}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#222D3D] transition-colors min-h-[40px] whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {/* Backend Error (after wake retries finish) */}
      {error && !wakeStatus.waking && (
        <div
          role="alert"
          className="rounded-md border border-[#E31E24]/70 bg-white dark:bg-[#181316] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2 text-sm text-[#E31E24] dark:text-red-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onSwitchToMockMode}
            className="self-start sm:self-center px-3 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-slate-700 text-[#141923] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Enable Mock Mode
          </button>
        </div>
      )}

      {/* 6 Industrial Gauges */}
      <section aria-label="Live flue gas gauges" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {PARAMETER_ORDER.map((key) => (
          <GaugeCard
            key={key}
            paramKey={key}
            rawValue={displayReading ? displayReading[key] : null}
            timestamp={displayReading?.ts ?? null}
            limits={settings.limits}
            fuelFlowUnit={settings.fuelFlowUnit}
            rangeMin={resolvedRanges[key].min}
            rangeMax={resolvedRanges[key].max}
            isAutoRange={resolvedRanges[key].isAuto}
            isDark={isDark}
          />
        ))}
      </section>

      {/* Calculated Combustion Values */}
      <section
        aria-label="Calculated combustion values"
        className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">
            Calculated – Siegert, flue loss only, excludes radiation losses
          </h2>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {FUEL_PRESETS[settings.combustion.fuelType].label} · A2={settings.combustion.siegertA2} · B={settings.combustion.siegertB} · T_amb={settings.combustion.ambientTempC}°C
          </p>
        </div>

        <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="pt-2 sm:pt-0 sm:pr-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Excess Air</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141923] dark:text-[#F8FAFC]">
              {formatNumber(excessAirPct, 1, 'N/A')}
              <span className="text-xs font-normal text-slate-500 ml-1">%</span>
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:px-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Combustion Efficiency</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141923] dark:text-[#F8FAFC]">
              {formatNumber(efficiencyPct, 1, 'N/A')}
              <span className="text-xs font-normal text-slate-500 ml-1">%</span>
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:px-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              CO @ {formatNumber(settings.combustion.referenceO2, 1)}% O₂
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141923] dark:text-[#F8FAFC]">
              {formatNumber(coRefPpm, 0, 'N/A')}
              <span className="text-xs font-normal text-slate-500 ml-1">ppm</span>
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              NOx @ {formatNumber(settings.combustion.referenceO2, 1)}% O₂
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141923] dark:text-[#F8FAFC]">
              {formatNumber(noxRefPpm, 0, 'N/A')}
              <span className="text-xs font-normal text-slate-500 ml-1">ppm</span>
            </p>
          </div>
        </div>
      </section>

      {/* EGA-style Emissions Summary Table */}
      <EmissionsSummaryTable
        reading={displayReading}
        limits={settings.limits}
        fuelFlowUnit={settings.fuelFlowUnit}
      />

      {/* Rolling 10-Minute Trend Chart */}
      <LiveChart
        readings={historyReadings}
        selectedMetrics={selectedMetrics}
        onToggleMetric={toggleMetric}
        paused={paused}
        onTogglePause={onTogglePause}
        fuelFlowUnit={settings.fuelFlowUnit}
        combustion={settings.combustion}
        resolvedRanges={resolvedRanges}
        isDark={isDark}
        title={`Last ${LIVE_WINDOW_MINUTES} Minutes Trend`}
        subtitle={
          paused
            ? 'Paused · live polling suspended until resumed'
            : `Auto-refreshing every 4s · ${historyReadings.length} samples in buffer`
        }
      />
    </div>
  );
}
