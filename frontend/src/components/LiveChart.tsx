import { Pause, Play } from 'lucide-react';
import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CALC_LINE_COLOR_DARK,
  CALC_LINE_COLOR_LIGHT,
  PARAMETER_META,
  PARAMETER_ORDER,
} from '../config/appConfig';
import {
  ChartMetricKey,
  CombustionConfig,
  FuelFlowUnit,
  ParameterKey,
  Reading,
} from '../types/telemetry';
import { getDisplayMetricValue, getMetricMeta } from '../utils/calculations';
import { formatDateTimeFixed, formatNumber, formatShortTime } from '../utils/formatters';

interface LiveChartProps {
  readings: Reading[];
  selectedMetrics: ChartMetricKey[];
  onToggleMetric: (key: ChartMetricKey) => void;
  paused?: boolean;
  onTogglePause?: () => void;
  fuelFlowUnit: FuelFlowUnit;
  combustion: CombustionConfig;
  resolvedRanges: Record<ParameterKey, { min: number; max: number; isAuto: boolean }>;
  isDark: boolean;
  title: string;
  subtitle: string;
  heightClass?: string;
}

function getMetricColor(key: ChartMetricKey, isDark: boolean): string {
  if (key === 'excess_air' || key === 'efficiency' || key === 'co_ref' || key === 'nox_ref') {
    return isDark ? CALC_LINE_COLOR_DARK : CALC_LINE_COLOR_LIGHT;
  }
  return isDark ? PARAMETER_META[key].colorDark : PARAMETER_META[key].color;
}

export function LiveChart({
  readings,
  selectedMetrics,
  onToggleMetric,
  paused,
  onTogglePause,
  fuelFlowUnit,
  combustion,
  resolvedRanges,
  isDark,
  title,
  subtitle,
  heightClass = 'h-[290px] sm:h-[330px]',
}: LiveChartProps) {
  const chartData = useMemo(() => {
    return readings.map((r) => {
      const point: Record<string, string | number | null> = {
        ts: r.ts,
      };
      for (const key of PARAMETER_ORDER) {
        const val = getDisplayMetricValue(r, key, fuelFlowUnit, combustion);
        point[key] = val === null ? null : Number(val.toFixed(3));
      }
      return point;
    });
  }, [readings, fuelFlowUnit, combustion]);

  const leftMetrics = selectedMetrics.filter((k): k is ParameterKey => k === 'o2' || k === 'co2');
  const rightMetrics = selectedMetrics.filter(
    (k): k is ParameterKey =>
      k === 'co' || k === 'nox' || k === 'flue_temp' || k === 'fuel_flow',
  );

  const hasLeftAxis = leftMetrics.length > 0;
  const hasRightAxis = rightMetrics.length > 0;

  // Apply user-configured gauge ranges to Y-axis domains without clipping or filtering data
  const leftDomain: [number, number] | ['auto', 'auto'] = hasLeftAxis
    ? [
        Math.min(...leftMetrics.map((k) => resolvedRanges[k].min)),
        Math.max(...leftMetrics.map((k) => resolvedRanges[k].max)),
      ]
    : ['auto', 'auto'];

  const rightDomain: [number, number] | ['auto', 'auto'] = hasRightAxis
    ? [
        Math.min(...rightMetrics.map((k) => resolvedRanges[k].min)),
        Math.max(...rightMetrics.map((k) => resolvedRanges[k].max)),
      ]
    : ['auto', 'auto'];

  const gridStroke = isDark ? '#243041' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#475569';

  return (
    <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">{title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        {onTogglePause && (
          <button
            type="button"
            onClick={onTogglePause}
            className={`self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
              paused
                ? 'border-[#E31E24] bg-red-50 dark:bg-red-950/30 text-[#E31E24] dark:text-red-300'
                : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#222D3D]'
            }`}
          >
            {paused ? (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Parameter Toggle Controls using EGA circles */}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Select chart parameters">
        {PARAMETER_ORDER.map((key) => {
          const meta = getMetricMeta(key, fuelFlowUnit, combustion.referenceO2);
          const param = PARAMETER_META[key];
          const active = selectedMetrics.includes(key);

          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onToggleMetric(key)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors min-h-[36px] whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#1B2A6B] dark:border-slate-200 bg-[#1B2A6B] dark:bg-slate-200 text-white dark:text-[#141923]'
                  : 'border-[#D5DBE3] dark:border-[#2A3748] bg-white dark:bg-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#19222E]'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: param.color }}
                aria-hidden="true"
              />
              <span>{meta.shortLabel}</span>
              <span className="font-mono opacity-80">{meta.unit}</span>
            </button>
          );
        })}
      </div>

      {/* Chart Canvas */}
      <div className={`mt-4 w-full ${heightClass}`}>
        {readings.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400">
            No readings available for this time window.
          </div>
        ) : selectedMetrics.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400">
            Select at least one parameter above to plot.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="ts"
                tickFormatter={(v) => formatShortTime(String(v))}
                tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: gridStroke }}
                tickLine={false}
                minTickGap={28}
              />
              {hasLeftAxis && (
                <YAxis
                  yAxisId="left"
                  orientation="left"
                  width={48}
                  domain={leftDomain}
                  allowDataOverflow={false}
                  tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                  tickFormatter={(v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toFixed(1)).toString())}
                />
              )}
              {hasRightAxis && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  width={52}
                  domain={rightDomain}
                  allowDataOverflow={false}
                  tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toFixed(1)).toString())}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0F151D' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#CBD5E1',
                  borderRadius: '4px',
                  fontSize: '12px',
                  fontFamily: 'IBM Plex Mono',
                  color: isDark ? '#F1F5F9' : '#141923',
                }}
                labelFormatter={(label) => formatDateTimeFixed(String(label))}
                formatter={(value, name) => {
                  const metricKey = String(name) as ChartMetricKey;
                  const meta = getMetricMeta(metricKey, fuelFlowUnit, combustion.referenceO2);
                  const numeric = typeof value === 'number' ? value : null;
                  return [
                    numeric === null ? 'No signal' : `${formatNumber(numeric, meta.decimals)} ${meta.unit}`,
                    meta.shortLabel,
                  ];
                }}
              />
              {selectedMetrics.map((key) => {
                const axisId = (key === 'o2' || key === 'co2') && hasLeftAxis ? 'left' : hasRightAxis ? 'right' : 'left';
                return (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    yAxisId={axisId}
                    stroke={getMetricColor(key, isDark)}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Gaps indicate missing (null) sensor readings. Y axis follows Gauge ranges without clipping data. Times shown as YYYY-MM-DD HH:mm:ss.
      </p>
    </section>
  );
}
