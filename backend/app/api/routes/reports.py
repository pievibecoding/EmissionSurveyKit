from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response

from app.core.database import get_db
from app.services import readings_service, reports_service

router = APIRouter(prefix="/api/reports", tags=["reports"])


def _fetch(
    kit_id: str,
    from_ts: str | None,
    to_ts: str | None,
    limit: int,
    db: Any,
) -> list:
    if limit > 10000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="limit cannot exceed 10000",
        )
    rows = readings_service.query(db, kit_id, from_ts, to_ts, limit)
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No readings found for kit_id='{kit_id}' in the given range.",
        )
    return rows


@router.get(
    "/excel",
    summary="Xuất báo cáo Excel (.xlsx)",
    response_class=Response,
    responses={
        200: {
            "content": {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {}
            },
            "description": "Excel file",
        }
    },
)
def export_excel(
    kit_id: str = Query(..., description="Kit ID, e.g. kit-001"),
    from_ts: str | None = Query(None, description="ISO 8601 UTC start, e.g. 2024-01-15T00:00:00Z"),
    to_ts: str | None = Query(None, description="ISO 8601 UTC end"),
    limit: int = Query(5000, le=10000),
    db: Any = Depends(get_db),
) -> Response:
    rows = _fetch(kit_id, from_ts, to_ts, limit, db)
    xlsx_bytes = reports_service.to_excel(rows, kit_id, from_ts, to_ts)

    filename = f"emission_{kit_id}_{(from_ts or 'all')[:10]}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get(
    "/csv",
    summary="Xuất báo cáo CSV",
    response_class=Response,
    responses={
        200: {
            "content": {"text/csv": {}},
            "description": "CSV file",
        }
    },
)
def export_csv(
    kit_id: str = Query(..., description="Kit ID, e.g. kit-001"),
    from_ts: str | None = Query(None, description="ISO 8601 UTC start"),
    to_ts: str | None = Query(None, description="ISO 8601 UTC end"),
    limit: int = Query(5000, le=10000),
    db: Any = Depends(get_db),
) -> Response:
    rows = _fetch(kit_id, from_ts, to_ts, limit, db)
    csv_text = reports_service.to_csv(rows)

    filename = f"emission_{kit_id}_{(from_ts or 'all')[:10]}.csv"
    return Response(
        content=csv_text.encode("utf-8-sig"),   # utf-8-sig: Excel mở đúng tiếng Việt
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
