import { FUEL_FLOW_UNITS, PARAMETER_META } from '../config/appConfig';
import { FuelFlowUnit, ParameterKey, SurveyLimits } from '../types/telemetry';
import { convertFuelFlow, getSurveyLimitState } from '../utils/calculations';
import { formatDateTimeFixed, formatNumber } from '../utils/formatters';

interface GaugeCardProps {
  paramKey: ParameterKey;
  rawValue: number | null | undefined;
  timestamp: string | null | undefined;
  limits: SurveyLimits;
  fuelFlowUnit: FuelFlowUnit;
  rangeMin: number;
  rangeMax: number;
  isAutoRange?: boolean;
  isDark: boolean;
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngle));
  const y1 = cy + r * Math.sin(rad(startAngle));
  const x2 = cx + r * Math.cos(rad(endAngle));
  const y2 = cy + r * Math.sin(rad(endAngle));
  const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export function GaugeCard({
  paramKey,
  rawValue,
  timestamp,
  limits,
  fuelFlowUnit,
  rangeMin,
  rangeMax,
  isAutoRange = false,
  isDark,
}: GaugeCardProps) {
  const meta = PARAMETER_META[paramKey];
  const isFuel = paramKey === 'fuel_flow';
  const unit = isFuel ? FUEL_FLOW_UNITS[fuelFlowUnit].label : meta.unit;
  const decimals = isFuel ? FUEL_FLOW_UNITS[fuelFlowUnit].decimals : meta.decimals;
  const displayValue = isFuel ? convertFuelFlow(rawValue, fuelFlowUnit) : (rawValue ?? null);

  const safeMin = rangeMin;
  const safeMax = rangeMax > rangeMin ? rangeMax : rangeMin + 1;

  const isOutOfRange =
    displayValue !== null &&
    Number.isFinite(displayValue) &&
    (displayValue < safeMin || displayValue > safeMax);

  const limitState = getSurveyLimitState(paramKey, rawValue, limits, fuelFlowUnit);

  // Only show optional reference limit tick/highlight when a limit is configured for this parameter
  const hasAnyLimitForParam =
    paramKey === 'o2'
      ? limits.o2_min !== null || limits.o2_max !== null
      : limitState.limitValue !== null;

  const START_ANGLE = -105;
  const END_ANGLE = 105;
  const TOTAL_SWEEP = END_ANGLE - START_ANGLE;

  const clampedRatio =
    displayValue === null || !Number.isFinite(displayValue)
      ? 0
      : Math.max(0, Math.min(1, (displayValue - safeMin) / Math.max(0.0001, safeMax - safeMin)));

  const valueAngle = START_ANGLE + TOTAL_SWEEP * clampedRatio;
  const barColor =
    hasAnyLimitForParam && limitState.exceeded
      ? '#E31E24'
      : isDark
        ? meta.colorDark
        : meta.color;

  const cx = 80;
  const cy = 60;
  const r = 46;

  // Build optional tick angles (only when user entered a limit)
  const tickValues: number[] = [];
  if (paramKey === 'o2') {
    if (limits.o2_min !== null) tickValues.push(limits.o2_min);
    if (limits.o2_max !== null) tickValues.push(limits.o2_max);
  } else if (limitState.limitValue !== null) {
    tickValues.push(limitState.limitValue);
  }

  const trackPath = describeArc(cx, cy, r, START_ANGLE, END_ANGLE);
  const valuePath =
    displayValue !== null && clampedRatio > 0.005
      ? describeArc(cx, cy, r, START_ANGLE, valueAngle)
      : '';

  const rangeFmtDecimals = (v: number) => (Number.isInteger(v) ? 0 : Math.min(2, Math.max(1, decimals)));
  const rangeText = `${isAutoRange ? 'Auto · ' : ''}${formatNumber(safeMin, rangeFmtDecimals(safeMin))}–${formatNumber(safeMax, rangeFmtDecimals(safeMax))} ${unit}`;

  return (
    <div
      className={`rounded-md border p-4 transition-colors flex flex-col justify-between ${
        hasAnyLimitForParam && limitState.exceeded
          ? 'border-[#E31E24] bg-white dark:bg-[#161216]'
          : 'border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821]'
      }`}
    >
      {/* Top Row: EGA gas circle + title + current range subtitle */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-[11px] font-bold font-mono shrink-0"
            style={{
              backgroundColor: meta.color,
              color: meta.badgeTextColor,
            }}
            aria-hidden="true"
          >
            {meta.symbol}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9] truncate">
              {meta.label}
            </h3>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {rangeText}
            </p>
          </div>
        </div>

        {isOutOfRange && (
          <span className="text-[11px] font-mono font-semibold text-[#B45309] dark:text-[#FBBF24] shrink-0 whitespace-nowrap">
            Out of range
          </span>
        )}
      </div>

      {/* Arc SVG (clamped full/empty when out of range; real number always shown below) */}
      <div className="mt-3 flex flex-col items-center">
        <svg
          viewBox="0 0 160 72"
          className="w-full max-w-[176px] h-auto"
          role="img"
          aria-label={`${meta.label} ${displayValue === null ? 'no signal' : `${formatNumber(displayValue, decimals)} ${unit}`}`}
        >
          <path
            d={trackPath}
            fill="none"
            stroke={isDark ? '#253142' : '#E5E9EF'}
            strokeWidth="9"
            strokeLinecap="butt"
          />
          {valuePath && (
            <path
              d={valuePath}
              fill="none"
              stroke={barColor}
              strokeWidth="9"
              strokeLinecap="butt"
            />
          )}
          {tickValues.map((tv, idx) => {
            const ratio = Math.max(
              0,
              Math.min(1, (tv - safeMin) / Math.max(0.0001, safeMax - safeMin)),
            );
            const angle = START_ANGLE + TOTAL_SWEEP * ratio;
            const rad = ((angle - 90) * Math.PI) / 180;
            return (
              <line
                key={idx}
                x1={(cx + (r - 7) * Math.cos(rad)).toFixed(2)}
                y1={(cy + (r - 7) * Math.sin(rad)).toFixed(2)}
                x2={(cx + (r + 7) * Math.cos(rad)).toFixed(2)}
                y2={(cy + (r + 7) * Math.sin(rad)).toFixed(2)}
                stroke="#E31E24"
                strokeWidth="2"
              />
            );
          })}
        </svg>

        <div className="mt-1 flex items-baseline justify-center gap-1.5">
          <span
            className={`font-mono font-bold tabular-nums tracking-tight leading-none ${
              displayValue === null
                ? 'text-2xl text-slate-400 dark:text-slate-500'
                : hasAnyLimitForParam && limitState.exceeded
                  ? 'text-3xl text-[#E31E24] dark:text-red-400'
                  : 'text-3xl text-[#141923] dark:text-[#F8FAFC]'
            }`}
          >
            {formatNumber(displayValue, decimals, 'N/A')}
          </span>
          <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        </div>
      </div>

      {/* Footer: Fixed timestamp */}
      <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
        <span className="truncate">{formatDateTimeFixed(timestamp)}</span>
        {displayValue === null && (
          <span className="text-[#B45309] dark:text-amber-400 font-medium shrink-0">No signal</span>
        )}
      </div>
    </div>
  );
}
