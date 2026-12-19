import { FUEL_FLOW_UNITS, PARAMETER_META, PARAMETER_ORDER } from '../config/appConfig';
import { FuelFlowUnit, Reading, SurveyLimits } from '../types/telemetry';
import { convertFuelFlow, getSurveyLimitState } from '../utils/calculations';
import { formatNumber } from '../utils/formatters';

interface EmissionsSummaryTableProps {
  reading: Reading | null;
  limits: SurveyLimits;
  fuelFlowUnit: FuelFlowUnit;
}

/**
 * EGA EVO-style emissions summary table:
 * colored circle with gas symbol -> Gas/Channel -> Value -> Unit.
 */
export function EmissionsSummaryTable({
  reading,
  limits,
  fuelFlowUnit,
}: EmissionsSummaryTableProps) {
  return (
    <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#D5DBE3] dark:border-[#243041] bg-[#F4F6F9] dark:bg-[#161E29] flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">
          Emissions Summary
        </h2>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Measured flue gas
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#D5DBE3] dark:border-[#243041] text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-2 px-4 text-left font-medium">Gas / Channel</th>
              <th className="py-2 px-4 text-right font-medium">Value</th>
              <th className="py-2 px-4 text-left font-medium w-24">Unit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {PARAMETER_ORDER.map((key) => {
              const meta = PARAMETER_META[key];
              const isFuel = key === 'fuel_flow';
              const unit = isFuel ? FUEL_FLOW_UNITS[fuelFlowUnit].label : meta.unit;
              const decimals = isFuel ? FUEL_FLOW_UNITS[fuelFlowUnit].decimals : meta.decimals;
              const rawVal = reading ? reading[key] : null;
              const displayVal = isFuel ? convertFuelFlow(rawVal, fuelFlowUnit) : rawVal;
              const limit = getSurveyLimitState(key, rawVal, limits, fuelFlowUnit);

              return (
                <tr key={key} className="hover:bg-slate-50 dark:hover:bg-[#17202B]">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-7 w-7 rounded-full inline-flex items-center justify-center text-[10px] font-bold font-mono shrink-0"
                        style={{
                          backgroundColor: meta.color,
                          color: meta.badgeTextColor,
                        }}
                        aria-hidden="true"
                      >
                        {meta.symbol}
                      </span>
                      <span className="font-medium text-[#141923] dark:text-[#F1F5F9] whitespace-nowrap">
                        {meta.label}
                      </span>
                    </div>
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono text-base font-bold tabular-nums ${
                      limit.exceeded
                        ? 'text-[#E31E24] dark:text-red-400'
                        : 'text-[#141923] dark:text-[#F8FAFC]'
                    }`}
                  >
                    {formatNumber(displayVal, decimals, 'N/A')}
                  </td>
                  <td className="py-2.5 px-4 text-left font-mono text-xs text-slate-500 dark:text-slate-400">
                    {unit}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
