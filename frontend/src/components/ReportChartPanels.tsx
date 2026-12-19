import { useMemo, useState } from 'react';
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
  CALC_SECONDARY_COLOR_DARK,
  CALC_SECONDARY_COLOR_LIGHT,
  FUEL_FLOW_UNITS,
  PARAMETER_META,
} from '../config/appConfig';
import {
  ChartMetricKey,
  CombustionConfig,
  FuelFlowUnit,
  Reading,
} from '../types/telemetry';
import { getDisplayMetricValue, getMetricMeta } from '../utils/calculations';
import { formatDateTimeFixed, formatNumber, formatShortTime } from '../utils/formatters';

interface ReportChartPanelsProps {
  readings: Reading[];
  fuelFlowUnit: FuelFlowUnit;
  combustion: CombustionConfig;
  isDark: boolean;
}

interface PanelSeriesConfig {
  key: ChartMetricKey;
  label: string;
  axis: 'left' | 'right';
  colorLight: string;
  colorDark: string;
  dashed?: boolean;
}

interface PanelDef {
  id: string;
  title: string;
  leftUnit: string;
  rightUnit?: string;
  series: PanelSeriesConfig[];
}

export function ReportChartPanels({
  readings,
  fuelFlowUnit,
  combustion,
  isDark,
}: ReportChartPanelsProps) {
  const flowUnitLabel = FUEL_FLOW_UNITS[fuelFlowUnit].label;

  const [enabledKeys, setEnabledKeys] = useState<Record<ChartMetricKey, boolean>>({
    o2: true,
    co2: true,
    co: true,
    nox: true,
    flue_temp: true,
    fuel_flow: true,
    excess_air: true,
    efficiency: true,
    co_ref: false,
    nox_ref: false,
  });

  const toggleKey = (key: ChartMetricKey) => {
    setEnabledKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const panels: PanelDef[] = useMemo(
    () => [
      {
        id: 'panel-gases',
        title: 'Panel 1 — O₂ and CO₂',
        leftUnit: '%',
        series: [
          {
            key: 'o2',
            label: 'O₂ (%)',
            axis: 'left',
            colorLight: PARAMETER_META.o2.color,
            colorDark: PARAMETER_META.o2.colorDark,
          },
          {
            key: 'co2',
            label: 'CO₂ (%)',
            axis: 'left',
            colorLight: PARAMETER_META.co2.color,
            colorDark: PARAMETER_META.co2.colorDark,
          },
        ],
      },
      {
        id: 'panel-emissions',
        title: 'Panel 2 — CO and NOx',
        leftUnit: 'ppm',
        series: [
          {
            key: 'co',
            label: 'CO (ppm)',
            axis: 'left',
            colorLight: PARAMETER_META.co.color,
            colorDark: PARAMETER_META.co.colorDark,
          },
          {
            key: 'nox',
            label: 'NOx (ppm)',
            axis: 'left',
            colorLight: PARAMETER_META.nox.color,
            colorDark: PARAMETER_META.nox.colorDark,
          },
        ],
      },
      {
        id: 'panel-thermal',
        title: 'Panel 3 — Flue Temp and Fuel Flow',
        leftUnit: '°C',
        rightUnit: flowUnitLabel,
        series: [
          {
            key: 'flue_temp',
            label: 'Flue Temp (°C)',
            axis: 'left',
            colorLight: PARAMETER_META.flue_temp.color,
            colorDark: PARAMETER_META.flue_temp.colorDark,
          },
          {
            key: 'fuel_flow',
            label: `Fuel Flow (${flowUnitLabel})`,
            axis: 'right',
            colorLight: PARAMETER_META.fuel_flow.color,
            colorDark: PARAMETER_META.fuel_flow.colorDark,
          },
        ],
      },
      {
        id: 'panel-calc',
        title: 'Panel 4 — Excess Air and Efficiency (Calculated)',
        leftUnit: 'Eff %',
        rightUnit: 'EA %',
        series: [
          {
            key: 'efficiency',
            label: 'Efficiency (%)',
            axis: 'left',
            colorLight: CALC_SECONDARY_COLOR_LIGHT,
            colorDark: CALC_SECONDARY_COLOR_DARK,
            dashed: true,
          },
          {
            key: 'excess_air',
            label: 'Excess Air (%)',
            axis: 'right',
            colorLight: CALC_LINE_COLOR_LIGHT,
            colorDark: CALC_LINE_COLOR_DARK,
            dashed: true,
          },
        ],
      },
    ],
    [flowUnitLabel],
  );

  const chartData = useMemo(() => {
    const allKeys: ChartMetricKey[] = [
      'o2',
      'co2',
      'co',
      'nox',
      'flue_temp',
      'fuel_flow',
      'excess_air',
      'efficiency',
    ];
    return readings.map((r) => {
      const point: Record<string, string | number | null> = { ts: r.ts };
      for (const k of allKeys) {
        const val = getDisplayMetricValue(r, k, fuelFlowUnit, combustion);
        point[k] = val === null ? null : Number(val.toFixed(3));
      }
      return point;
    });
  }, [readings, fuelFlowUnit, combustion]);

  const gridStroke = isDark ? '#243041' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#475569';

  return (
    <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#D5DBE3] dark:border-[#243041] bg-[#F4F6F9] dark:bg-[#161E29] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">
            Session Trend Panels (Synchronized Time Axis)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hover or tap any panel to sync cursor across all 4 charts · {readings.length} points plotted (auto-capped at ~1500)
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Dashed = calculated (Siegert)
        </span>
      </div>

      {readings.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No readings available for this session window.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {panels.map((panel, idx) => {
            const isLast = idx === panels.length - 1;
            const activeSeries = panel.series.filter((s) => enabledKeys[s.key]);
            const showRight =
              Boolean(panel.rightUnit) && activeSeries.some((s) => s.axis === 'right');

            return (
              <div key={panel.id} className="px-4 pt-3 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-semibold text-[#141923] dark:text-slate-200">
                    {panel.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {panel.series.map((s) => {
                      const active = enabledKeys[s.key];
                      const color = isDark ? s.colorDark : s.colorLight;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleKey(s.key)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors min-h-[28px] whitespace-nowrap ${
                            active
                              ? 'border-[#1B2A6B]/40 dark:border-slate-500 bg-[#F4F6F9] dark:bg-[#1C2533] text-[#141923] dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                          }`}
                        >
                          <span
                            className="inline-block w-3.5 h-0.5 shrink-0"
                            style={{
                              borderTop: `2.5px ${s.dashed ? 'dashed' : 'solid'} ${active ? color : '#94A3B8'}`,
                            }}
                            aria-hidden="true"
                          />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="w-full h-[155px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      syncId="session-report-sync"
                      margin={{ top: 4, right: panel.rightUnit ? 8 : 16, left: 0, bottom: isLast ? 4 : 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="ts"
                        tickFormatter={(v) => formatShortTime(String(v))}
                        tick={
                          isLast
                            ? { fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }
                            : false
                        }
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                        height={isLast ? 24 : 8}
                        minTickGap={30}
                      />
                      <YAxis
                        yAxisId="left"
                        orientation="left"
                        width={52}
                        domain={['auto', 'auto']}
                        tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1))}
                      />
                      {panel.rightUnit && (
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          width={52}
                          domain={['auto', 'auto']}
                          hide={!showRight}
                          tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1))}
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
                          const meta = getMetricMeta(
                            metricKey,
                            fuelFlowUnit,
                            combustion.referenceO2,
                          );
                          const numeric = typeof value === 'number' ? value : null;
                          return [
                            numeric === null
                              ? 'No signal'
                              : `${formatNumber(numeric, meta.decimals)} ${meta.unit}`,
                            meta.shortLabel,
                          ];
                        }}
                      />
                      {activeSeries.map((s) => (
                        <Line
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          yAxisId={s.axis}
                          stroke={isDark ? s.colorDark : s.colorLight}
                          strokeWidth={2}
                          strokeDasharray={s.dashed ? '6 3' : undefined}
                          dot={false}
                          activeDot={{ r: 3.5, strokeWidth: 0 }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
