import { FUEL_FLOW_UNITS, FUEL_PRESETS } from '../config/appConfig';
import { CombustionConfig, FuelFlowUnit, Reading, SurveySession } from '../types/telemetry';
import {
  calculateCombustionEfficiency,
  calculateCorrectedToRefO2,
  calculateExcessAirPercent,
  convertFuelFlow,
} from './calculations';
import { formatDateTimeFixed, sanitizeFilename } from './formatters';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSessionCsv(
  session: SurveySession,
  kitName: string,
  readings: Reading[],
  fuelFlowUnit: FuelFlowUnit,
  combustion: CombustionConfig,
): void {
  const unitLabel = FUEL_FLOW_UNITS[fuelFlowUnit].label;
  const flowDecimals = FUEL_FLOW_UNITS[fuelFlowUnit].decimals;
  const refLabel = String(combustion.referenceO2).replace('.', '_');

  const headers = [
    'timestamp',
    'kit_id',
    'o2_percent',
    'co2_percent',
    'co_ppm',
    'nox_ppm',
    'flue_temp_c',
    `fuel_flow_${unitLabel.replace(/[^a-zA-Z0-9]/g, '_')}`,
    'excess_air_percent_calc',
    'efficiency_siegert_net_percent_calc',
    `co_at_${refLabel}_pct_o2_ppm_calc`,
    `nox_at_${refLabel}_pct_o2_ppm_calc`,
  ];

  const metaLines = [
    '# Boiler Emission Survey Kit - Raw Telemetry Export',
    '# Notice: Internal survey data only. Not for regulatory compliance reporting.',
    `# Session: ${session.name}`,
    `# Site: ${session.site}`,
    `# Boiler: ${session.boiler}`,
    `# Kit: ${session.kit_id ?? ''} (${kitName})`,
    `# Start: ${formatDateTimeFixed(session.start_ts)}`,
    `# End: ${session.end_ts ? formatDateTimeFixed(session.end_ts) : 'Running'}`,
    `# Fuel: ${FUEL_PRESETS[combustion.fuelType].label} (A2=${combustion.siegertA2}, B=${combustion.siegertB}, T_amb=${combustion.ambientTempC} C, Ref O2=${combustion.referenceO2}%)`,
    '# Efficiency formula: Calculated - Siegert, flue loss only, excludes radiation losses',
    `# Notes: ${session.notes.replace(/\r?\n/g, ' ')}`,
    '',
  ];

  const rows = readings.map((r) => {
    const flow = convertFuelFlow(r.fuel_flow, fuelFlowUnit);
    const excessAir = calculateExcessAirPercent(r.o2);
    const eff = calculateCombustionEfficiency(r.flue_temp, r.o2, combustion);
    const coRef = calculateCorrectedToRefO2(r.co, r.o2, combustion.referenceO2);
    const noxRef = calculateCorrectedToRefO2(r.nox, r.o2, combustion.referenceO2);

    return [
      formatDateTimeFixed(r.ts),
      r.kit_id ?? session.kit_id ?? '',
      r.o2 === null ? '' : r.o2.toFixed(2),
      r.co2 === null ? '' : r.co2.toFixed(2),
      r.co === null ? '' : r.co.toFixed(0),
      r.nox === null ? '' : r.nox.toFixed(0),
      r.flue_temp === null ? '' : r.flue_temp.toFixed(1),
      flow === null ? '' : flow.toFixed(flowDecimals),
      excessAir === null ? '' : excessAir.toFixed(1),
      eff === null ? '' : eff.toFixed(1),
      coRef === null ? '' : coRef.toFixed(0),
      noxRef === null ? '' : noxRef.toFixed(0),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [...metaLines, headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const datePart = session.start_ts.slice(0, 10);
  link.href = url;
  link.download = `${sanitizeFilename(session.site)}_${sanitizeFilename(session.name)}_${datePart}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
