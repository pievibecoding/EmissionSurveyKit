import { CALC_LINE_COLOR_LIGHT, PARAMETER_META } from '../config/appConfig';
import {
  CombustionConfig,
  FuelFlowUnit,
  ParameterKey,
  ParameterStats,
  SurveyLimits,
} from '../types/telemetry';
import { getMetricMeta } from '../utils/calculations';
import { formatNumber } from '../utils/formatters';

interface StatsTableProps {
  stats: ParameterStats[];
  fuelFlowUnit: FuelFlowUnit;
  combustion: CombustionConfig;
  limits: SurveyLimits;
}

function hasLimitForParam(key: ParameterKey, limits: SurveyLimits): boolean {
  if (key === 'o2') return limits.o2_min !== null || limits.o2_max !== null;
  if (key === 'co') return limits.co_max !== null;
  if (key === 'co2') return limits.co2_max !== null;
  if (key === 'nox') return limits.nox_max !== null;
  if (key === 'flue_temp') return limits.flue_temp_max !== null;
  return limits.fuel_flow_max !== null;
}

export function StatsTable({ stats, fuelFlowUnit, combustion, limits }: StatsTableProps) {
  const coRefAvg = stats.find((s) => s.key === 'co_ref')?.avg ?? null;
  const noxRefAvg = stats.find((s) => s.key === 'nox_ref')?.avg ?? null;

  const anyLimitConfigured = (
    ['o2', 'co', 'co2', 'nox', 'flue_temp', 'fuel_flow'] as ParameterKey[]
  ).some((k) => hasLimitForParam(k, limits));

  return (
    <div className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#D5DBE3] dark:border-[#243041] bg-[#F4F6F9] dark:bg-[#161E29] flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">
          Summary Table (Measured & Calculated)
        </h2>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Ref O₂ = {formatNumber(combustion.referenceO2, 1)}%
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#D5DBE3] dark:border-[#243041] bg-[#F8FAFC] dark:bg-[#141B25] text-xs font-medium text-slate-600 dark:text-slate-300">
              <th className="py-2.5 px-4 text-left font-medium">Parameter</th>
              <th className="py-2.5 px-3 text-right font-medium">Min</th>
              <th className="py-2.5 px-3 text-right font-medium">Avg</th>
              <th className="py-2.5 px-3 text-right font-medium">Max</th>
              <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">CO @ ref O₂</th>
              <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">NOx @ ref O₂</th>
              <th className="py-2.5 px-4 text-right font-medium whitespace-nowrap">Valid Samples</th>
              {anyLimitConfigured && (
                <th className="py-2.5 px-4 text-right font-medium whitespace-nowrap">Exceedances</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {stats.map((row) => {
              const meta = getMetricMeta(row.key, fuelFlowUnit, combustion.referenceO2);
              const isMeasured =
                row.key === 'o2' ||
                row.key === 'co2' ||
                row.key === 'co' ||
                row.key === 'nox' ||
                row.key === 'flue_temp' ||
                row.key === 'fuel_flow';
              const paramMeta = isMeasured ? PARAMETER_META[row.key as ParameterKey] : null;
              const badgeColor = paramMeta ? paramMeta.color : CALC_LINE_COLOR_LIGHT;
              const badgeText = paramMeta ? paramMeta.badgeTextColor : '#FFFFFF';

              const showCoRef = row.key === 'co' || row.key === 'co_ref';
              const showNoxRef = row.key === 'nox' || row.key === 'nox_ref';
              const paramHasLimit =
                isMeasured && hasLimitForParam(row.key as ParameterKey, limits);

              return (
                <tr
                  key={row.key}
                  className="hover:bg-slate-50 dark:hover:bg-[#17202B] transition-colors"
                >
                  <td className="py-2.5 px-4 text-left whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-6 w-6 rounded-full inline-flex items-center justify-center text-[9px] font-bold font-mono shrink-0"
                        style={{ backgroundColor: badgeColor, color: badgeText }}
                        aria-hidden="true"
                      >
                        {row.symbol}
                      </span>
                      <span className="font-medium text-[#141923] dark:text-[#F1F5F9]">
                        {row.label}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {row.unit}
                      </span>
                      {row.isCalculated && (
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          (calc.)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {formatNumber(row.min, meta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#141923] dark:text-[#F8FAFC]">
                    {formatNumber(row.avg, meta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {formatNumber(row.max, meta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {showCoRef ? `${formatNumber(coRefAvg, 0)} ppm` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {showNoxRef ? `${formatNumber(noxRefAvg, 0)} ppm` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {row.validCount}/{row.totalCount}
                  </td>
                  {anyLimitConfigured && (
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {!paramHasLimit ? (
                        <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                      ) : row.limitCount > 0 ? (
                        <span className="text-[#E31E24] dark:text-red-400 font-semibold">
                          {row.limitCount}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">0</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
