"""
Report generation service.
Produces Excel (.xlsx) and CSV from readings data.
No heavy dependencies – openpyxl for Excel, stdlib csv for CSV.
"""
import csv
import io
from datetime import datetime, timezone

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

from app.models.reading import ReadingResponse

# Column definitions: (header label, attribute name, column width)
COLUMNS: list[tuple[str, str, int]] = [
    ("Timestamp (UTC)",   "recorded_at",  22),
    ("Kit ID",            "kit_id",       12),
    ("O2 (%)",            "o2_pct",       10),
    ("CO (ppm)",          "co_ppm",       10),
    ("CO2 (%)",           "co2_pct",      10),
    ("NOx (ppm)",         "nox_ppm",      10),
    ("Flue Temp (°C)",    "flue_temp_c",  14),
    ("Fuel Flow",         "fuel_flow",    12),
    ("Fuel Unit",         "fuel_unit",    10),
    ("Received (UTC)",    "received_at",  22),
]

HEADER_FILL = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
HEADER_FONT = Font(color="FFFFFF", bold=True)


def _build_rows(readings: list[ReadingResponse]) -> list[list]:
    """Convert ReadingResponse list to plain rows for export."""
    rows = []
    for r in readings:
        rows.append([
            r.recorded_at,
            r.kit_id,
            r.o2_pct,
            r.co_ppm,
            r.co2_pct,
            r.nox_ppm,
            r.flue_temp_c,
            r.fuel_flow,
            r.fuel_unit,
            r.received_at,
        ])
    return rows


def to_excel(
    readings: list[ReadingResponse],
    kit_id: str,
    from_ts: str | None,
    to_ts: str | None,
) -> bytes:
    """Return .xlsx bytes for the given readings."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Readings"

    # ── Info block ───────────────────────────────────────────────────────────
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    ws.append(["Emission Survey Kit – Báo cáo khí thải"])
    ws.append([f"Kit ID: {kit_id}"])
    ws.append([f"Từ: {from_ts or '–'}   Đến: {to_ts or '–'}"])
    ws.append([f"Xuất lúc: {generated_at}   Tổng bản ghi: {len(readings)}"])
    ws.append([])   # blank row

    ws["A1"].font = Font(bold=True, size=13)

    # ── Header row ───────────────────────────────────────────────────────────
    header_row = 6
    headers = [col[0] for col in COLUMNS]
    ws.append(headers)

    for col_idx, (label, _, width) in enumerate(COLUMNS, start=1):
        cell = ws.cell(row=header_row, column=col_idx)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center")
        ws.column_dimensions[get_column_letter(col_idx)].width = width

    # ── Data rows ────────────────────────────────────────────────────────────
    for row_data in _build_rows(readings):
        ws.append(row_data)

    # Freeze panes below header
    ws.freeze_panes = ws.cell(row=header_row + 1, column=1)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def to_csv(readings: list[ReadingResponse]) -> str:
    """Return CSV string for the given readings."""
    buf = io.StringIO()
    writer = csv.writer(buf)

    # Header
    writer.writerow([col[0] for col in COLUMNS])

    # Data
    for row_data in _build_rows(readings):
        writer.writerow(row_data)

    return buf.getvalue()
