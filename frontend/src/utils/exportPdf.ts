import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CALC_LINE_COLOR_LIGHT,
  CALC_SECONDARY_COLOR_LIGHT,
  FUEL_FLOW_UNITS,
  FUEL_PRESETS,
  PARAMETER_META,
} from '../config/appConfig';
import {
  ChartMetricKey,
  CombustionConfig,
  FuelFlowUnit,
  ParameterStats,
  Reading,
  SurveyLimits,
  SurveySession,
} from '../types/telemetry';
import { getDisplayMetricValue, getMetricMeta } from './calculations';
import {
  formatDateTimeFixed,
  formatDuration,
  formatNumber,
  formatShortTime,
  sanitizeFilename,
} from './formatters';

interface PanelSeries {
  key: ChartMetricKey;
  color: string;
  label: string;
  axis: 'left' | 'right';
  dashed?: boolean;
}

/**
 * Renders a crisp Autoflame/EGA-style flat white chart panel onto an offscreen canvas.
 * Supports independent auto-scaled left and right Y axes and preserves null gaps.
 */
function renderPanelToDataUrl(
  readings: Reading[],
  title: string,
  leftUnit: string,
  rightUnit: string | null,
  seriesList: PanelSeries[],
  fuelFlowUnit: FuelFlowUnit,
  combustion: CombustionConfig,
): string | null {
  if (readings.length === 0) return null;

  const width = 1200;
  const height = 270;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Header & Legend
  ctx.fillStyle = '#141923';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(title, 22, 28);

  let lx = 22 + ctx.measureText(title).width + 28;
  ctx.font = '13px sans-serif';
  for (const s of seriesList) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 3;
    ctx.setLineDash(s.dashed ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(lx, 23);
    ctx.lineTo(lx + 20, 23);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#334155';
    ctx.fillText(s.label, lx + 26, 27);
    lx += 26 + ctx.measureText(s.label).width + 22;
  }

  const hasRight = rightUnit !== null && seriesList.some((s) => s.axis === 'right');
  const padL = 64;
  const padR = hasRight ? 64 : 24;
  const padT = 44;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const computeBounds = (axis: 'left' | 'right') => {
    let minV = Infinity;
    let maxV = -Infinity;
    for (const s of seriesList) {
      if (s.axis !== axis) continue;
      for (const r of readings) {
        const v = getDisplayMetricValue(r, s.key, fuelFlowUnit, combustion);
        if (v !== null && Number.isFinite(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
    }
    if (!Number.isFinite(minV) || !Number.isFinite(maxV)) return { min: 0, max: 100 };
    if (minV === maxV) {
      return { min: Math.max(0, minV - 5), max: maxV + 5 };
    }
    const pad = (maxV - minV) * 0.1;
    return { min: Math.max(0, minV - pad), max: maxV + pad };
  };

  const leftBounds = computeBounds('left');
  const rightBounds = hasRight ? computeBounds('right') : leftBounds;

  // Grid & Left Y ticks
  ctx.font = '12px monospace';
  const ySteps = 4;
  for (let i = 0; i <= ySteps; i++) {
    const frac = i / ySteps;
    const y = padT + plotH - frac * plotH;

    ctx.strokeStyle = i === 0 ? '#94A3B8' : '#E2E8F0';
    ctx.lineWidth = i === 0 ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();

    const lv = leftBounds.min + frac * (leftBounds.max - leftBounds.min);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(leftBounds.max >= 100 ? lv.toFixed(0) : lv.toFixed(1), padL - 8, y + 4);

    if (hasRight) {
      const rv = rightBounds.min + frac * (rightBounds.max - rightBounds.min);
      ctx.textAlign = 'left';
      ctx.fillText(rightBounds.max >= 100 ? rv.toFixed(0) : rv.toFixed(1), padL + plotW + 8, y + 4);
    }
  }

  // Axis unit labels
  ctx.font = '11px monospace';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'left';
  ctx.fillText(leftUnit, 8, padT + 2);
  if (hasRight && rightUnit) {
    ctx.textAlign = 'right';
    ctx.fillText(rightUnit, width - 8, padT + 2);
  }

  // X axis labels
  ctx.textAlign = 'center';
  const xTicks = Math.min(7, readings.length);
  for (let i = 0; i < xTicks; i++) {
    const idx = xTicks === 1 ? 0 : Math.round((i / (xTicks - 1)) * (readings.length - 1));
    const x = padL + (readings.length === 1 ? plotW / 2 : (idx / (readings.length - 1)) * plotW);
    ctx.fillStyle = '#475569';
    ctx.fillText(formatShortTime(readings[idx].ts), x, padT + plotH + 22);
  }

  // Series lines
  for (const s of seriesList) {
    const bounds = s.axis === 'right' && hasRight ? rightBounds : leftBounds;
    const span = Math.max(0.0001, bounds.max - bounds.min);

    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.4;
    ctx.setLineDash(s.dashed ? [7, 4] : []);
    ctx.beginPath();

    let down = false;
    readings.forEach((r, idx) => {
      const val = getDisplayMetricValue(r, s.key, fuelFlowUnit, combustion);
      if (val === null || !Number.isFinite(val)) {
        down = false;
        return;
      }
      const x = padL + (readings.length === 1 ? plotW / 2 : (idx / (readings.length - 1)) * plotW);
      const y = padT + plotH - ((val - bounds.min) / span) * plotH;
      if (!down) {
        ctx.moveTo(x, y);
        down = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return canvas.toDataURL('image/png');
}

export function exportSessionPdf(params: {
  session: SurveySession;
  kitName: string;
  readings: Reading[];
  stats: ParameterStats[];
  fuelFlowUnit: FuelFlowUnit;
  limits: SurveyLimits;
  combustion: CombustionConfig;
}): void {
  const { session, kitName, readings, stats, fuelFlowUnit, limits, combustion } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = pageW - margin * 2;
  const flowUnitLabel = FUEL_FLOW_UNITS[fuelFlowUnit].label;
  const fuelLabel = FUEL_PRESETS[combustion.fuelType].label;

  // Dark Navy Autoflame/EGA-inspired header band with red stripe
  doc.setFillColor(27, 42, 107);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setFillColor(227, 30, 36);
  doc.rect(0, 24, pageW, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Boiler Emission Survey Report', margin, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Boiler Emission Survey Kit  |  Not for regulatory compliance reporting`, margin, 18);

  const genText = `Generated: ${formatDateTimeFixed(new Date().toISOString())}`;
  doc.text(genText, pageW - margin - doc.getTextWidth(genText), 18);

  // Session Metadata Table
  let y = 31;
  doc.setTextColor(20, 25, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(session.name, margin, y);
  y += 3.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: [20, 25, 35],
      lineColor: [215, 222, 232],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [244, 246, 249], cellWidth: 28 },
      1: { cellWidth: contentW / 2 - 28 },
      2: { fontStyle: 'bold', fillColor: [244, 246, 249], cellWidth: 30 },
      3: { cellWidth: contentW / 2 - 30 },
    },
    body: [
      ['Site', session.site || '—', 'Start', formatDateTimeFixed(session.start_ts)],
      ['Boiler', session.boiler || '—', 'End', session.end_ts ? formatDateTimeFixed(session.end_ts) : 'Running'],
      ['Survey Kit', `${session.kit_id ?? '—'} (${kitName})`, 'Duration', formatDuration(session.start_ts, session.end_ts)],
      ['Fuel Type', fuelLabel, 'Samples', String(readings.length)],
      [
        'Ambient Air Temp',
        `${formatNumber(combustion.ambientTempC, 1)} C`,
        'Reference O2',
        `${formatNumber(combustion.referenceO2, 1)} %`,
      ],
      [
        'Siegert Coeffs',
        `A2=${combustion.siegertA2}, B=${combustion.siegertB}`,
        'Fuel Flow Unit',
        flowUnitLabel,
      ],
    ],
  });

  y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 36;
  y += 3.5;

  if (session.notes.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text('Field Notes: ', margin, y + 2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(session.notes.trim(), contentW - 22);
    doc.text(wrapped, margin + 20, y + 2);
    y += wrapped.length * 3.8 + 4;
  }

  // Summary Table (includes CO @ ref O2 and NOx @ ref O2)
  doc.setTextColor(20, 25, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Summary Statistics (Measured & Calculated)', margin, y + 2);

  // Only include Exceedances column when at least one optional reference limit is configured
  const limitEntries: string[] = [];
  if (limits.o2_min !== null || limits.o2_max !== null) {
    limitEntries.push(`O2 ${limits.o2_min ?? '—'}-${limits.o2_max ?? '—'}%`);
  }
  if (limits.co_max !== null) limitEntries.push(`CO <= ${limits.co_max} ppm`);
  if (limits.co2_max !== null) limitEntries.push(`CO2 <= ${limits.co2_max}%`);
  if (limits.nox_max !== null) limitEntries.push(`NOx <= ${limits.nox_max} ppm`);
  if (limits.flue_temp_max !== null) limitEntries.push(`T <= ${limits.flue_temp_max} C`);
  if (limits.fuel_flow_max !== null) limitEntries.push(`FF <= ${limits.fuel_flow_max} ${flowUnitLabel}`);
  const hasAnyLimit = limitEntries.length > 0;

  const hasLimitKey = (key: string) => {
    if (key === 'o2') return limits.o2_min !== null || limits.o2_max !== null;
    if (key === 'co') return limits.co_max !== null;
    if (key === 'co2') return limits.co2_max !== null;
    if (key === 'nox') return limits.nox_max !== null;
    if (key === 'flue_temp') return limits.flue_temp_max !== null;
    if (key === 'fuel_flow') return limits.fuel_flow_max !== null;
    return false;
  };

  const tableHead = hasAnyLimit
    ? [['Parameter', 'Min', 'Avg', 'Max', 'Valid Samples', 'Exceedances']]
    : [['Parameter', 'Min', 'Avg', 'Max', 'Valid Samples']];

  const tableBody = stats.map((row) => {
    const meta = getMetricMeta(row.key, fuelFlowUnit, combustion.referenceO2);
    const base = [
      `${meta.pdfLabel} (${row.unit})`,
      formatNumber(row.min, meta.decimals),
      formatNumber(row.avg, meta.decimals),
      formatNumber(row.max, meta.decimals),
      `${row.validCount}/${row.totalCount}`,
    ];
    if (hasAnyLimit) {
      base.push(hasLimitKey(row.key) ? String(row.limitCount) : '—');
    }
    return base;
  });

  autoTable(doc, {
    startY: y + 4.5,
    margin: { left: margin, right: margin },
    head: tableHead,
    body: tableBody,
    headStyles: {
      fillColor: [27, 42, 107],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.2,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [20, 25, 35],
      lineColor: [215, 222, 232],
      lineWidth: 0.2,
    },
    columnStyles: hasAnyLimit
      ? {
          0: { cellWidth: 66 },
          1: { halign: 'right' },
          2: { halign: 'right', fontStyle: 'bold' },
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' },
        }
      : {
          0: { cellWidth: 76 },
          1: { halign: 'right' },
          2: { halign: 'right', fontStyle: 'bold' },
          3: { halign: 'right' },
          4: { halign: 'right' },
        },
    didParseCell(data) {
      if (hasAnyLimit && data.section === 'body' && data.column.index === 5) {
        const val = Number(data.cell.raw);
        if (!Number.isNaN(val) && val > 0) {
          data.cell.styles.textColor = [227, 30, 36];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
  y += 5;

  // Formula & Disclaimer Note Box
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Formula: Calculated - Siegert, flue loss only, excludes radiation losses. qA = (T_flue - ${combustion.ambientTempC}) * (${combustion.siegertA2} / (21 - O2) + ${combustion.siegertB}); Eff = 100 - qA.`,
    margin,
    y + 1,
  );
  doc.text(
    `Reference O2 correction: C_ref = C_meas * (21 - ${combustion.referenceO2}) / (21 - O2). Excess air = (21 / (21 - O2) - 1) * 100%. Verify coefficients against your standard.`,
    margin,
    y + 5,
  );
  if (hasAnyLimit) {
    doc.text(
      `Optional reference limits (not for regulatory compliance): ${limitEntries.join(' | ')}`,
      margin,
      y + 9,
    );
  }

  // Page 2: All 4 Stacked Chart Panels
  doc.addPage();
  doc.setFillColor(27, 42, 107);
  doc.rect(0, 0, pageW, 14, 'F');
  doc.setFillColor(227, 30, 36);
  doc.rect(0, 14, pageW, 1.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Session Time-Series Charts  -  ${session.name}`, margin, 9.5);

  const panels: Array<{
    title: string;
    leftUnit: string;
    rightUnit: string | null;
    series: PanelSeries[];
  }> = [
    {
      title: 'Panel 1: O2 & CO2',
      leftUnit: '%',
      rightUnit: null,
      series: [
        { key: 'o2', color: PARAMETER_META.o2.color, label: 'O2 (%)', axis: 'left' },
        { key: 'co2', color: PARAMETER_META.co2.color, label: 'CO2 (%)', axis: 'left' },
      ],
    },
    {
      title: 'Panel 2: CO & NOx',
      leftUnit: 'ppm',
      rightUnit: null,
      series: [
        { key: 'co', color: PARAMETER_META.co.color, label: 'CO (ppm)', axis: 'left' },
        { key: 'nox', color: PARAMETER_META.nox.color, label: 'NOx (ppm)', axis: 'left' },
      ],
    },
    {
      title: 'Panel 3: Flue Temp & Fuel Flow',
      leftUnit: 'C',
      rightUnit: flowUnitLabel,
      series: [
        { key: 'flue_temp', color: PARAMETER_META.flue_temp.color, label: 'Flue Temp (C)', axis: 'left' },
        { key: 'fuel_flow', color: PARAMETER_META.fuel_flow.color, label: `Fuel Flow (${flowUnitLabel})`, axis: 'right' },
      ],
    },
    {
      title: 'Panel 4: Excess Air & Efficiency (Calculated)',
      leftUnit: 'Eff %',
      rightUnit: 'EA %',
      series: [
        { key: 'efficiency', color: CALC_SECONDARY_COLOR_LIGHT, label: 'Efficiency % (calc.)', axis: 'left', dashed: true },
        { key: 'excess_air', color: CALC_LINE_COLOR_LIGHT, label: 'Excess Air % (calc.)', axis: 'right', dashed: true },
      ],
    },
  ];

  let cy = 22;
  const chartH = (contentW * 270) / 1200;
  for (const p of panels) {
    const img = renderPanelToDataUrl(
      readings,
      p.title,
      p.leftUnit,
      p.rightUnit,
      p.series,
      fuelFlowUnit,
      combustion,
    );
    if (img) {
      doc.addImage(img, 'PNG', margin, cy, contentW, chartH);
      cy += chartH + 6;
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Calculated - Siegert, flue loss only, excludes radiation losses. Internal survey data only; not for regulatory compliance reporting.',
    margin,
    pageH - 8,
  );

  const datePart = session.start_ts.slice(0, 10);
  doc.save(`${sanitizeFilename(session.site)}_${sanitizeFilename(session.name)}_${datePart}.pdf`);
}
